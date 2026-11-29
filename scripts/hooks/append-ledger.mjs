#!/usr/bin/env node
// Appends one row to docs/KIRO_LEDGER.md. Inputs: --spec --task --tests [--notes], or the same keys as JSON on stdin.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_LEDGER = path.resolve(HERE, '../../docs/KIRO_LEDGER.md');
export const HEADER = '| Date | Spec | Task | Requirement IDs | Tests added | Notes |\n|---|---|---|---|---|---|\n';
const REQ = /\b(TE|EDI|FAX|FX|UI|RR|GC|SCAF|SEED)-R?\d+(\.\d+)?\b/g;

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
  const input = { ...(args.task === undefined ? parseStdin(readStdin()) : {}), ...args };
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
