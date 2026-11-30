#!/usr/bin/env node
// Summarises the Kiro CLI session transcripts in docs/kiro-evidence/sessions (stream-json, optionally .gz), the spec
// folders, the build ledger and the git history into docs/kiro-evidence/SUMMARY.md, so the write-up's Kiro numbers are
// counted, never typed. Re-run it whenever a Kiro session, spec task or commit lands.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SESSIONS = path.join(ROOT, 'docs/kiro-evidence/sessions');
const SPECS = path.join(ROOT, '.kiro/specs');
const LEDGER = path.join(ROOT, 'docs/KIRO_LEDGER.md');

const inc = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

// A hook that refuses a call makes Kiro fail that tool call with one of these texts: "PreTaskExec hook blocked task …"
// (session 02b) or "Tool "fs_write" was intercepted by PreToolUse hooks before execution" (sessions 13 and 14a).
const BLOCK = /\b(PreToolUse|PreTaskExec) hook blocked\b|intercepted by (PreToolUse|PreTaskExec) hooks\b/;
export const BLOCK_TRIGGERS = ['PreToolUse', 'PreTaskExec'];
// A custom agent's permissions.rules refusal: "Blocked by a permission rule (deny shell matching "*")" (session 14b).
const PERMISSION = /Blocked by a permission rule \(deny (\w+)/;

export const SURFACES = ['Kiro CLI (local)', 'Kiro Web (cloud)'];
const SPEC_REQUIREMENTS = /\.kiro\/specs\/([^/]+)\/requirements\.md$/;
/** Local CLI transcripts report the sandbox as `disabled`; Kiro Web cloud sessions report an `active` sandbox. */
export const surfaceOf = (sandboxActive) => SURFACES[sandboxActive ? 1 : 0];

/** Sub-agent kind: the spec workflows that write requirements/design/tasks, spec-task runs by outcome, anything else by name. */
export function subagentKind(name, status) {
  if (/-workflow$/.test(name)) return 'spec-writing';
  if (name === 'spec-task-execution') return `spec-task-execution ${status || 'unfinished'}`;
  return `${name || 'unnamed'}${status === 'failed' ? ' failed' : ''}`;
}

export function summariseSession(text) {
  const s = {
    engine: '',
    sessionId: '',
    runs: 0,
    sandboxActive: false,
    specsWrittenBySubagent: new Set(),
    permissionBlocks: new Map(),
    credits: 0,
    tools: new Map(),
    mcp: new Map(),
    mcpErrors: new Map(),
    hooks: new Map(),
    blocks: new Map(),
    subagents: new Map(),
    taskStatus: 0,
    pbtStatus: 0,
    finished: '',
    lines: 0,
  };
  const seenHookOps = new Set();
  const calls = new Map(); // toolCallId -> { title, name, status, error, blocked }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    s.lines++;
    if (!s.sessionId && typeof e.data?.sessionId === 'string') s.sessionId = e.data.sessionId;
    if (e.type === 'runStarted') {
      s.runs++;
      s.engine = e.data?.engine ?? '';
    }
    if (e.type === 'sandboxStatus' && e.data?.status === 'active') s.sandboxActive = true;
    if (e.type === 'runFinished' || e.type === 'runError') s.finished = e.type === 'runError' ? `error: ${e.data?.message ?? ''}` : (e.data?.status ?? 'finished');
    if (e.type === 'metadata')
      for (const m of e.data?.meteringUsage ?? []) if (/^credit/.test(m?.unit ?? '') && Number.isFinite(m.value)) s.credits += m.value;
    const u = e.data?.update;
    if (!u) continue;
    const hook = u._meta?.kiro?.hook;
    if (hook && hook.status === 'completed' && !seenHookOps.has(hook.operationId)) {
      seenHookOps.add(hook.operationId);
      inc(s.hooks, hook.name);
    }
    // A spec written by Kiro's spec workflow: its requirements.md is created by a sub-agent (spec-writing sub-agents run
    // as subtasks; Kiro's main agent or a shell heredoc writing the file does not count).
    const specFile = u.sessionUpdate === 'tool_call' && u._meta?.kiro?.agentSubtaskId && u.title === 'Write File' && SPEC_REQUIREMENTS.exec(u.rawInput?.path ?? '');
    if (specFile) s.specsWrittenBySubagent.add(specFile[1]);
    if ((u.sessionUpdate === 'tool_call' || u.sessionUpdate === 'tool_call_update') && u.toolCallId) {
      const c = calls.get(u.toolCallId) ?? {};
      if (typeof u.title === 'string') c.title = u.title;
      if (typeof u.rawInput?.name === 'string') c.name = u.rawInput.name;
      if (u.status) c.status = u.status;
      const resp = u.rawOutput?.response;
      if (typeof resp === 'string' && resp.startsWith('Error')) c.error = true;
      const text = JSON.stringify(u.content ?? '') + JSON.stringify(u.rawOutput ?? '');
      const blocked = BLOCK.exec(text);
      if (blocked) c.blocked = blocked[1] ?? blocked[2];
      const denied = PERMISSION.exec(text);
      if (denied) c.denied = denied[1];
      calls.set(u.toolCallId, c);
    }
    if (u.sessionUpdate === 'tool_call' && typeof u.title === 'string') {
      const t = u.title;
      if (t.startsWith('@')) inc(s.mcp, t);
      else if (t === 'task_status') s.taskStatus++;
      else if (t === 'pbt_status') s.pbtStatus++;
      else if (!t.startsWith('Sub-agent') && t.length < 40) inc(s.tools, t);
    }
  }
  for (const c of calls.values()) {
    if (c.title?.startsWith('Sub-agent')) inc(s.subagents, subagentKind(c.name ?? c.title.replace(/^Sub-agent:\s*/, ''), c.status));
    if (c.title?.startsWith('@') && (c.error || c.status === 'failed')) inc(s.mcpErrors, c.title);
    if (c.blocked) inc(s.blocks, c.blocked);
    if (c.denied) inc(s.permissionBlocks, c.denied);
  }
  s.surface = surfaceOf(s.sandboxActive);
  return s;
}

