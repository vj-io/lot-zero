import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { err, ok, type Result } from '@lotzero/core';

// The /kiro page's "How Kiro built LOT ZERO" numbers. They are read from the files the evidence script and the
// writeup-ledger hook write (docs/kiro-evidence/SUMMARY.md, docs/KIRO_LEDGER.md), never typed into the page.
// Server-side only (node:fs); the parsers themselves are pure so the unit and e2e tests can call them.

export interface Count {
  name: string;
  count: number;
}

export interface KiroSpec {
  name: string;
  done: number;
  total: number;
}

export interface KiroEvidence {
  sessions: number;
  hookFires: Count[];
  mcpCalls: Count[];
  specSubagents: number;
  kiroSpecs: KiroSpec[];
  ledgerRows: number;
}

export const SUMMARY_PATH = 'docs/kiro-evidence/SUMMARY.md';
export const LEDGER_PATH = 'docs/KIRO_LEDGER.md';

export const total = (cs: Count[]): number => cs.reduce((n, c) => n + c.count, 0);

/** "a 3 · b 1" → [{a,3},{b,1}]; "—" → []. Returns undefined when an item has no trailing count. */
function parseCounts(s: string): Count[] | undefined {
  const t = s.trim();
  if (t === '—' || t === '') return [];
  const out: Count[] = [];
  for (const part of t.split('·')) {
    const m = /^(.+?)\s+(\d+)$/.exec(part.trim());
    if (!m?.[1] || !m[2]) return undefined;
    out.push({ name: m[1], count: Number(m[2]) });
  }
  return out;
}

/** The "## <title>" section of a Markdown file, up to the next "## " heading. */
function section(md: string, title: string): string | undefined {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${title}`);
  if (start < 0) return undefined;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith('## '));
  return (end < 0 ? rest : rest.slice(0, end)).join('\n');
}

/** Body rows of the first Markdown table in `text` (header and separator skipped), split into trimmed cells. */
function tableRows(text: string): string[][] {
  const rows: string[][] = [];
  let seenSeparator = false;
  for (const line of text.split('\n')) {
    const l = line.trim();
    if (!l.startsWith('|')) {
      if (seenSeparator) break;
      continue;
    }
    if (/^\|[\s:|-]+\|$/.test(l)) {
      seenSeparator = true;
      continue;
    }
    if (!seenSeparator) continue;
    rows.push(l.slice(1, l.endsWith('|') ? -1 : undefined).split('|').map((c) => c.trim()));
  }
  return rows;
}

export type EvidenceSummary = Omit<KiroEvidence, 'ledgerRows'>;

/** Parse docs/kiro-evidence/SUMMARY.md (written by scripts/kiro-evidence.mjs). */
export function parseSummary(md: string): Result<EvidenceSummary, string> {
  const totals = section(md, 'Totals');
  if (totals === undefined) return err('SUMMARY.md has no "## Totals" section');
  const field = (label: string) => new RegExp(`^- ${label}:\\s*(.*)$`, 'm').exec(totals)?.[1];

  const sessions = Number(field('Sessions'));
  if (!Number.isInteger(sessions)) return err('Totals: "Sessions" is not a whole number');
  const specSubagents = Number(field('Spec-task sub-agents'));
  if (!Number.isInteger(specSubagents)) return err('Totals: "Spec-task sub-agents" is not a whole number');
  const hooksText = field('Hook fires');
  const hookFires = hooksText === undefined ? undefined : parseCounts(hooksText);
  if (!hookFires) return err('Totals: "Hook fires" is missing or malformed');
  const mcpText = field('MCP tool calls');
  const mcpCalls = mcpText === undefined ? undefined : parseCounts(mcpText);
  if (!mcpCalls) return err('Totals: "MCP tool calls" is missing or malformed');

  const specs = section(md, 'Specs');
  if (specs === undefined) return err('SUMMARY.md has no "## Specs" section');
  const kiroSpecs: KiroSpec[] = [];
  for (const [name, tasks, byKiro] of tableRows(specs)) {
    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(tasks ?? '');
    if (!name || !m?.[1] || !m[2]) return err(`Specs: row "${name ?? ''}" has no "done / total" task count`);
    if (byKiro === 'yes') kiroSpecs.push({ name, done: Number(m[1]), total: Number(m[2]) });
  }
  return ok({ sessions, hookFires, mcpCalls, specSubagents, kiroSpecs });
}

/** Rows of the ledger table in docs/KIRO_LEDGER.md (one per Kiro spec task). */
export function parseLedger(md: string): Result<number, string> {
  if (!/^\|\s*Date\s*\|/m.test(md)) return err('KIRO_LEDGER.md has no ledger table');
  return ok(tableRows(md).length);
}

/** The repository root: the nearest directory at or above `from` holding SUMMARY.md. */
export function findRepoRoot(from: string = process.cwd()): string | undefined {
  let dir = path.resolve(from);
  for (let i = 0; i < 6; i++) {
    if (existsSync(path.join(dir, SUMMARY_PATH))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return undefined;
}

/** Find the repository from `from`, then read and parse both files. Used by the /kiro page at build time and by the e2e test. */
export function loadKiroEvidence(from: string = process.cwd()): Result<KiroEvidence, string> {
  const root = findRepoRoot(from);
  if (!root) return err(`${SUMMARY_PATH} not found at or above ${from}`);
  let summaryMd: string;
  let ledgerMd: string;
  try {
    summaryMd = readFileSync(path.join(root, SUMMARY_PATH), 'utf8');
    ledgerMd = readFileSync(path.join(root, LEDGER_PATH), 'utf8');
  } catch (e) {
    return err(`could not read the evidence files: ${e instanceof Error ? e.message : String(e)}`);
  }
  const summary = parseSummary(summaryMd);
  if (!summary.ok) return summary;
  const ledger = parseLedger(ledgerMd);
  if (!ledger.ok) return ledger;
  return ok({ ...summary.value, ledgerRows: ledger.value });
}
