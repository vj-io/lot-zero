import { readFileSync } from 'node:fs';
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
- Hook fires: guard-golden-fixtures 12 · spec-drift-check 4
- MCP tool calls: @lotzero/trace_lot 2 · @lotzero/scope_shrink 1
- Spec-task sub-agents: 9

## Specs

| Spec | Tasks done | Run by Kiro's spec workflow |
|---|---|---|
| alpha | 4 / 5 | yes |
| beta | 2 / 2 | no |
| gamma | 7 / 7 | yes |
`;

const LEDGER = `# Kiro ledger

Text.

| Date | Spec | Task | Requirement IDs | Tests added | Notes |
|---|---|---|---|---|---|
| 2026-11-30 | alpha | 1. a \\| b | X-1 | 0 | n |
| 2026-11-30 | alpha | 2. c | X-2 | 0 | n |
`;

describe('Kiro evidence parser (/kiro page)', () => {
  it('reads sessions, hook fires, MCP calls, sub-agents and only the Kiro-run specs', () => {
    const r = parseSummary(SUMMARY);
    expect(r).toEqual({
      ok: true,
      value: {
        sessions: 3,
        hookFires: [
          { name: 'guard-golden-fixtures', count: 12 },
          { name: 'spec-drift-check', count: 4 },
        ],
        mcpCalls: [
          { name: '@lotzero/trace_lot', count: 2 },
          { name: '@lotzero/scope_shrink', count: 1 },
        ],
        specSubagents: 9,
        kiroSpecs: [
          { name: 'alpha', done: 4, total: 5 },
          { name: 'gamma', done: 7, total: 7 },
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
    expect(r.value.ledgerRows).toBe(ledger.split('\n').filter((l) => /^\| \d{4}-\d\d-\d\dT/.test(l)).length);
    expect(r.value.kiroSpecs.length).toBe(summary.split('\n').filter((l) => /\|\s*yes\s*\|$/.test(l)).length);
    expect(r.value.hookFires.length).toBeGreaterThan(0);
  });

  it('reports a missing repository instead of throwing', () => {
    expect(loadKiroEvidence('/').ok).toBe(false);
    expect(loadKiroEvidence('/nonexistent-dir/a/b').ok).toBe(false);
  });
});
