import 'server-only';
import { ScopeResult, type AgentName, type CrewEvent, type Dataset, type SessionData } from '@lotzero/core';
import { holdLists } from '@lotzero/export';
import { DataGapsResult, EpcisResult, FdaSheetResult, TraceSummary } from '@lotzero/mcp-server';
import { formatLb, formatShrinkPct } from '@lotzero/trace/text';
import type { z } from 'zod';
import { loadDataset } from '@/lib/server/dataset';
import {
  affectedSets,
  coverViolation,
  factsBlock,
  factsUsed,
  HERALD_SYSTEM,
  heraldCoverTemplate,
  heraldDrafts,
  heraldFacts,
  heraldNoNotice,
  heraldViolation,
  parseCover,
  TRACER_SYSTEM,
  tracerFacts,
  tracerLists,
  tracerTemplate,
  type AuditorOutput,
  type HeraldOutput,
  type ScribeOutput,
  type TracerOutput,
} from './agents';
import { compareSets, modelTextProblem, stringsIn, ungroundedMentions } from './checks';
import { BUDGET_REASON, takeModelCall, TEMPLATE_LABEL, type Completion, type CrewModel } from './model';
import { AgentFailure, connectLotzero, toolRecorder, type ToolConnection, type ToolRecorder } from './tools';

// GC-3: the fixed investigation pipeline (ghost-crew-agents design "Orchestration"):
//   Tracer ──► Scribe ∥ Herald ∥ Auditor ──► audit ──► done
// The engine (through lotzero-mcp) decides every lot and location; agents copy, explain and cross-check.

export const MAX_MODEL_TURNS = 6; // GC-R5.1, per investigation
/** Longest model text kept (review M5); longer text is discarded for the template. */
export const MAX_TEXT_CHARS = { Tracer: 1500, Herald: 2000 } as const;

export interface RunDeps {
  /** absent → deterministic templates, labelled TEMPLATE_LABEL */
  model?: CrewModel;
  /** origin of the web app, for export download links */
  exportBaseUrl?: string;
  /** tool transport; default = in-memory MCP client to createLotzeroServer over the merged dataset */
  connect?: (ds: Dataset) => Promise<ToolConnection>;
  /** default = loadDataset(session).ds (seed merged with the session) */
  dataset?: (session?: SessionData) => Dataset;
  /** per-investigation limits; default MAX_TOOL_CALLS and MAX_MODEL_TURNS */
  caps?: { toolCalls?: number; modelTurns?: number };
  /** takes one call from the daily model budget; default takeModelCall (LOTZERO_MODEL_DAILY_CAP per instance) */
  budget?: () => boolean;
  /** the request's signal: aborting it (client gone) aborts any model call in flight */
  signal?: AbortSignal;
}

type Emit = (e: CrewEvent) => void;
/** `check` adds a rule of its own: a reason the model text must be replaced by the template (BFS-R10 cover note). */
type Write = (agent: 'Tracer' | 'Herald', system: string, facts: unknown, template: () => string, check?: (text: string) => string | undefined) => Promise<string>;

/** Minimal async queue so the parallel agents can interleave their events into one stream. */
function channel<T>() {
  const buf: T[] = [];
  let wake: (() => void) | undefined;
  let closed = false;
  return {
    push(v: T) {
      buf.push(v);
      wake?.();
    },
    close() {
      closed = true;
      wake?.();
    },
    async *drain(): AsyncGenerator<T> {
      for (;;) {
        const v = buf.shift();
        if (v !== undefined) {
          yield v;
          continue;
        }
        if (closed) return;
        await new Promise<void>((r) => (wake = r));
        wake = undefined;
      }
    },
  };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** "16.36 ms", "1.2 s": an engine timing as measured, to two decimals. */
const formatMs = (ms: number) => (ms < 1000 ? `${Math.round(ms * 100) / 100} ms` : `${(ms / 1000).toFixed(2)} s`);

function parse<S extends z.ZodType>(schema: S, data: unknown, what: string): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) throw new AgentFailure(`${what} did not match its schema`);
  return r.data;
}

/**
 * Runs one agent: agent_start, its steps, then agent_end with whatever it produced. A failure emits `error`, stops
 * that agent and still ends it with the engine results it already holds (status 'failed', GC-R4.2).
 */
async function runAgent<T>(name: AgentName, emit: Emit, state: Partial<T>, steps: () => Promise<void>): Promise<{ ok: boolean; state: Partial<T> }> {
  emit({ type: 'agent_start', agent: name });
  try {
    await steps();
    emit({ type: 'agent_end', agent: name, summary: { status: 'ok', ...state } });
    return { ok: true, state };
  } catch (e) {
    emit({ type: 'error', agent: name, message: message(e) });
    emit({ type: 'agent_end', agent: name, summary: { status: 'failed', ...state } });
    return { ok: false, state };
  }
}

