import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { REPO, GOLDEN, run } from './guard-golden.mjs';

const SCRIPT = path.join(REPO, 'scripts/hooks/guard-golden.mjs');
const none = (argv = [], stdin = '', env = {}) => run(argv, stdin, env, REPO);

describe('guard-golden', () => {
  it('blocks a direct golden path (argv)', () => {
    expect(none(['node', 'x', 'fixtures/golden/scenario-0412.json']).code).toBe(2);
  });
  it('blocks through .. segments, ./ and trailing slash', () => {
    expect(none(['n', 'x', 'fixtures/golden/../golden/x.json']).code).toBe(2);
    expect(none(['n', 'x', './fixtures/golden/a.json']).code).toBe(2);
    expect(none(['n', 'x', 'fixtures/golden/']).code).toBe(2);
  });
  it('blocks an absolute path inside the repo', () => {
    expect(none(['n', 'x', path.join(GOLDEN, 'a.json')]).code).toBe(2);
  });
  it('allows a sibling directory that only shares the prefix', () => {
    expect(none(['n', 'x', 'fixtures/goldenX/a.json']).code).toBe(0);
  });
  it('allows a path outside the repo', () => {
    expect(none(['n', 'x', '/elsewhere/fixtures/golden/a.json']).code).toBe(0);
  });
  it('reads the path from stdin JSON, top level and nested', () => {
    expect(none([], JSON.stringify({ file_path: 'fixtures/golden/a.json' })).code).toBe(2);
    expect(none([], JSON.stringify({ tool_input: { filePath: 'fixtures/golden/a.json' } })).code).toBe(2);
    expect(none([], JSON.stringify({ input: { args: { path: 'fixtures/golden/a.json' } } })).code).toBe(2);
    expect(none([], JSON.stringify({ tool_input: { file_path: 'src/a.ts' } })).code).toBe(0);
  });
  it('treats empty or garbage stdin as nothing to guard', () => {
    expect(none([], '').code).toBe(0);
    expect(none([], 'not json {').code).toBe(0);
  });
  it('falls back to env KIRO_FILE', () => {
    expect(none([], '', { KIRO_FILE: 'fixtures/golden/a.json' }).code).toBe(2);
    expect(none([], '', { KIRO_FILE: 'src/a.ts' }).code).toBe(0);
  });
  it('CLI exits 2 with the protection message on stderr', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'fixtures/golden/a.json'], { cwd: REPO, encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('Blocked: fixtures/golden/ is protected');
  });
  it('CLI exits 0 for an allowed path', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'fixtures/goldenX/a.json'], { cwd: REPO, encoding: 'utf8' });
    expect(r.status).toBe(0);
  });
});