export function specProgress(tasksMd) {
  const done = (tasksMd.match(/^\s*- \[x\]/gim) ?? []).length;
  const open = (tasksMd.match(/^\s*- \[ \]/gm) ?? []).length;
  return { done, total: done + open };
}

/** Requirement lines that state a SHALL (EARS clauses and plain "THE system SHALL" lines alike). */
export const shallLines = (md) => md.split('\n').filter((l) => /\bSHALL\b/.test(l)).length;

/** How each ledger row was made, read from its Notes cell (the last cell; `\|` inside a cell is not a separator). */
export function ledgerKinds(md) {
  const kinds = new Map(['backfilled from tasks.md', 'recorded from tasks.md after the session', 'written by the hook during a session'].map((k) => [k, 0]));
  for (const line of md.split('\n')) {
    if (!/^\|\s*\d{4}-\d\d-\d\dT/.test(line)) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/);
    const note = (cells.at(-1) ?? '').trim();
    const kind = /^backfilled/.test(note)
      ? 'backfilled from tasks.md'
      : /^recorded from tasks\.md after the session/.test(note)
        ? 'recorded from tasks.md after the session'
        : /^PostTaskExec/.test(note)
          ? 'written by the hook during a session'
          : 'other';
    inc(kinds, kind);
  }
  return kinds;
}

// ---- Kiro's share of the repository, from git ----

/** A commit is Kiro's when its message carries a `Built-with: Kiro CLI …` or `Built-with: Kiro Web …` trailer. */
export const isKiroTrailer = (v) => /^Kiro (CLI|Web)\b/.test(v.trim());
export const CODE_FILE = /\.(ts|tsx|mjs|js|cjs|css)$/;
/** Property tests live in TypeScript test files; docs and this script's own fixtures mention `fc.assert(` too. */
export const TEST_FILE = /\.test\.tsx?$/;

