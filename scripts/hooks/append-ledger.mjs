#!/usr/bin/env node
// Appends one row to docs/KIRO_LEDGER.md. Inputs: --spec --task --tests [--notes], or the same keys as JSON on stdin.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_LEDGER = path.resolve(HERE, '../../docs/KIRO_LEDGER.md');
export const HEADER = '| Date | Spec | Task | Requirement IDs | Tests added | Notes |\n|---|---|---|---|---|---|\n';
// Requirement IDs of every spec in .kiro/specs (TE-, FX-, BFA-, FXT-, CHAT-, ...), optional R and sub-clause.
const REQ = /\b[A-Z]{2,5}-R?\d+(\.\d+)?\b/g;
export const PAYLOAD_SAMPLES = path.resolve(HERE, '../../docs/kiro-evidence/hook-payloads.jsonl');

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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = parseArgs(process.argv);
  const raw = args.task === undefined ? readStdin() : '';
  const payload = parseStdin(raw);
  if (raw.trim()) {
    // Keep a bounded sample of the real payloads so the format is evidence, not a guess.
    try {
      const n = existsSync(PAYLOAD_SAMPLES) ? readFileSync(PAYLOAD_SAMPLES, 'utf8').split('\n').length : 0;
      if (n < 25) appendFileSync(PAYLOAD_SAMPLES, JSON.stringify({ at: new Date().toISOString(), payload: raw.slice(0, 2000) }) + '\n');
    } catch {}
  }
  const input = { ...payload, ...fromKiroPayload(payload), ...args };
  if (input.task !== undefined && typeof input.task !== 'string') input.task = JSON.stringify(input.task).slice(0, 200);
  if (!input.spec) input.spec = '';
  if (!input.tests) input.tests = '0';
  if (!input.task) {
    process.stderr.write('usage: append-ledger.mjs --spec S --task T --tests N [--notes N]\n');
    process.exitCode = 1;
  } else if (!/^\d+$/.test(String(input.tests ?? 0))) {
    process.stderr.write(`--tests must be a non-negative integer, got "${input.tests}"\n`);
    process.exitCode = 1;
  } else {
    append(process.env.LEDGER_PATH || DEFAULT_LEDGER, row(input));
  }
}
