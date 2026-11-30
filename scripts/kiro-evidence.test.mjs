import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { addedOccurrences, codeLinesAdded, isKiroTrailer, ledgerKinds, shallLines, specCreators, splitLog, subagentKind, summariseSession, TEST_FILE } from './kiro-evidence.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ev = (update, sessionId = 'sess_aaaa1111-0000') => JSON.stringify({ type: 'sessionUpdate', data: { sessionId, update } });

// Line shapes copied from the real stream-json transcripts in docs/kiro-evidence/sessions.
const TRANSCRIPT = [
  JSON.stringify({ type: 'runStarted', data: { payloadSchema: 'acp', engine: 'v3' } }),
  JSON.stringify({ type: 'sandboxStatus', data: { sessionId: 'sess_aaaa1111-0000', status: 'disabled' } }),
  // the same hook operation reported twice counts once
  ev({ sessionUpdate: 'session_info_update', _meta: { kiro: { hook: { operationId: 'op1', name: 'spec-drift-check', status: 'completed' }, kind: 'hook_update' } } }),
  ev({ sessionUpdate: 'session_info_update', _meta: { kiro: { hook: { operationId: 'op1', name: 'spec-drift-check', status: 'completed' }, kind: 'hook_update' } } }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 's1', title: 'Sub-agent: bugfix-workflow', rawInput: { name: 'bugfix-workflow' } }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 's1', status: 'completed', title: 'Sub-agent: bugfix-workflow' }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 's2', title: 'Sub-agent: spec-task-execution', rawInput: { name: 'spec-task-execution' } }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 's2', status: 'failed', rawOutput: 'The spec-task-execution child is not ready.' }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 's3', title: 'Sub-agent: spec-task-execution', rawInput: { name: 'spec-task-execution' } }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 's3', status: 'completed' }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 's4', title: 'Sub-agent: kirocrew-worker', rawInput: { name: 'kirocrew-worker' } }),
  // an MCP call that "completes" with an error response
  ev({ sessionUpdate: 'tool_call', toolCallId: 'm1', title: '@kirocrew-work/work_brief' }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 'm1', status: 'completed', title: '@kirocrew-work/work_brief', rawOutput: { response: 'Error: identity not verified' } }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 'm2', title: '@lotzero/trace_lot' }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 'm2', status: 'completed', rawOutput: { response: '{"rootTlc":"TLC-1"}' } }),
  // a PreTaskExec block: the message appears in both content and rawOutput of one call, so it is one block
  ev({
    sessionUpdate: 'tool_call_update',
    toolCallId: 't1',
    status: 'failed',
    title: 'Update Task',
    content: [{ type: 'content', content: { type: 'text', text: 'PreTaskExec hook blocked task "1. Write tests". Hook-reported reason: no ID' } }],
    rawOutput: { items: [{ Text: 'PreTaskExec hook blocked task "1. Write tests".' }] },
  }),
  JSON.stringify({ type: 'metadata', data: { sessionId: 'sess_aaaa1111-0000', meteringUsage: [{ value: 1.25, unit: 'credit', unitPlural: 'credits' }] } }),
  JSON.stringify({ type: 'metadata', data: { sessionId: 'sess_aaaa1111-0000', meteringUsage: [{ value: 2.5, unit: 'credit' }, { value: 9, unit: 'token' }] } }),
  'not json',
  JSON.stringify({ type: 'runFinished', data: { status: 'success' } }),
  // a resumed run appended to the same transcript
  JSON.stringify({ type: 'runStarted', data: { payloadSchema: 'acp', engine: 'v3' } }),
  JSON.stringify({ type: 'sandboxStatus', data: { sessionId: 'sess_aaaa1111-0000', status: 'disabled' } }),
  // a write the golden hook intercepted, and a shell call an agent's permission rule refused
  ev({
    sessionUpdate: 'tool_call_update',
    toolCallId: 't2',
    status: 'failed',
    title: 'Write File',
    rawOutput: { message: 'Tool "fs_write" was intercepted by PreToolUse hooks before execution.\n\nBlocked: fixtures/golden/ is protected' },
  }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 't3', status: 'failed', title: 'Probe', rawOutput: { message: 'Blocked by a permission rule (deny shell matching "*"); the user did not reject it.' } }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 's5', title: 'Sub-agent: fda-auditor', rawInput: { name: 'fda-auditor' } }),
  // a spec-writing sub-agent creates one spec's requirements; the main agent writes another's, a sub-agent only edits a third
  ev({ sessionUpdate: 'tool_call', toolCallId: 'w1', title: 'Write File', kind: 'edit', rawInput: { path: '/r/.kiro/specs/alpha/requirements.md' }, _meta: { kiro: { agentSubtaskId: 'x1' } } }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 'w2', title: 'Write File', kind: 'edit', rawInput: { path: '/r/.kiro/specs/beta/requirements.md' } }),
  ev({ sessionUpdate: 'tool_call', toolCallId: 'w3', title: 'Replace in File', kind: 'edit', rawInput: { path: '/r/.kiro/specs/gamma/requirements.md' }, _meta: { kiro: { agentSubtaskId: 'x2' } } }),
  ev({ sessionUpdate: 'tool_call_update', toolCallId: 's5', status: 'failed', rawOutput: "Agent 'fda-auditor' not found in registry" }),
  JSON.stringify({ type: 'runFinished', data: { status: 'success' } }),
].join('\n');