/** Split `git log --format=%x00%H%x01<trailer>%x01 …` output into { sha, kiro, body }. */
export function splitLog(out) {
  return out
    .split('\0')
    .filter((c) => c.trim())
    .map((c) => {
      const [sha = '', trailer = '', body = ''] = c.split('\x01');
      return { sha: sha.trim(), kiro: trailer.split(',').some(isKiroTrailer), body };
    });
}

/** Lines added to code files, from a `--numstat` body ("added<TAB>deleted<TAB>path"; binary files show "-"). */
export function codeLinesAdded(numstat) {
  let n = 0;
  for (const line of numstat.split('\n')) {
    const m = /^(\d+)\t(\d+|-)\t(.+)$/.exec(line);
    if (m && CODE_FILE.test(m[3].replace(/[{}]/g, ''))) n += Number(m[1]);
  }
  return n;
}

/** Occurrences of `needle` on added lines of a unified diff, in files whose path matches `fileRe` (default: all). */
export function addedOccurrences(patch, needle, fileRe = /./) {
  let n = 0;
  let inFile = false;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++ ')) inFile = fileRe.test(line.slice(4).replace(/^b\//, ''));
    else if (inFile && line.startsWith('+')) n += line.split(needle).length - 1;
  }
  return n;
}

/** Spec directory -> sha of the oldest commit that added a file in it, from `git log --reverse --diff-filter=A --name-only`. */
export function specCreators(log) {
  const created = new Map();
  for (const { sha, body } of splitLog(log))
    for (const f of body.split('\n')) {
      const m = /^\.kiro\/specs\/([^/]+)\//.exec(f.trim());
      if (m && !created.has(m[1])) created.set(m[1], sha);
    }
  return created;
}

const FMT = '--format=%x00%H%x01%(trailers:key=Built-with,valueonly,separator=%x2C)%x01';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });

function gitShare() {
  const numstat = splitLog(git('log', FMT, '--numstat'));
  const patches = splitLog(git('log', FMT, '-p', '--unified=0', '--no-color'));
  const kiroShas = new Set(numstat.filter((c) => c.kiro).map((c) => c.sha));
  const sum = (list, f) => list.reduce((n, c) => n + f(c), 0);
  return {
    head: git('rev-parse', '--short', 'HEAD').trim(),
    kiroShas,
    commits: { kiro: kiroShas.size, all: numstat.length },
    code: { kiro: sum(numstat.filter((c) => c.kiro), (c) => codeLinesAdded(c.body)), all: sum(numstat, (c) => codeLinesAdded(c.body)) },
    props: {
      kiro: sum(patches.filter((c) => c.kiro), (c) => addedOccurrences(c.body, 'fc.assert(', TEST_FILE)),
      all: sum(patches, (c) => addedOccurrences(c.body, 'fc.assert(', TEST_FILE)),
    },
    specCreators: specCreators(git('log', '--reverse', '--diff-filter=A', '--name-only', FMT, '--', '.kiro/specs')),
  };
}

const table = (m) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
const pct = (k, all) => (all ? `${Math.round((k / all) * 100)}%` : '—');
const num = (n) => n.toLocaleString('en-US');

