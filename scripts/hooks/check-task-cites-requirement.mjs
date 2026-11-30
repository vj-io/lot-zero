#!/usr/bin/env node
// Blocks a spec task (exit 2) unless its text cites a requirement ID.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REQ = /\b(TE|EDI|FAX|FXT|FX|UI|RR|GC|SCAF|SEED|CHAT|RA|ACK|BFA|BFR|BFD|BFC|BFS|VR)-R?\d+(\.\d+)?\b/;
export const MESSAGE =
  'Task does not cite a requirement ID (e.g. TE-R5, EDI-R3.1, FX-12). Add one before running the task.';

export function taskText(argv, stdin, env) {
  if (argv.length > 2) return argv.slice(2).join(' ');
  if (stdin.trim()) return stdin;
  return env.KIRO_TASK ?? '';
}

export function check(text) {
  return REQ.test(text) ? { code: 0 } : { code: 2, message: MESSAGE };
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
  const stdin = process.argv.length > 2 ? '' : readStdin();
  const r = check(taskText(process.argv, stdin, process.env));
  if (r.message) process.stderr.write(r.message + '\n');
  process.exitCode = r.code;
}
