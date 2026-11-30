import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { REPO, GOLDEN, run, main } from './guard-golden.mjs';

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

const shell = (command, extra = {}, cwd = REPO) =>
  run(['n', 'x'], JSON.stringify({ hook_event_name: 'PreToolUse', cwd, tool_name: 'shell', tool_input: { command, ...extra } }), {}, REPO);
const write = (input) => run(['n', 'x'], JSON.stringify({ cwd: REPO, tool_name: 'write', tool_input: input }), {}, REPO);

describe('guard-golden write tools (FX-R1, FX-9)', () => {
  it('blocks path, targetFile (Delete File) and append inputs', () => {
    expect(write({ path: 'fixtures/golden/a.csv', text: 'x' }).code).toBe(2);
    expect(write({ path: 'fixtures/golden/a.csv', oldStr: 'a', newStr: 'b' }).code).toBe(2);
    expect(write({ targetFile: 'fixtures/golden/a.csv', explanation: 'x' }).code).toBe(2);
  });
  it('compares case-insensitively', () => {
    expect(write({ path: 'Fixtures/Golden/x.csv', text: 'x' }).code).toBe(2);
    expect(write({ targetFile: path.join(REPO, 'FIXTURES', 'GOLDEN', 'x.csv') }).code).toBe(2);
  });
  it('allows other paths', () => {
    expect(write({ path: 'fixtures/goldenX/a.csv', text: 'x' }).code).toBe(0);
    expect(write({ targetFile: 'scripts/hooks/guard-golden.mjs' }).code).toBe(0);
  });
});

