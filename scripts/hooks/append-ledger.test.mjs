import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADER, append, row, parseArgs } from './append-ledger.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'append-ledger.mjs');
const tmpLedger = () => path.join(mkdtempSync(path.join(tmpdir(), 'ledger-')), 'KIRO_LEDGER.md');
const emptySpecs = () => mkdtempSync(path.join(tmpdir(), 'specs-'));
const run = (args, ledger, stdin = '', specs = emptySpecs()) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', input: stdin, env: { ...process.env, LEDGER_PATH: ledger, SPECS_DIR: specs } });

describe('append-ledger row', () => {
  it('builds an ISO UTC row with unique requirement IDs', () => {
    const r = row(
      { spec: 'trace-engine', task: 'TE-R5 and TE-R5 with EDI-R3.1', tests: '4', notes: 'ok' },
      new Date('2026-11-30T10:00:00Z'),
    );
    expect(r).toBe('| 2026-11-30T10:00:00.000Z | trace-engine | TE-R5 and TE-R5 with EDI-R3.1 | TE-R5, EDI-R3.1 | 4 | ok |\n');
  });
  it('escapes pipes so a cell cannot add a column', () => {
    expect(row({ task: 'a | b', tests: '1' }, new Date(0))).toContain('a \\| b');
  });
});

describe('append-ledger append', () => {
  it('creates the file with the header when absent, then appends without repeating it', () => {
    const f = tmpLedger();
    expect(existsSync(f)).toBe(false);
    append(f, row({ task: 'TE-R1', tests: '2' }, new Date(0)));
    append(f, row({ task: 'FX-2', tests: '0' }, new Date(0)));
    const text = readFileSync(f, 'utf8');
    expect(text.startsWith(HEADER)).toBe(true);
    expect(text.split('| Date |').length - 1).toBe(1);
    expect(text.trim().split('\n')).toHaveLength(4);
  });
});

describe('append-ledger CLI', () => {
  it('takes flags and writes to LEDGER_PATH, not the real ledger', () => {
    const f = tmpLedger();
    const r = run(['--spec', 'trace', '--task', 'TE-R3 cover', '--tests', '5'], f);
    expect(r.status).toBe(0);
    expect(readFileSync(f, 'utf8')).toContain('| trace | TE-R3 cover | TE-R3 | 5 |');
  });
  it('takes the same keys as JSON on stdin', () => {
    const f = tmpLedger();
    const r = run([], f, JSON.stringify({ spec: 'x12', task: 'EDI-R1', tests: 3 }));
    expect(r.status).toBe(0);
    expect(readFileSync(f, 'utf8')).toContain('| x12 | EDI-R1 | EDI-R1 | 3 |');
  });
  it('rejects a non-integer test count and writes nothing', () => {
    const f = tmpLedger();
    const r = run(['--task', 'TE-R1', '--tests', 'three'], f);
    expect(r.status).toBe(1);
    expect(existsSync(f)).toBe(false);
  });
  it('with no task anywhere and no newly done spec tasks, writes nothing', () => {
    const f = tmpLedger();
    expect(run(['--spec', 'x'], f).status).toBe(0);
    expect(existsSync(f)).toBe(false);
  });
  it('PostTaskExec with an empty payload: records newly checked tasks of Kiro-run specs, once', () => {
    const specs = emptySpecs();
    mkdirSync(path.join(specs, 'chat-intake'));
    writeFileSync(path.join(specs, 'chat-intake', '.config.kiro'), '{}');
    writeFileSync(path.join(specs, 'chat-intake', 'tasks.md'), '- [x] 1. Adapter (CHAT-R1)\n- [ ] 2. Route (CHAT-R2)\n');
    mkdirSync(path.join(specs, 'handwritten'));
    writeFileSync(path.join(specs, 'handwritten', 'tasks.md'), '- [x] not a Kiro-run spec (TE-R1)\n');
    const f = tmpLedger();
    expect(run([], f, '', specs).status).toBe(0);
    expect(run([], f, '', specs).status).toBe(0); // second fire adds nothing new
    const text = readFileSync(f, 'utf8');
    expect(text.match(/\| chat-intake \| 1\. Adapter \(CHAT-R1\) \| CHAT-R1 \|/g)).toHaveLength(1);
    expect(text).not.toContain('Route (CHAT-R2)');
    expect(text).not.toContain('handwritten');
  });
});

describe('append-ledger parseArgs', () => {
  it('reads --flag value pairs', () => {
    expect(parseArgs(['n', 's', '--spec', 'a', '--task', 'b c'])).toEqual({ spec: 'a', task: 'b c' });
  });
});

describe('fromKiroPayload (Kiro PostTaskExec payload)', async () => {
  const { fromKiroPayload } = await import('./append-ledger.mjs');
  it('finds a task title and spec name under nested, unknown keys', () => {
    const p = { hook_event_name: 'PostTaskExec', cwd: '/x', task: { title: '3. Fix transform inputs (BFA-R1, FX-R1.1)', status: 'completed' }, spec: { path: '.kiro/specs/bugfix-auditor-2026-11-30' } };
    expect(fromKiroPayload(p)).toEqual({ task: '3. Fix transform inputs (BFA-R1, FX-R1.1)', spec: 'bugfix-auditor-2026-11-30' });
  });
  it('accepts flat keys too', () => {
    expect(fromKiroPayload({ taskTitle: 'T1 (CHAT-R2)', specName: 'chat-intake' })).toEqual({ task: 'T1 (CHAT-R2)', spec: 'chat-intake' });
  });
});
