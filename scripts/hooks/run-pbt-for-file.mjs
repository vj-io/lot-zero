#!/usr/bin/env node
// Runs the *.pbt.test.ts property suite of the package a saved source file belongs to.
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../..');
const SRC = /^packages\/(x12|trace|export)\/src\//;

export function findPbtFiles(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return findPbtFiles(p);
    return name.endsWith('.pbt.test.ts') ? [p] : [];
  });
}

export function buildCommand(file, { root = REPO, listFiles = findPbtFiles } = {}) {
  const rel = path.relative(root, path.resolve(file)).split(path.sep).join('/');
  const m = SRC.exec(rel);
  if (!m) return null;
  const tests = listFiles(path.join(root, 'packages', m[1], 'src'))
    .map((f) => path.relative(root, f).split(path.sep).join('/'))
    .sort();
  return tests.length ? { cmd: 'pnpm', args: ['vitest', 'run', ...tests], cwd: root } : null;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  const job = file ? buildCommand(file) : null;
  if (!job) {
    console.log(`no property suite for ${file ?? ''}`);
  } else {
    const r = spawnSync(job.cmd, job.args, { cwd: job.cwd, stdio: 'inherit' });
    process.exitCode = r.status ?? 1;
  }
}
