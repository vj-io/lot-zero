'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, type AgentName, type SessionData } from '@lotzero/core';
import { AuditorOutput, HeraldDraft, ScribeOutput, TracerOutput } from '@/lib/crew/agents';
import { freshRun, reduceRun, takeFrames, type AgentView, type Audit, type CrewRun } from '@/lib/crew/view';
import { exportFile, type ExportKind } from '@/lib/ui/api';
import { formatInt, plural } from '@/lib/ui/format';
import { crewModelLabel } from '@/lib/ui/labels';
import { hasRows } from '@/lib/ui/session';
import { Term } from '../Marks';
import { TwoLineButton } from '../TwoLineButton';

// Ghost Crew panel (GC-6): streams POST /api/crew/investigate and shows each agent's steps, tool calls (name, args,
// ms, ok), the audit verdict, the Herald draft (never sent) and the model/template label exactly as the server sent it.

const AGENTS: { name: AgentName; job: string }[] = [
  { name: 'Tracer', job: 'Finds the source and the spread, and names data gaps.' },
  { name: 'Scribe', job: 'Produces the FDA spreadsheet and the EPCIS file.' },
  { name: 'Herald', job: 'Drafts a hold notice for each location from its hold list. Nothing is sent.' },
  { name: 'Auditor', job: 'Re-traces on its own and checks the Tracer.' },
];
const FILE_LABEL: Record<ScribeOutput['files'][number]['kind'], { title: string; kind: ExportKind; unit: string }> = {
  fda_csv: { title: 'FDA sortable spreadsheet · CSV', kind: 'csv', unit: 'row' },
  fda_xlsx: { title: 'FDA sortable spreadsheet · XLSX', kind: 'xlsx', unit: 'row' },
  epcis: { title: 'EPCIS 2.0 · JSON-LD', kind: 'epcis', unit: 'event' },
};

const argText = (args: unknown) => {
  const entries = args && typeof args === 'object' ? Object.entries(args as Record<string, unknown>) : [];
  return entries.length ? entries.map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', ') : 'no arguments';
};