export async function* runInvestigation(tlc: string, session: SessionData | undefined, deps: RunDeps = {}): AsyncGenerator<CrewEvent> {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  deps.signal?.addEventListener('abort', stop, { once: true });
  if (deps.signal?.aborted) stop();
  const q = channel<CrewEvent>();
  const work = investigate(tlc, session, deps, (e) => q.push(e), ctl.signal)
    .catch((e: unknown) => {
      // setup failure (dataset or tool connection): no agent ran
      q.push({ type: 'error', agent: 'Tracer', message: `Investigation could not start: ${message(e)}` });
      q.push({ type: 'done', model: deps.model?.id ?? TEMPLATE_LABEL });
    })
    .finally(() => q.close());
  try {
    yield* q.drain();
    await work;
  } finally {
    // the consumer stopped early (stream cancelled) or the run ended: no model call may keep running
    stop();
    deps.signal?.removeEventListener('abort', stop);
  }
}

async function investigate(tlc: string, session: SessionData | undefined, deps: RunDeps, emit: Emit, signal: AbortSignal): Promise<void> {
  const ds = (deps.dataset ?? ((s?: SessionData) => loadDataset(s).ds))(session);
  // export links point at the seed-only GET routes, so a session run (more rows) gets none; the UI exports via POST
  const conn = await (deps.connect ?? ((d: Dataset) => connectLotzero(d, session ? undefined : deps.exportBaseUrl)))(ds);
  const tools = toolRecorder(conn, emit, deps.caps?.toolCalls);
  const maxTurns = deps.caps?.modelTurns ?? MAX_MODEL_TURNS;
  const served = new Set<string>();
  /** agents whose text fell back to the template although a model is configured, and why */
  const templated = new Map<AgentName, string>();
  const budget = deps.budget ?? (() => takeModelCall());
  let turns = 0;
  const write: Write = async (agent, system, facts, template, check) => {
    if (!deps.model) return template();
    if (turns >= maxTurns) throw new AgentFailure(`Model-turn cap reached (${maxTurns} per investigation)`);
    if (signal.aborted) throw new AgentFailure('Investigation cancelled');
    if (!budget()) {
      templated.set(agent, BUDGET_REASON);
      return template();
    }
    turns += 1;
    let c: Completion;
    try {
      c = await deps.model.complete(system, factsBlock(facts), signal);
    } catch (e) {
      throw new AgentFailure(`${agent} model call failed: ${message(e)}`);
    }
    const fallback = template();
    const problem = modelTextProblem(c.text, { facts, template: fallback, maxChars: MAX_TEXT_CHARS[agent] }) ?? check?.(c.text);
    if (!problem) {
      served.add(c.model);
      return c.text;
    }
    emit({ type: 'error', agent, message: `Model text discarded: ${problem}. Showing the template instead.` });
    templated.set(agent, 'model text discarded');
    return fallback;
  };
  /** Who wrote the narrative and draft, exactly (CONTRACT decision 6: template text is never presented as model text). */
  const writtenBy = (): string => {
    if (!deps.model) return TEMPLATE_LABEL;
    const parts = [...(served.size ? [[...served].join(', ')] : []), ...[...templated].map(([agent, why]) => `${agent}: template (${why})`)];
    return parts.length ? parts.join('; ') : deps.model.id;
  };

  try {
    const tracer = await runTracer(tlc, tools, emit, write);
    if (tracer.trace) {
      const [, herald, auditor] = await Promise.all([runScribe(tlc, tools, emit), runHerald(tracer.trace, ds, emit, write), runAuditor(tlc, tools, emit)]);
      const drafts = herald.state.drafts ?? [];
      const texts = [tracer.state.narrative, ...drafts.flatMap((d) => [d.subject, d.body]), auditor.state.notes].filter((x): x is string => typeof x === 'string');
      const ungrounded = ungroundedMentions(texts, stringsIn(tools.results), ds.locations.map((l) => l.name));
      const { affectedLots: tl, affectedLocations: tloc } = tracer.state;
      const { affectedLots: al, affectedLocations: aloc } = auditor.state;
      // compare the Tracer's *stated* sets, so a Tracer that drops a lot is caught; an Auditor that failed verified
      // nothing, so agree stays false with empty diffs (the panel shows "audit incomplete")
      const cmp = auditor.ok && tl && tloc && al && aloc ? compareSets({ affectedLots: tl, affectedLocations: tloc }, { affectedLots: al, affectedLocations: aloc }) : { agree: false, onlyTracer: [], onlyAuditor: [] };
      emit({ type: 'audit', ...cmp, ungrounded });
    }
  } finally {
    await conn.close();
  }
  emit({ type: 'done', model: writtenBy() });
}

