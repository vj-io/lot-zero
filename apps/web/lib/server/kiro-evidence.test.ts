import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findRepoRoot, LEDGER_PATH, loadKiroEvidence, parseLedger, parseSummary, SUMMARY_PATH, total } from './kiro-evidence';

// /kiro page numbers: read from the evidence files, never hard-coded.

const SUMMARY = `# Kiro evidence summary

## Sessions

| Session | Engine | Result | MCP tool calls | Hook fires | Spec sub-agents | Task / PBT status updates |
|---|---|---|---|---|---:|---|
| 01-a | v3 | success | @lotzero/trace_lot 2 | hook-a 1 | 0 | 0 / 0 |

## Totals

- Sessions: 3
- Runs: 4
- Credits: 1014.44
- Hook fires: guard-golden-fixtures 12 · spec-drift-check 4
- Hook blocks: PreTaskExec 1 · PreToolUse 0
- Permission-rule blocks: fs_write 2 · shell 1
- MCP tool calls: @lotzero/trace_lot 2 · @lotzero/scope_shrink 1
- MCP calls that returned an error: —
- Sub-agent calls: 9
- Sub-agent calls by kind: spec-task-execution completed 5 · spec-writing 3 · kirocrew-worker 1

Prose.

## Surfaces

| Surface | Sessions | Runs | Credits |
|---|---:|---:|---:|
| Kiro CLI (local) | 2 | 3 | 1000.40 |
| Kiro Web (cloud) | 1 | 1 | 14.04 |

## Specs

| Spec | Tasks done | Run by Kiro's spec workflow |
|---|---|---|
| alpha | 4 / 5 | yes |
| beta | 2 / 2 | no |
| gamma | 7 / 7 | yes |

## Ledger

- Rows: 2

## Kiro's share

Counted on commit \`abc1234\`.

| What | Kiro | All | Kiro's share |
|---|---:|---:|---:|
| Commits | 12 | 53 | 23% |
| Code lines added (\`.ts .tsx\`) | 10,502 | 27,308 | 38% |
`;

const LEDGER = `# Kiro ledger

Text.

| Date | Spec | Task | Requirement IDs | Tests added | Notes |
|---|---|---|---|---|---|
| 2026-11-30 | alpha | 1. a \\| b | X-1 | 0 | n |
| 2026-11-30 | alpha | 2. c | X-2 | 0 | n |
`;

