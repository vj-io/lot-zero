#!/usr/bin/env node
// Appends one row to docs/KIRO_LEDGER.md. Inputs: --spec --task --tests [--notes], or the same keys as JSON on stdin.
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_LEDGER = path.resolve(HERE, '../../docs/KIRO_LEDGER.md');
export const HEADER = '| Date | Spec | Task | Requirement IDs | Tests added (not measured) | Notes |\n|---|---|---|---|---|---|\n';
// Requirement IDs of every spec in .kiro/specs (TE-, FX-, BFA-, FXT-, CHAT-, ...), optional R and sub-clause.
const REQ = /\b[A-Z]{2,5}-R?\d+(\.\d+)?\b/g;
export const DEFAULT_SPECS = path.resolve(HERE, '../../.kiro/specs');

/**
 * Kiro's PostTaskExec stdin payload is not documented; pull the task and spec from whatever keys it uses.
 * Depth-first over the object: the first string under a task-ish key, the first under a spec-ish key.
 */
export function fromKiroPayload(obj) {
  const found = {};
  const visit = (v, key, parent, depth) => {
    if (depth > 6 || v == null) return;
    if (typeof v === 'string') {
      const k = key.toLowerCase().replace(/[^a-z_]/g, '');
      const p = parent.toLowerCase();
      if (!found.task && /(^|_)(task(title|name|description|text)?|title|description)$/.test(k) && !/spec/.test(p)) found.task = v;
      if (!found.spec && (/spec(name|_name|path|dir)?$|feature(name)?$/.test(k) || (/spec/.test(p) && /^(name|path|dir|id)$/.test(k))))
        found.spec = v.split('/').filter(Boolean).at(-1) ?? v;
      return;
    }
    if (typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(x, k, key, depth + 1);
  };
  visit(obj, '', '', 0);
  return found;
}

export function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1] ?? '';
  }
  return out;
}

export function parseStdin(text) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export function row({ spec = '', task = '', tests = '0', notes = '' }, now = new Date()) {
  const ids = [...new Set(task.match(REQ) ?? [])].join(', ');
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  return `| ${[now.toISOString(), spec, task, ids, tests, notes].map(cell).join(' | ')} |\n`;
}

export function append(ledgerPath, line) {
  if (!existsSync(ledgerPath)) writeFileSync(ledgerPath, HEADER);
  appendFileSync(ledgerPath, line);
}

function readStdin() {
  if (process.stdin.isTTY) return '';
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

/**
 * Kiro's PostTaskExec hook passes no task on stdin (observed with kiro-cli 3.7.1), so the reliable source is the spec
 * itself: every `- [x]` task in .kiro/specs/<spec>/tasks.md that the ledger does not list yet gets one row.
 */
export function newlyDoneTasks(specsDir, ledgerText) {
  const rows = [];
  if (!existsSync(specsDir)) return rows;
  for (const spec of readdirSync(specsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const file = path.join(specsDir, spec, 'tasks.md');
    if (!existsSync(file) || !existsSync(path.join(specsDir, spec, '.config.kiro'))) continue; // Kiro-run specs only
    for (const m of readFileSync(file, 'utf8').matchAll(/^\s*- \[x\]\s+(.+)$/gim)) {
      const task = m[1].trim().replace(/\s+/g, ' ').slice(0, 160);
      const cell = task.replace(/\|/g, '\\|');
      if (!ledgerText.includes(`| ${spec} | ${cell} |`)) rows.push({ spec, task, tests: '0', notes: 'PostTaskExec (from tasks.md)' });
    }
  }
  return rows;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = parseArgs(process.argv);
  const ledger = process.env.LEDGER_PATH || DEFAULT_LEDGER;
  if (args.task !== undefined) {
    if (!/^\d+$/.test(String(args.tests ?? 0))) {
      process.stderr.write(`--tests must be a non-negative integer, got "${args.tests}"\n`);
      process.exitCode = 1;
    } else append(ledger, row({ spec: args.spec ?? '', task: args.task, tests: args.tests ?? '0', notes: args.notes ?? '' }));
  } else {
    const payload = parseStdin(readStdin());
    const found = { ...payload, ...fromKiroPayload(payload) };
    if (typeof found.task === 'string' && found.task) append(ledger, row({ spec: found.spec ?? '', task: found.task, tests: String(found.tests ?? '0') }));
    else {
      const text = existsSync(ledger) ? readFileSync(ledger, 'utf8') : '';
      for (const r of newlyDoneTasks(process.env.SPECS_DIR || DEFAULT_SPECS, text)) append(ledger, row(r));
    }
  }
}