describe('summariseSession', () => {
  const s = summariseSession(TRANSCRIPT);
  it('reads the session id, runs, surface, engine, result and credits (credit units only)', () => {
    expect(s.sessionId).toBe('sess_aaaa1111-0000');
    expect(s.runs).toBe(2);
    expect(s.surface).toBe('Kiro CLI (local)');
    expect(s.engine).toBe('v3');
    expect(s.finished).toBe('success');
    expect(s.credits).toBeCloseTo(3.75, 10);
  });
  it('counts each hook operation once', () => {
    expect([...s.hooks]).toEqual([['spec-drift-check', 1]]);
  });
  it('splits sub-agent calls by kind and outcome', () => {
    expect(Object.fromEntries(s.subagents)).toEqual({ 'spec-writing': 1, 'spec-task-execution failed': 1, 'spec-task-execution completed': 1, 'kirocrew-worker': 1, 'fda-auditor failed': 1 });
  });
  it('counts MCP calls and the ones that answered with an error', () => {
    expect(Object.fromEntries(s.mcp)).toEqual({ '@kirocrew-work/work_brief': 1, '@lotzero/trace_lot': 1 });
    expect(Object.fromEntries(s.mcpErrors)).toEqual({ '@kirocrew-work/work_brief': 1 });
  });
  it('counts one hook block per refused tool call, in both message forms, and permission-rule refusals apart', () => {
    expect(Object.fromEntries(s.blocks)).toEqual({ PreTaskExec: 1, PreToolUse: 1 });
    expect(Object.fromEntries(s.permissionBlocks)).toEqual({ shell: 1 });
  });
  it('credits a spec to the spec workflow only when a sub-agent created its requirements.md', () => {
    expect([...s.specsWrittenBySubagent]).toEqual(['alpha']);
  });
  it('marks a transcript with an active sandbox as Kiro Web', () => {
    const web = summariseSession(JSON.stringify({ type: 'sandboxStatus', data: { sessionId: 'abc', status: 'active', backend: 'bubblewrap', networkMode: 'default_allowed' } }));
    expect(web.surface).toBe('Kiro Web (cloud)');
    expect(web.sessionId).toBe('abc');
  });
  it('matches the real session 02b transcript', () => {
    const real = summariseSession(gunzipSync(readFileSync(path.join(ROOT, 'docs/kiro-evidence/sessions/02b-bugfix-auditor-implement.jsonl.gz'))).toString('utf8'));
    expect(real.sessionId).toBe('sess_7d7ba281-df2f-4d51-8fd0-ee3bfb7b094f');
    expect(real.credits).toBeCloseTo(233.386, 3);
    expect(Object.fromEntries(real.subagents)).toEqual({ 'spec-writing': 3, 'spec-task-execution completed': 19, 'spec-task-execution failed': 1 });
    expect(Object.fromEntries(real.blocks)).toEqual({ PreTaskExec: 1 });
    expect(real.hooks.get('writeup-ledger')).toBe(18);
    expect(real.runs).toBe(1);
    expect(real.surface).toBe('Kiro CLI (local)');
  });
  it('matches the real guard probes (14a, 14b) and a real cloud session (19a)', () => {
    const read = (f) => summariseSession(gunzipSync(readFileSync(path.join(ROOT, 'docs/kiro-evidence/sessions', f))).toString('utf8'));
    expect(Object.fromEntries(read('14a-golden-overwrite-probe.jsonl.gz').blocks)).toEqual({ PreToolUse: 2 });
    const scope = read('14b-costume-designer-scope-probe.jsonl.gz');
    expect(Object.fromEntries(scope.permissionBlocks)).toEqual({ fs_write: 1, shell: 1 });
    expect(scope.runs).toBe(2);
    // session 02 wrote its bugfix spec through a sub-agent; session 18 wrote its spec (and .config.kiro) through the shell
    expect([...read('02-bugfix-auditor-spec.jsonl.gz').specsWrittenBySubagent]).toEqual(['bugfix-auditor-2026-11-30']);
    expect([...read('18-bugfix-design-review.jsonl.gz').specsWrittenBySubagent]).toEqual([]);
    const web = read('19a-web-network-probe.jsonl.gz');
    expect(web.surface).toBe('Kiro Web (cloud)');
    expect(web.sessionId).toBe('a4f408d3-2c11-473b-b11b-351bbb8521d6');
  });
});