function main() {
  const out = [
    '# Kiro evidence summary',
    '',
    'Generated by `node scripts/kiro-evidence.mjs` from the raw Kiro transcripts in `sessions/` (`--output-format stream-json`), the spec folders, `docs/KIRO_LEDGER.md` and the git history. Counts only; nothing typed by hand. A *session* is one Kiro session id; a *run* is one `kiro-cli` invocation (`runStarted`), so a resumed session has several runs, and one transcript file can hold several runs. The surface is Kiro Web (cloud) when the transcript reports an active sandbox, else Kiro CLI on this machine.',
    '',
  ];
  const totals = {
    specsWrittenBySubagent: new Set(),
    hooks: new Map(),
    blocks: new Map(BLOCK_TRIGGERS.map((t) => [t, 0])),
    permissionBlocks: new Map(),
    mcp: new Map(),
    mcpErrors: new Map(),
    subagents: new Map(),
    transcripts: 0,
    runs: 0,
    ids: new Set(),
    credits: 0,
    surfaces: new Map(SURFACES.map((k) => [k, { ids: new Set(), runs: 0, credits: 0 }])),
  };
  out.push(
    '## Transcripts',
    '',
    '| Transcript | Surface | Session id | Runs | Engine | Result | Credits | MCP tool calls | Hook fires | Hook blocks | Permission-rule blocks | Sub-agent calls | Task / PBT status updates |',
    '|---|---|---|---:|---|---|---:|---|---|---|---|---|---|',
  );
  for (const f of readdirSync(SESSIONS).filter((n) => /\.jsonl(\.gz)?$/.test(n)).sort()) {
    const buf = readFileSync(path.join(SESSIONS, f));
    const s = summariseSession((f.endsWith('.gz') ? gunzipSync(buf) : buf).toString('utf8'));
    const surface = totals.surfaces.get(s.surface);
    totals.transcripts++;
    totals.runs += s.runs;
    surface.runs += s.runs;
    if (s.sessionId) {
      totals.ids.add(s.sessionId);
      surface.ids.add(s.sessionId);
    }
    totals.credits += s.credits;
    surface.credits += s.credits;
    for (const [k, v] of s.hooks) inc(totals.hooks, k, v);
    for (const [k, v] of s.blocks) inc(totals.blocks, k, v);
    for (const [k, v] of s.permissionBlocks) inc(totals.permissionBlocks, k, v);
    for (const [k, v] of s.mcp) inc(totals.mcp, k, v);
    for (const [k, v] of s.mcpErrors) inc(totals.mcpErrors, k, v);
    for (const [k, v] of s.subagents) inc(totals.subagents, k, v);
    for (const spec of s.specsWrittenBySubagent) totals.specsWrittenBySubagent.add(spec);
    out.push(
      `| ${f.replace(/\.jsonl(\.gz)?$/, '')} | ${s.surface} | \`${s.sessionId.replace(/^sess_/, '').slice(0, 8)}\` | ${s.runs} | ${s.engine} | ${s.finished} | ${s.credits.toFixed(2)} | ${table(s.mcp)} | ${table(s.hooks)} | ${table(s.blocks)} | ${table(s.permissionBlocks)} | ${table(s.subagents)} | ${s.taskStatus} / ${s.pbtStatus} |`,
    );
  }
  const subTotal = [...totals.subagents.values()].reduce((a, b) => a + b, 0);
  out.push(
    '',
    '## Totals',
    '',
    `- Sessions: ${totals.ids.size}`,
    `- Runs: ${totals.runs}`,
    `- Transcripts: ${totals.transcripts}`,
    `- Credits: ${totals.credits.toFixed(2)}`,
    `- Hook fires: ${table(totals.hooks)}`,
    `- Hook blocks: ${table(totals.blocks)}`,
    `- Permission-rule blocks: ${table(totals.permissionBlocks)}`,
    `- MCP tool calls: ${table(totals.mcp)}`,
    `- MCP calls that returned an error: ${table(totals.mcpErrors)}`,
    `- Sub-agent calls: ${subTotal}`,
    `- Sub-agent calls by kind: ${table(totals.subagents)}`,
    '',
    'Credits are summed from each transcript\'s `meteringUsage`. Hook blocks count tool calls Kiro failed because a `PreToolUse` or `PreTaskExec` hook refused them; permission-rule blocks count calls a custom agent\'s `permissions.rules` refused, by capability. Sub-agent kinds: `spec-writing` = the spec workflows that write requirements, design and tasks; `spec-task-execution` = Kiro\'s spec-task runner, by outcome; `kirocrew-worker` = Kiro Crew\'s worker agent, which leaves no transcript here; a custom agent\'s name = a call to that agent as a sub-agent.',
    '',
    '## Surfaces',
    '',
    '| Surface | Sessions | Runs | Credits |',
    '|---|---:|---:|---:|',
    ...[...totals.surfaces].map(([k, v]) => `| ${k} | ${v.ids.size} | ${v.runs} | ${v.credits.toFixed(2)} |`),
    '',
    'Kiro Crew\'s own agent turns and the Kiro IDE leave no transcript here, so they are not in this table.',
    '',
  );

  const share = gitShare();
  out.push(
    '## Specs',
    '',
    '"Written by Kiro\'s spec-workflow sub-agents" means a transcript shows a sub-agent creating the spec\'s `requirements.md`. Spec mode also leaves a `.config.kiro` marker, but a marker written through the shell (session 18) proves nothing on its own. The seven original specs were drafted before the Kiro sessions and first implemented with Claude Code (see docs/PRIOR_WORK_DISCLOSURE.md).',
    '',
    '| Spec | Tasks done | Written by Kiro\'s spec-workflow sub-agents | Spec-mode marker (`.config.kiro`) | Created in a Kiro commit | SHALL lines |',
    '|---|---|---|---|---|---:|',
  );
  const shall = { kiro: 0, all: 0, kiroSpecs: 0 };
  for (const d of readdirSync(SPECS, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name).sort()) {
    const read = (f) => (existsSync(path.join(SPECS, d, f)) ? readFileSync(path.join(SPECS, d, f), 'utf8') : undefined);
    const tasks = read('tasks.md');
    const p = tasks === undefined ? undefined : specProgress(tasks);
    const byWorkflow = existsSync(path.join(SPECS, d, '.config.kiro'));
    const byCommit = share.kiroShas.has(share.specCreators.get(d) ?? '');
    const n = shallLines(read('requirements.md') ?? '');
    shall.all += n;
    if (byWorkflow || byCommit) {
      shall.kiro += n;
      shall.kiroSpecs++;
    }
    const bySubagent = totals.specsWrittenBySubagent.has(d);
    const yn = (b) => (b ? 'yes' : 'no');
    out.push(`| ${d} | ${p ? `${p.done} / ${p.total}` : '(no tasks.md)'} | ${yn(bySubagent)} | ${yn(byWorkflow)} | ${yn(byCommit)} | ${n} |`);
  }

  const kinds = ledgerKinds(existsSync(LEDGER) ? readFileSync(LEDGER, 'utf8') : '');
  out.push(
    '',
    '## Ledger',
    '',
    `- Rows: ${[...kinds.values()].reduce((a, b) => a + b, 0)}`,
    `- Rows by how they were made: ${table(kinds)}`,
    '',
    '## Kiro\'s share',
    '',
    `Counted on commit \`${share.head}\` (merge commits add no lines of their own). A commit is Kiro's when its message carries a \`Built-with: Kiro CLI …\` or \`Built-with: Kiro Web …\` trailer.`,
    '',
    '| What | Kiro | All | Kiro\'s share |',
    '|---|---:|---:|---:|',
    `| Commits | ${num(share.commits.kiro)} | ${num(share.commits.all)} | ${pct(share.commits.kiro, share.commits.all)} |`,
    `| Code lines added (\`.ts .tsx .mjs .js .cjs .css\`) | ${num(share.code.kiro)} | ${num(share.code.all)} | ${pct(share.code.kiro, share.code.all)} |`,
    `| Property tests added (\`fc.assert(\` calls in \`*.test.ts\` files) | ${num(share.props.kiro)} | ${num(share.props.all)} | ${pct(share.props.kiro, share.props.all)} |`,
    `| SHALL lines in requirements.md (Kiro: the ${shall.kiroSpecs} specs with a spec-mode marker or created in a Kiro commit) | ${num(shall.kiro)} | ${num(shall.all)} | ${pct(shall.kiro, shall.all)} |`,
  );
  writeFileSync(path.join(ROOT, 'docs/kiro-evidence/SUMMARY.md'), out.join('\n') + '\n');
  process.stdout.write(out.join('\n') + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
