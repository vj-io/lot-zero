#!/usr/bin/env node
// Blocks agent writes under fixtures/golden/ (FX-R1, FX-9). Exit 2 blocks the tool call.
// Covers the write tools (path check) and the shell tool (read-only allow-list).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../..');
export const GOLDEN = path.join(REPO, 'fixtures', 'golden');
export const MESSAGE =
  'Blocked: fixtures/golden/ is protected (golden reference outputs, FX-R1 / FX-9). ' +
  'Shell commands that touch it must be read-only: cat, head, tail, diff, cmp, grep, rg, wc, ls, stat, file, ' +
  'shasum, sha256sum, md5, git diff/show/log/status/ls-files; no output redirection (only 2>&1, >/dev/null, 2>/dev/null), ' +
  'tee, xargs, command substitution or write flags. Running the seed CLI (pnpm seed, packages/seed/src/cli) is blocked too, ' +
  'because it writes the golden file. A human regenerates golden with pnpm seed -- --force; the agent must not.';
const KEYS = ['path', 'file_path', 'filePath', 'file', 'target', 'targetFile', 'target_file'];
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

export function isGolden(target, cwd = process.cwd()) {
  // The file system is case-insensitive on macOS: compare lower-cased.
  const abs = path.resolve(cwd, target).toLowerCase();
  const g = GOLDEN.toLowerCase();
  return abs === g || abs.startsWith(g + path.sep);
}

// ---- shell rule -----------------------------------------------------------

const READ_ONLY = new Set([
  'cat', 'head', 'tail', 'diff', 'cmp', 'grep', 'rg', 'wc', 'ls', 'stat', 'file', 'shasum', 'sha256sum', 'md5',
]);
const GIT_READ_ONLY = new Set(['diff', 'show', 'log', 'status', 'ls-files']);
const ALLOWED_REDIRECTS = /2>&1|2>\s*\/dev\/null|>\s*\/dev\/null/g;

/** True when the command text names a path segment called "golden" (not golden.test.ts, guard-golden.mjs). */
export function mentionsGolden(command) {
  const c = command.toLowerCase();
  if (/(^|[\s/'"=:(<>;|&\\])golden(?=[/\s'"\\;|&)]|$)/.test(c)) return true;
  // A glob in the fixtures/ folder could expand to golden.
  return /fixtures\/[^\s/]*[*?[{]/.test(c);
}

/** Splits into simple commands on | && || ; & and newlines outside quotes. Returns null if unbalanced. */
function splitSimple(cmd) {
  const parts = [];
  let cur = '';
  let q = '';
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (q === "'") {
      cur += ch;
      if (ch === "'") q = '';
    } else if (q === '"') {
      cur += ch;
      if (ch === '\\') cur += cmd[++i] ?? '';
      else if (ch === '"') q = '';
    } else if (ch === '\\') {
      cur += ch + (cmd[++i] ?? '');
    } else if (ch === "'" || ch === '"') {
      q = ch;
      cur += ch;
    } else if (ch === '|' || ch === '&' || ch === ';' || ch === '\n') {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (q) return null;
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Text outside single quotes, quotes content included for double quotes (substitutions work there). */
function unquotedText(cmd) {
  let out = '';
  let q = '';
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (q === "'") {
      if (ch === "'") q = '';
    } else if (ch === "'" && q === '') q = "'";
    else if (ch === '\\') i++;
    else out += ch;
  }
  return out;
}

/** Text outside any quotes, to look for redirections. */
function bareText(cmd) {
  let out = '';
  let q = '';
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (q) {
      if (ch === '\\' && q === '"') i++;
      else if (ch === q) q = '';
    } else if (ch === "'" || ch === '"') q = ch;
    else if (ch === '\\') i++;
    else out += ch;
  }
  return out;
}

export function isReadOnlyShell(command) {
  const subst = unquotedText(command);
  if (/\$\(|`|<\(|>\(/.test(subst)) return false;
  if (bareText(command).replace(ALLOWED_REDIRECTS, '').includes('>')) return false;
  const stripped = command.replace(ALLOWED_REDIRECTS, ' ');
  const parts = splitSimple(stripped);
  if (!parts || parts.length === 0) return false;
  return parts.every((p) => {
    const words = p.split(/\s+/);
    const first = words[0] ?? '';
    if (words.some((w) => /^--output(=|$)/.test(w) || w === '--pre' || w.startsWith('--pre='))) return false;
    if (first === 'git') return GIT_READ_ONLY.has(words[1] ?? '');
    if (first === 'file' && words.some((w) => /^-[a-zA-Z]*C/.test(w))) return false;
    return READ_ONLY.has(first);
  });
}

const SEED_CLI = /packages\/seed\/src\/cli/i;

/** True when a simple command runs the seed CLI, which writes fixtures/golden/scenario-0412.json. */
export function runsSeed(command) {
  const parts = splitSimple(command) ?? [command];
  return parts.some((p) => {
    const words = p.split(/\s+/);
    const first = words[0] ?? '';
    if (['pnpm', 'npm', 'yarn'].includes(first)) {
      const rest = words.slice(1).filter((w) => !w.startsWith('-'));
      return rest[0] === 'seed' || (rest[0] === 'run' && rest[1] === 'seed');
    }
    if (READ_ONLY.has(first) || first === 'git') return false;
    return words.slice(1).some((w) => SEED_CLI.test(w));
  });
}

export function shellDecision(command, cwd) {
  const inGolden = isGolden('.', cwd);
  if (!inGolden && !mentionsGolden(command) && !runsSeed(command)) return { code: 0 };
  return isReadOnlyShell(command) ? { code: 0 } : { code: 2, message: MESSAGE };
}

// ---- entry ----------------------------------------------------------------

export function run(argv, stdin, env, cwd = process.cwd()) {
  if (argv[2]) return isGolden(argv[2], cwd) ? { code: 2, message: MESSAGE } : { code: 0 };
  let event;
  try {
    event = JSON.parse(stdin);
  } catch {
    event = undefined;
  }
  if (event && typeof event === 'object') {
    const base = typeof event.cwd === 'string' && event.cwd ? path.resolve(cwd, event.cwd) : cwd;
    const input = event.tool_input ?? event.toolInput ?? event.input;
    // Both checks run: the older fs_write shape has a string "command" next to "path".
    if (input && typeof input === 'object' && typeof input.command === 'string') {
      const toolCwd = typeof input.cwd === 'string' && input.cwd ? path.resolve(base, input.cwd) : base;
      const s = shellDecision(input.command, toolCwd);
      if (s.code === 2) return s;
    }
    const p = pathFrom(event);
    if (p) return isGolden(p, base) ? { code: 2, message: MESSAGE } : { code: 0 };
  }
  const t = env.KIRO_FILE;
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

/** CLI entry. Fails closed: any unexpected exception blocks (exit 2), because Kiro treats other non-zero exits as warnings. */
export function main(argv, stdin, env, decide = run, write = (s) => process.stderr.write(s)) {
  try {
    const r = decide(argv, stdin, env);
    if (r.message) write(r.message + '\n');
    return r.code;
  } catch (e) {
    write(`${MESSAGE}\nguard-golden failed closed: ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`);
    return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let code = 2;
  try {
    code = main(process.argv, process.argv[2] ? '' : readStdin(), process.env);
  } catch (e) {
    process.stderr.write(`${MESSAGE}\nguard-golden failed closed: ${String(e)}\n`);
  }
  process.exitCode = code;
}