describe('helpers', () => {
  it('names sub-agent kinds', () => {
    expect(subagentKind('feature-requirements-first-workflow', 'completed')).toBe('spec-writing');
    expect(subagentKind('spec-task-execution', undefined)).toBe('spec-task-execution unfinished');
    expect(subagentKind('kirocrew-worker', 'completed')).toBe('kirocrew-worker');
    expect(subagentKind('fda-auditor', 'failed')).toBe('fda-auditor failed');
  });
  it('counts SHALL lines, not mentions of shall in prose', () => {
    expect(shallLines('1. WHEN x THE system SHALL y\n2. THE system SHALL NOT z\nthe team shall decide\n')).toBe(2);
  });
  it('sorts ledger rows by the Notes cell, ignoring escaped pipes', () => {
    const md = [
      '| Date | Spec | Task | Requirement IDs | Tests added | Notes |',
      '|---|---|---|---|---|---|',
      "| 2026-11-30T02:16:47.021Z | a | 8.1 `'fda' \\| 'epcis'` (FXT-R7.1) | FXT-R7.1 | 0 | backfilled from tasks.md: the hook fired |",
      '| 2026-11-30T05:35:57.103Z | b | 4. x | BFR-R1 | 0 | recorded from tasks.md after the session (PostTaskExec did not fire in this session) |',
      '| 2026-12-01T01:00:00.000Z | b | 5. y | BFR-R2 | 0 | PostTaskExec (from tasks.md) |',
      '| 2026-12-01T01:00:00.000Z | b | 6. z | BFR-R2 | 0 | |',
    ].join('\n');
    expect(Object.fromEntries(ledgerKinds(md))).toEqual({
      'backfilled from tasks.md': 1,
      'recorded from tasks.md after the session': 1,
      'written by the hook during a session': 1,
      other: 1,
    });
  });
});

describe("Kiro's share from git output", () => {
  // `git log --format=%x00%H%x01%(trailers:key=Built-with,valueonly,separator=%x2C)%x01 --numstat`
  const NUMSTAT = [
    '\0aaa\x01Kiro CLI 3.7.1 (v3 engine, spec mode, claude-opus-5.5)\x01\n\n120\t3\tpackages/x/src/a.ts\n7\t0\tpackages/x/src/a.md\n-\t-\tdocs/shot.png\n5\t1\tapps/web/app/{old => new}/page.tsx\n',
    '\0bbb\x01\x01\n\n40\t0\tapps/web/globals.css\n9\t9\tREADME.md\n',
  ].join('');
  it('marks Kiro commits by the Built-with trailer', () => {
    expect(splitLog(NUMSTAT).map((c) => [c.sha, c.kiro])).toEqual([
      ['aaa', true],
      ['bbb', false],
    ]);
    expect(isKiroTrailer('Claude Code')).toBe(false);
    expect(isKiroTrailer('Kiro Web')).toBe(true);
  });
  it('adds only code-file lines, skipping binaries and docs, and reads renames', () => {
    const [kiro, other] = splitLog(NUMSTAT);
    expect(codeLinesAdded(kiro?.body ?? '')).toBe(125);
    expect(codeLinesAdded(other?.body ?? '')).toBe(40);
  });
  it('counts fc.assert( on added lines only', () => {
    const patch = '+++ b/x.pbt.test.ts\n@@ -0,0 +1,3 @@\n+fc.assert(p1);\n+  await fc.assert(p2); fc.assert(p3)\n-fc.assert(old)\n context fc.assert(c)\n';
    expect(addedOccurrences(patch, 'fc.assert(')).toBe(3);
  });
  it('counts fc.assert( only in TypeScript test files when filtered', () => {
    const patch = '+++ b/docs/KIRO_WRITEUP.md\n+68 `fc.assert(` calls\n+++ b/scripts/kiro-evidence.test.mjs\n+fc.assert(x)\n+++ b/packages/x/src/a.pbt.test.ts\n+fc.assert(p)\n+++ /dev/null\n';
    expect(addedOccurrences(patch, 'fc.assert(', TEST_FILE)).toBe(1);
    expect(addedOccurrences(patch, 'fc.assert(')).toBe(3);
  });
  it('finds the commit that created each spec folder (oldest first)', () => {
    const log = '\0aaa\x01\x01\n\n.kiro/specs/one/requirements.md\n.kiro/specs/one/tasks.md\n\0bbb\x01Kiro CLI 3.7.1\x01\n\n.kiro/specs/two/requirements.md\n.kiro/specs/one/design.md\n';
    expect(Object.fromEntries(specCreators(log))).toEqual({ one: 'aaa', two: 'bbb' });
  });
});