describe('Kiro evidence parser (/kiro page)', () => {
  it('reads sessions, runs, credits, hooks, MCP calls, sub-agents by kind, Kiro-run specs and Kiro\'s share', () => {
    const r = parseSummary(SUMMARY);
    expect(r).toEqual({
      ok: true,
      value: {
        sessions: 3,
        runs: 4,
        credits: 1014.44,
        hookFires: [
          { name: 'guard-golden-fixtures', count: 12 },
          { name: 'spec-drift-check', count: 4 },
        ],
        hookBlocks: [
          { name: 'PreTaskExec', count: 1 },
          { name: 'PreToolUse', count: 0 },
        ],
        permissionBlocks: [
          { name: 'fs_write', count: 2 },
          { name: 'shell', count: 1 },
        ],
        mcpCalls: [
          { name: '@lotzero/trace_lot', count: 2 },
          { name: '@lotzero/scope_shrink', count: 1 },
        ],
        mcpErrors: [],
        specSubagents: 9,
        subagentKinds: [
          { name: 'spec-task-execution completed', count: 5 },
          { name: 'spec-writing', count: 3 },
          { name: 'kirocrew-worker', count: 1 },
        ],
        kiroSpecs: [
          { name: 'alpha', done: 4, total: 5 },
          { name: 'gamma', done: 7, total: 7 },
        ],
        surfaces: [
          { name: 'Kiro CLI (local)', sessions: 2, runs: 3, credits: 1000.4 },
          { name: 'Kiro Web (cloud)', sessions: 1, runs: 1, credits: 14.04 },
        ],
        share: [
          { what: 'Commits', kiro: 12, all: 53 },
          { what: 'Code lines added (.ts .tsx)', kiro: 10502, all: 27308 },
        ],
      },
    });
    if (r.ok) expect(total(r.value.hookFires)).toBe(16);
  });

  it('reads "—" as no calls', () => {
    const r = parseSummary(SUMMARY.replace('- MCP tool calls: @lotzero/trace_lot 2 · @lotzero/scope_shrink 1', '- MCP tool calls: —'));
    expect(r.ok && r.value.mcpCalls).toEqual([]);
  });

  it('counts ledger body rows, not the header or separator', () => {
    expect(parseLedger(LEDGER)).toEqual({ ok: true, value: 2 });
    expect(parseLedger(LEDGER.split('\n').slice(0, 6).join('\n'))).toEqual({ ok: true, value: 0 });
  });

  it('returns an error instead of a wrong number when the format changes', () => {
    expect(parseSummary(SUMMARY.replace('## Totals', '## Sums')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('- Sessions: 3', '- Sessions: three')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('guard-golden-fixtures 12', 'guard-golden-fixtures')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('4 / 5', 'four')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('- Runs: 4', '- Runs: ')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('- Credits: 1014.44', '- Credits: about a thousand')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('- Hook blocks: PreTaskExec 1 · PreToolUse 0\n', '')).ok).toBe(false);
    // kinds must add up to the sub-agent total, so a dropped kind cannot shrink the headline number unnoticed
    expect(parseSummary(SUMMARY.replace(' · kirocrew-worker 1', '')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('| 12 | 53 |', '| 54 | 53 |')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace("## Kiro's share", '## Share')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('## Surfaces', '## Places')).ok).toBe(false);
    // per-surface runs must add up to the total, so a dropped surface row cannot go unnoticed
    expect(parseSummary(SUMMARY.replace('| Kiro Web (cloud) | 1 | 1 | 14.04 |\n', '')).ok).toBe(false);
    expect(parseSummary(SUMMARY.replace('- Permission-rule blocks: fs_write 2 · shell 1\n', '')).ok).toBe(false);
    expect(parseLedger('# Kiro ledger\n\nno table').ok).toBe(false);
  });

  it('parses the real files in this repository', () => {
    const root = findRepoRoot(path.join(process.cwd(), 'apps/web'));
    expect(root).toBeDefined();
    const r = loadKiroEvidence(root);
    expect(r.ok, r.ok ? '' : r.error).toBe(true);
    if (!r.ok || !root) return;
    const summary = readFileSync(path.join(root, SUMMARY_PATH), 'utf8');
    const ledger = readFileSync(path.join(root, LEDGER_PATH), 'utf8');
    // independent cross-checks against the raw text
    expect(r.value.sessions).toBe(Number(/^- Sessions: (\d+)$/m.exec(summary)?.[1]));
    // every transcript file holds at least one run (a resumed session appends its runs to the same file)
    const files = readdirSync(path.join(root, 'docs/kiro-evidence/sessions')).filter((f) => /\.jsonl(\.gz)?$/.test(f)).length;
    expect(Number(/^- Transcripts: (\d+)$/m.exec(summary)?.[1])).toBe(files);
    expect(r.value.runs).toBeGreaterThanOrEqual(files);
    expect(r.value.sessions).toBeLessThanOrEqual(r.value.runs);
    expect(r.value.credits).toBeGreaterThan(0);
    expect(r.value.share.length).toBeGreaterThan(0);
    expect(r.value.surfaces.map((x) => x.name)).toEqual(['Kiro CLI (local)', 'Kiro Web (cloud)']);
    expect(Number(/^- Runs: (\d+)$/m.exec(summary)?.[1])).toBe(r.value.runs);
    expect(r.value.ledgerRows).toBe(ledger.split('\n').filter((l) => /^\| \d{4}-\d\d-\d\dT/.test(l)).length);
    expect(r.value.kiroSpecs.length).toBe(summary.split('\n').filter((l) => /^\| [^|]+ \| \d+ \/ \d+ \| yes \|/.test(l)).length);
    expect(r.value.hookFires.length).toBeGreaterThan(0);
  });

  it('reports a missing repository instead of throwing', () => {
    expect(loadKiroEvidence('/').ok).toBe(false);
    expect(loadKiroEvidence('/nonexistent-dir/a/b').ok).toBe(false);
  });
});
