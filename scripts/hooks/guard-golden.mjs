#!/usr/bin/env node
// Blocks agent writes under fixtures/golden/. Exit 2 blocks the tool call.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../..');
export const GOLDEN = path.join(REPO, 'fixtures', 'golden');
export const MESSAGE =
  'Blocked: fixtures/golden/ is protected (golden reference outputs). Regenerate with pnpm seed -- --force by hand.';
const KEYS = ['path', 'file_path', 'filePath', 'file', 'target'];
const CONTAINERS = ['tool_input', 'input', 'args', 'toolInput'];

export function pathFrom(obj) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const k of KEYS) if (typeof obj[k] === 'string') return obj[k];
  for (const c of CONTAINERS) {
    const v = pathFrom(obj[c]);
    if (v) return v;
  }
  return undefined;
}

export function targetOf(argv, stdin, env) {
  if (argv[2]) return argv[2];
  try {
    const p = pathFrom(JSON.parse(stdin));
    if (p) return p;
  } catch {
    // not JSON: fall through to the env var
  }
  return env.KIRO_FILE || undefined;
}

export function isGolden(target, cwd = process.cwd()) {
  const abs = path.resolve(cwd, target);
  return abs === GOLDEN || abs.startsWith(GOLDEN + path.sep);
}

export function run(argv, stdin, env, cwd = process.cwd()) {
  const t = targetOf(argv, stdin, env);
  if (!t) return { code: 0 };
  return isGolden(t, cwd) ? { code: 2, message: MESSAGE } : { code: 0 };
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
  const stdin = process.argv[2] ? '' : readStdin();
  const r = run(process.argv, stdin, process.env);
  if (r.message) process.stderr.write(r.message + '\n');
  process.exitCode = r.code;
}