async function runTracer(tlc: string, tools: ToolRecorder, emit: Emit, write: Write) {
  const state: Partial<TracerOutput> = {};
  let trace: TraceSummary | undefined;
  const r = await runAgent('Tracer', emit, state, async () => {
    const t = parse(
      TraceSummary,
      await tools.call('Tracer', 'trace_lot', { tlc, direction: 'both' }, (d) => {
        const s = d as TraceSummary;
        // BFS-R7 / 2.18: this is the Tracer's own fresh engine call over MCP (cold or warm), not the page's trace request
        return `${s.lots.length} lots, ${s.locations.length} locations; the Tracer's own engine call took ${formatMs(s.durationMs)}, cold or warm`;
      }),
      'trace_lot result',
    );
    trace = t;
    Object.assign(state, tracerLists(t, []));
    const gaps = parse(DataGapsResult, await tools.call('Tracer', 'list_data_gaps', {}, (d) => `${(d as DataGapsResult).count} gaps in the dataset`), 'list_data_gaps result');
    const lists = tracerLists(t, gaps.gaps);
    Object.assign(state, lists);
    const facts = tracerFacts(t, lists);
    state.narrative = await write('Tracer', TRACER_SYSTEM, facts, () => tracerTemplate(facts));
    emit({ type: 'text', agent: 'Tracer', delta: state.narrative });
  });
  return { ...r, trace };
}

async function runScribe(tlc: string, tools: ToolRecorder, emit: Emit) {
  const state: Partial<ScribeOutput> = { files: [] };
  return runAgent('Scribe', emit, state, async () => {
    for (const format of ['csv', 'xlsx'] as const) {
      const f = parse(FdaSheetResult, await tools.call('Scribe', 'export_fda_sheet', { tlc, format }, (d) => `${(d as FdaSheetResult).rowCount} rows`), 'export_fda_sheet result');
      state.files?.push({ kind: format === 'csv' ? 'fda_csv' : 'fda_xlsx', fileName: f.fileName, ...(f.url ? { url: f.url } : {}), rowCount: f.rowCount, generationMs: f.generationMs });
    }
    const e = parse(EpcisResult, await tools.call('Scribe', 'export_epcis', { tlc }, (d) => `${(d as EpcisResult).eventCount} events`), 'export_epcis result');
    state.files?.push({ kind: 'epcis', fileName: e.fileName, ...(e.url ? { url: e.url } : {}), rowCount: e.eventCount, generationMs: e.generationMs });
  });
}

/**
 * BFS-R10: one draft hold request per Hold Location. The lists come from holdLists over the engine's trace (the same pure
 * function the hold_lists tool wraps), called here by code; a model, if any, writes only the shared cover note.
 */
async function runHerald(trace: TraceSummary, ds: Dataset, emit: Emit, write: Write) {
  const state: Partial<HeraldOutput> = {};
  return runAgent('Herald', emit, state, async () => {
    const facts = heraldFacts(trace);
    const lists = holdLists(trace, ds);
    const withLines = lists.filter((l) => l.lines.length > 0);
    if (!withLines.length) {
      Object.assign(state, { drafts: [], skippedLocations: lists.length, factsUsed: [] });
      emit({ type: 'text', agent: 'Herald', delta: heraldNoNotice(facts) });
      return;
    }
    const text = await write('Herald', HERALD_SYSTEM, facts, () => heraldCoverTemplate(facts), (t) => coverViolation(parseCover(t), facts));
    const cover = parseCover(text);
    const violation = heraldViolation(cover);
    if (violation) throw new AgentFailure(`Draft discarded: ${violation}`);
    const drafts = heraldDrafts(facts, lists, cover);
    Object.assign(state, { drafts, skippedLocations: lists.length - drafts.length, factsUsed: factsUsed(drafts.map((d) => `${d.subject}\n${d.body}`).join('\n'), facts) });
    drafts.forEach((d, i) => emit({ type: 'text', agent: 'Herald', delta: `${i ? '\n\n' : ''}Subject: ${d.subject}\n\n${d.body}` }));
  });
}

async function runAuditor(tlc: string, tools: ToolRecorder, emit: Emit) {
  const state: Partial<AuditorOutput> = {};
  return runAgent('Auditor', emit, state, async () => {
    const t = parse(TraceSummary, await tools.call('Auditor', 'trace_lot', { tlc, direction: 'both' }, (d) => `${(d as TraceSummary).lots.length} lots (fresh trace)`), 'trace_lot result');
    Object.assign(state, affectedSets(t));
    const s = parse(ScopeResult, await tools.call('Auditor', 'scope_shrink', { tlc }, (d) => `${formatShrinkPct((d as ScopeResult).shrinkPct)} smaller than a SKU recall`), 'scope_shrink result');
    const sets = affectedSets(t);
    state.notes =
      `Fresh trace: ${sets.affectedLots.length} affected lots at ${sets.affectedLocations.length} locations. ` +
      `Lot-level recall: ${formatLb(s.lotLevel.lbs)} at ${s.lotLevel.stores} stores; SKU-level recall (±${s.windowDays} days): ${formatLb(s.skuLevel.lbs)} at ${s.skuLevel.stores} stores, ` +
      `so the lot-level recall is ${formatShrinkPct(s.shrinkPct)} fewer pounds.`;
  });
}