export function GhostCrewPanel({ tlc, session }: { tlc: string; session?: SessionData | null }) {
  const [run, setRun] = useState<CrewRun>(() => freshRun('idle'));
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function start() {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setRun(freshRun('running'));
    const fail = (problem: string) => setRun((r) => ({ ...r, phase: 'failed', problem }));
    let res: Response;
    try {
      res = await fetch('/api/crew/investigate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tlc, ...(hasRows(session ?? null) ? { session } : {}) }),
        signal: ctl.signal,
      });
    } catch {
      if (!ctl.signal.aborted) fail('Could not reach the server. Check the connection and retry.');
      return;
    }
    if (!res.ok || !res.body) {
      const body = ApiError.safeParse(await res.json().catch(() => null));
      fail(body.success ? body.data.error.message : `The server answered HTTP ${res.status}.`);
      return;
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const { events, rest } = takeFrames(buf + value);
        buf = rest;
        if (events.length) setRun((r) => events.reduce(reduceRun, r));
      }
    } catch {
      if (ctl.signal.aborted) return;
    }
    setRun((r) => (r.phase === 'running' ? { ...r, phase: 'failed', problem: 'The stream ended before the investigation finished. Run it again.' } : r));
  }

  const busy = run.phase === 'running';
  return (
    <section aria-labelledby="crew-title" className="panel">
      <h2 id="crew-title" className="panel-title">
        <Term themed="Ghost Crew" plain="Investigation agents" />
      </h2>
      <p className="mt-1 text-sm text-muted">
        Four agents investigate <span className="mono lot-code text-text">{tlc}</span> with the same tools Kiro uses. The trace engine decides every lot and location; the agents copy, explain and check.
      </p>
      <button type="button" className="btn btn-secondary two-line-btn mt-3 w-full text-base md:w-auto" onClick={() => void start()} disabled={busy || !tlc}>
        {busy ? <TwoLineButton plain="Investigating…" /> : <TwoLineButton plain="Run the investigation" themed="Ghost Crew" />}
      </button>
      {run.problem && (
        <p role="alert" className="mt-3 alert p-3 text-sm">
          <span className="mark-warn">✕ The investigation did not finish.</span> {run.problem}
        </p>
      )}
      {run.audit && <AuditBanner audit={run.audit} tracer={run.agents.Tracer.summary} />}
      {run.phase !== 'idle' && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {AGENTS.map(({ name, job }) => (
            <AgentCard key={name} name={name} job={job} view={run.agents[name]} tlc={tlc} session={session ?? null} written={run.model ? <WrittenBy model={run.model} /> : null} />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Who wrote the narrative and the drafts: the model's name, or the demo-mode line ("a template wrote ... No model ran").
 * Shown directly above the drafts it describes (VR-R17); the strings come from crewModelLabel unchanged.
 */
function WrittenBy({ model }: { model: string }) {
  return (
    <p className="mt-3 text-sm text-muted">
      {model === crewModelLabel(model) ? (
        <>
          Narrative and draft written by: <span className="mono text-text">{model}</span>
        </>
      ) : (
        crewModelLabel(model)
      )}
    </p>
  );
}

function AuditBanner({ audit, tracer }: { audit: Audit; tracer: Record<string, unknown> | undefined }) {
  const disagree = audit.onlyTracer.length > 0 || audit.onlyAuditor.length > 0;
  const t = TracerOutput.partial().safeParse(tracer ?? {});
  return (
    <div className="mt-3 flex flex-col gap-2">
      {audit.agree ? (
        <p role="status" className="rounded-md border border-hairline bg-surface-2 p-3 text-sm">
          <span className="font-semibold text-ok">✓ Auditor agrees.</span> Its own trace found the same{' '}
          {t.success && t.data.affectedLots && t.data.affectedLocations ? `${plural(t.data.affectedLots.length, 'lot')} and ${plural(t.data.affectedLocations.length, 'location')}` : 'lots and locations'} as the Tracer.
        </p>
      ) : (
        <div role="alert" className="alert p-3 text-sm">
          <p className="mark-warn">
            <span aria-hidden="true">⚠</span> {disagree ? 'Auditor disagrees with the Tracer.' : 'Audit incomplete: the Auditor could not check the Tracer.'}
          </p>
          {audit.onlyAuditor.length > 0 && <DiffList label="Missing from the Tracer's summary" items={audit.onlyAuditor} />}
          {audit.onlyTracer.length > 0 && <DiffList label="In the Tracer's summary but not in the Auditor's trace" items={audit.onlyTracer} />}
        </div>
      )}
      {audit.ungrounded.length > 0 && (
        <div role="alert" className="alert p-3 text-sm">
          <p className="mark-warn">
            <span aria-hidden="true">⚠</span> Agent text names lots or locations that no tool returned. Do not rely on them.
          </p>
          <DiffList label="Not found in this run's tool results" items={audit.ungrounded} />
        </div>
      )}
    </div>
  );
}

function DiffList({ label, items }: { label: string; items: string[] }) {
  return (
    <>
      <p className="mt-2 text-muted">{label}:</p>
      <ul className="mt-1 flex flex-wrap gap-1">
        {items.map((x) => (
          <li key={x} className="tag">
            {x}
          </li>
        ))}
      </ul>
    </>
  );
}

const STATUS: Record<AgentView['status'], { text: string; className: string }> = {
  waiting: { text: '○ Waiting', className: 'text-muted' },
  running: { text: '◐ Running…', className: 'text-text' },
  ok: { text: '✓ Done', className: 'text-ok' },
  failed: { text: '✕ Failed', className: 'mark-warn' },
};

function AgentCard({ name, job, view, tlc, session, written }: { name: AgentName; job: string; view: AgentView; tlc: string; session: SessionData | null; written: ReactNode }) {
  const id = `crew-${name.toLowerCase()}`;
  const st = STATUS[view.status];
  return (
    <section aria-labelledby={id} className="rounded-md border border-hairline bg-surface-2 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={id} className="font-semibold">
          {name}
        </h3>
        <span className={`text-sm ${st.className}`}>{st.text}</span>
      </div>
      <p className="text-sm text-muted">{job}</p>
      <ol aria-live="polite" aria-label={`${name} steps`} className="mt-2 flex flex-col gap-1">
        {view.steps.map((s, i) =>
          s.kind === 'tool' ? (
            <li key={i} className={`tag flex-wrap whitespace-normal ${s.ok ? '' : 'border-text'}`}>
              <span className="font-semibold">{s.tool}</span>
              <span className="text-muted">({argText(s.args)})</span>
              <span>· {formatInt(Math.round(s.durationMs))} ms tool call</span>
              {s.ok ? <span className="text-ok">· ✓ ok</span> : <span className="mark-warn">· ✕ failed</span>}
              {s.summary && <span className="text-muted">· {s.summary}</span>}
            </li>
          ) : (
            <li key={i} className="text-sm">
              <span className="mark-warn">✕ Failed:</span> {s.message}
            </li>
          ),
        )}
      </ol>
      {name === 'Tracer' && <TracerBody view={view} />}
      {name === 'Scribe' && <ScribeBody view={view} tlc={tlc} session={session} />}
      {name === 'Herald' && (
        <>
          {written}
          <HeraldBody view={view} />
        </>
      )}
      {name === 'Auditor' && <AuditorBody view={view} />}
    </section>
  );
}

function TracerBody({ view }: { view: AgentView }) {
  const t = TracerOutput.partial().safeParse(view.summary ?? {});
  const d = t.success ? t.data : {};
  return (
    <div className="mt-2 text-sm">
      {view.text && <p>{view.text}</p>}
      {d.sourceLots && d.affectedLots && d.affectedLocations && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted">Source</dt>
          <dd className="mono">{d.sourceLots.join(', ')}</dd>
          <dt className="text-muted">Affected</dt>
          <dd>
            {plural(d.affectedLots.length, 'lot')} · {plural(d.affectedLocations.length, 'location')}
          </dd>
          <dt className="text-muted">Data gaps</dt>
          <dd>{d.dataGaps?.length ? <ul className="list-disc pl-4">{d.dataGaps.map((g, i) => <li key={i}>{g.message}</li>)}</ul> : 'none on this path'}</dd>
        </dl>
      )}
    </div>
  );
}

function ScribeBody({ view, tlc, session }: { view: AgentView; tlc: string; session: SessionData | null }) {
  const [note, setNote] = useState('');
  const s = ScribeOutput.partial().safeParse(view.summary ?? {});
  const files = s.success ? (s.data.files ?? []) : [];
  async function download(kind: ExportKind) {
    setNote('Preparing the download…');
    const r = await exportFile(kind, tlc, session);
    if (!r.ok) {
      setNote(`Download failed: ${r.error.message}`);
      return;
    }
    const url = URL.createObjectURL(r.value.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = r.value.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote(`Downloaded ${r.value.fileName}`);
  }
  if (!files.length) return null;
  return (
    <div className="mt-2">
      <ul className="flex flex-col gap-2" aria-label="Files from the Scribe">
        {files.map((f) => {
          const l = FILE_LABEL[f.kind];
          return (
            <li key={f.kind} className="text-sm">
              <p className="font-semibold">{l.title}</p>
              <p className="mono text-xs text-muted">
                {plural(f.rowCount, l.unit)} · generated in {formatInt(Math.round(f.generationMs))} ms
              </p>
              <button type="button" className="btn btn-secondary mt-1" onClick={() => void download(l.kind)}>
                Download {l.kind === 'epcis' ? 'JSON-LD' : l.kind.toUpperCase()}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-xs text-muted" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

/**
 * BFS-R10: one draft per location, its lots copied by code from the hold lists. Each opens on its own; none is sent.
 * A summary without drafts (an older server, or the no-notice case) falls back to the single text box.
 */
function HeraldBody({ view }: { view: AgentView }) {
  const parsed = HeraldDraft.array().safeParse(view.summary?.drafts);
  const drafts = parsed.success ? parsed.data : [];
  if (!drafts.length) return view.text ? <DraftBox text={view.text} /> : null;
  return (
    <div className="mt-2">
      <p className="text-sm font-semibold">
        Drafts for {plural(drafts.length, 'location')} — not sent
      </p>
      <p className="text-xs text-muted">Each lists only the lots and quantities that location received, as recorded. Review and send them yourself; LOT ZERO sends nothing.</p>
      <ul className="mt-2 flex flex-col gap-1">
        {drafts.map((d) => (
          <li key={d.locationId}>
            <details className="rounded-md border border-hairline bg-bg px-2">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <span className="font-semibold">{d.name}</span>
                <span className="text-muted">
                  {d.type === 'dc' ? 'DC' : 'Store'} · {plural(new Set(d.lines.map((l) => l.tlc)).size, 'lot')}
                </span>
              </summary>
              <DraftBox text={`Subject: ${d.subject}\n\n${d.body}`} />
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DraftBox({ text }: { text: string }) {
  const [copied, setCopied] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Draft copied.');
    } catch {
      setCopied('Copy failed: select the text and copy it by hand.');
    }
  }
  return (
    <figure className="mt-2">
      <figcaption className="text-sm font-semibold">Draft — not sent</figcaption>
      {/* tabIndex lets keyboard users scroll a long draft (axe scrollable-region-focusable) */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <pre tabIndex={0} className="mono mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-control bg-bg p-2 text-xs">{text}</pre>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" className="btn btn-secondary" onClick={() => void copy()}>
          Copy draft
        </button>
        <span className="text-xs text-muted" aria-live="polite">
          {copied}
        </span>
      </div>
    </figure>
  );
}

function AuditorBody({ view }: { view: AgentView }) {
  const a = AuditorOutput.partial().safeParse(view.summary ?? {});
  return a.success && a.data.notes ? <p className="mt-2 text-sm">{a.data.notes}</p> : null;
}
