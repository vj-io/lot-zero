import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildCommand, findPbtFiles, REPO } from './run-pbt-for-file.mjs';

const SCRIPT = path.join(REPO, 'scripts/hooks/run-pbt-for-file.mjs');
const fake = (...files) => () => files.map((f) => path.join(REPO, f));

describe('run-pbt-for-file buildCommand', () => {
  it.each(['x12', 'trace', 'export'])('maps packages/%s/src to its pbt files only', (pkg) => {
    const job = buildCommand(path.join(REPO, `packages/${pkg}/src/parse.ts`), {
      listFiles: fake(`packages/${pkg}/src/a.pbt.test.ts`, `packages/${pkg}/src/sub/b.pbt.test.ts`),
    });
    expect(job).toEqual({
      cmd: 'pnpm',
      args: ['vitest', 'run', `packages/${pkg}/src/a.pbt.test.ts`, `packages/${pkg}/src/sub/b.pbt.test.ts`],
      cwd: REPO,
    });
  });
  it('returns null for packages outside x12/trace/export', () => {
    expect(buildCommand(path.join(REPO, 'packages/seed/src/x.ts'), { listFiles: fake('packages/seed/src/a.pbt.test.ts') })).toBeNull();
  });
  it('returns null for a path outside the repo', () => {
    expect(buildCommand('/elsewhere/packages/x12/src/a.ts', { listFiles: fake('packages/x12/src/a.pbt.test.ts') })).toBeNull();
  });
  it('returns null when the package has no property suite', () => {
    expect(buildCommand(path.join(REPO, 'packages/x12/src/a.ts'), { listFiles: () => [] })).toBeNull();
  });
});

describe('run-pbt-for-file findPbtFiles', () => {
  it('finds only *.pbt.test.ts, recursively', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pbt-'));
    mkdirSync(path.join(dir, 'sub'));
    for (const f of ['a.pbt.test.ts', 'a.test.ts', 'sub/b.pbt.test.ts', 'sub/c.ts']) writeFileSync(path.join(dir, f), '');
    expect(findPbtFiles(dir).map((f) => path.relative(dir, f)).sort()).toEqual(['a.pbt.test.ts', path.join('sub', 'b.pbt.test.ts')]);
    expect(findPbtFiles(path.join(dir, 'missing'))).toEqual([]);
  });
});

describe('run-pbt-for-file CLI', () => {
  it('prints "no property suite" and exits 0 for a file outside x12/trace/export', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'packages/seed/src/index.ts'], { cwd: REPO, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('no property suite for packages/seed/src/index.ts');
  });
});