describe('guard-golden shell tool (FX-R1, FX-9)', () => {
  it.each([
    'cat fixtures/golden/scenario-0412.json',
    'head -5 fixtures/golden/scenario-0412.csv',
    'diff fixtures/golden/scenario-0412.json /tmp/out.json',
    'git diff -- fixtures/golden',
    'git log --oneline fixtures/golden | wc -l',
    'cat ./fixtures/golden/a.json 2>/dev/null',
    'ls fixtures/golden 2>&1',
    `cat ${GOLDEN}/a.json | wc -l`,
    'grep "a|b" fixtures/golden/a.csv > /dev/null',
    'shasum fixtures/golden/a.csv && stat fixtures/golden/a.csv',
  ])('allows read-only: %s', (c) => expect(shell(c).code).toBe(0));

  it.each([
    'cat x > fixtures/golden/a.csv',
    'echo hi >> fixtures/golden/a.csv',
    'cat x | tee fixtures/golden/a.csv',
    'cp x fixtures/golden/a.csv',
    'mv fixtures/golden/a.csv /tmp/a.csv',
    'rm fixtures/golden/a.csv',
    'rm -rf Fixtures/GOLDEN',
    'touch fixtures/golden/new.csv',
    "sed -i '' s/a/b/ fixtures/golden/a.csv",
    "perl -pi -e 's/a/b/' fixtures/golden/a.csv",
    "python3 -c 'open(\"fixtures/golden/a\",\"w\")'",
    'node scripts/fix.mjs fixtures/golden/a.csv',
    'pnpm seed -- --force fixtures/golden',
    'git checkout -- fixtures/golden/a.csv',
    'git restore fixtures/golden/a.csv',
    'git apply fixtures/golden/a.patch',
    'git stash push fixtures/golden',
    'cd fixtures && cp x golden/a.csv',
    'cat fixtures/golden/a.csv && rm fixtures/golden/a.csv',
    'cat fixtures/golden/a.csv; touch x',
    'cat $(echo fixtures/golden/a.csv)',
    'cat `echo fixtures/golden/a.csv`',
    'git diff --output=fixtures/golden/a.diff',
    'git diff fixtures/golden | xargs rm',
    'cat fixtures/golden/a.csv > out.txt',
    'cat fixtures/golden/*.csv > out.txt',
    'cat fixtures/g*/a.csv | tee x',
  ])('blocks write: %s', (c) => {
    const r = shell(c);
    expect(r.code).toBe(2);
    expect(r.message).toContain('fixtures/golden/ is protected');
  });

  it('blocks a write command when the tool cwd is inside golden', () => {
    expect(shell('cp x a.csv', { cwd: 'fixtures/golden' }).code).toBe(2);
    expect(shell('sed -i s/a/b/ a.csv', { cwd: GOLDEN }).code).toBe(2);
    expect(shell('cat a.csv', { cwd: 'fixtures/golden' }).code).toBe(0);
    expect(shell('cp x a.csv', { cwd: 'fixtures' }).code).toBe(0);
  });

  it.each([
    'pnpm test',
    'pnpm exec tsc -p tsconfig.json',
    'pnpm vitest run scripts/hooks',
    'cat x > out.txt',
    'sed -i "" s/a/b/ src/a.ts',
    'git checkout main',
    'pnpm vitest run fixtures/golden.test.ts',
    'cat fixtures/golden.test.ts > /tmp/x',
    'node scripts/hooks/guard-golden.mjs fixtures/goldenX/a.csv',
    'sed -i "" s/a/b/ scripts/hooks/guard-golden.mjs',
    'cp scripts/hooks/guard-golden.test.mjs /tmp/',
    'cp x fixtures/goldenX/a.csv',
  ])('allows commands that do not touch golden: %s', (c) => expect(shell(c).code).toBe(0));

  it('CLI: a real shell PreToolUse event on stdin exits 2 with the message', () => {
    const event = {
      hook_event_name: 'PreToolUse',
      cwd: REPO,
      session_id: 's1',
      tool_name: 'shell',
      tool_input: { command: "cat > fixtures/golden/scenario-0412.csv <<'EOF'\nx\nEOF", description: 'rewrite', run_in_background: false },
    };
    const r = spawnSync(process.execPath, [SCRIPT], { cwd: REPO, input: JSON.stringify(event), encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('fixtures/golden/ is protected');
    const ok = { ...event, tool_input: { command: 'cat fixtures/golden/scenario-0412.csv | wc -l' } };
    expect(spawnSync(process.execPath, [SCRIPT], { cwd: REPO, input: JSON.stringify(ok), encoding: 'utf8' }).status).toBe(0);
  });
});

describe('guard-golden mutation pins (FX-R1, FX-9)', () => {
  it.each([
    'rm fixtures/golden/a.csv && ls',
    'cp x fixtures/golden/a.csv; cat y',
    "cat 'a' $(cp x fixtures/golden/b)",
    'grep "x" fixtures/golden/a.csv > fixtures/golden/b.csv',
    "grep 'x' fixtures/golden/a.csv > out.txt",
    "cp x fixtures/golden/a.csv '",
    'cat "fixtures/golden/a.csv',
  ])('blocks: %s', (c) => expect(shell(c).code).toBe(2));
  it('allows a single-quoted pattern in a read', () => {
    expect(shell("grep 'x' fixtures/golden/a.csv").code).toBe(0);
    expect(shell('grep "x" fixtures/golden/a.csv').code).toBe(0);
  });

  it('main fails closed when the decision throws (exit 2, message and error on stderr)', () => {
    const out = [];
    const code = main(['n', 'x'], '', {}, () => { throw new Error('boom'); }, (s) => out.push(s));
    expect(code).toBe(2);
    expect(out.join('')).toContain('fixtures/golden/ is protected');
    expect(out.join('')).toContain('boom');
  });
  it('CLI process exits 2 when the decision throws', () => {
    const code = `import { main } from ${JSON.stringify(path.join(REPO, 'scripts/hooks/guard-golden.mjs'))};` +
      `process.exitCode = main(['n','x'], '', {}, () => { throw new Error('boom'); });`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: REPO, encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('boom');
  });
  it('main passes a normal decision through', () => {
    expect(main(['n', 'x'], '', {}, () => ({ code: 0 }), () => {})).toBe(0);
    expect(main(['n', 'x'], '', {}, () => ({ code: 2, message: 'm' }), () => {})).toBe(2);
  });
});

describe('guard-golden seed CLI and mixed inputs (FX-R1, FX-9)', () => {
  it.each([
    'pnpm seed -- --force',
    'pnpm run seed',
    'pnpm seed',
    'node --import tsx packages/seed/src/cli.ts --force',
    'npx tsx ./packages/seed/src/cli.ts',
    'cat x && pnpm seed -- --force',
  ])('blocks running the seed CLI: %s', (c) => {
    const r = shell(c);
    expect(r.code).toBe(2);
    expect(r.message).toContain('the agent must not');
  });
  it.each([
    'cat packages/seed/src/cli.ts',
    'grep -n golden packages/seed/src/cli.ts',
    'pnpm vitest run packages/seed',
    'pnpm exec tsc -p tsconfig.json',
    'git diff packages/seed/src/cli.ts',
  ])('allows reading or testing the seed package: %s', (c) => expect(shell(c).code).toBe(0));

  it('checks the path even when tool_input also has a string command', () => {
    expect(write({ command: 'create', path: 'fixtures/golden/scenario-0412.csv', file_text: 'x' }).code).toBe(2);
    expect(write({ command: 'str_replace', path: 'fixtures/golden/scenario-0412.json', old_str: 'a', new_str: 'b' }).code).toBe(2);
    expect(write({ command: 'create', path: 'src/a.ts', file_text: 'x' }).code).toBe(0);
  });
  it('still blocks a golden-touching command that also carries an allowed path', () => {
    expect(write({ command: 'rm fixtures/golden/a.csv', path: 'src/a.ts' }).code).toBe(2);
  });
});
