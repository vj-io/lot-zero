import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, taskText } from './check-task-cites-requirement.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'check-task-cites-requirement.mjs');

describe('check-task-cites-requirement', () => {
  it.each(['Implement TE-R5 validation', 'see EDI-R3.1', 'FX-12', 'UI-R2 layout', 'SCAF-3 setup', 'SEED-R1', 'FXT-R3', 'CHAT-R9', 'RA-R2', 'ACK-R6.2', 'BFA-R1', 'BFR-R4', 'BFD-R8', 'BFC-R1', 'BFS-R3.2', 'VR-R4.1'])(
    'passes when the text cites %s',
    (text) => expect(check(text).code).toBe(0),
  );
  it.each(['Do the thing', 'xTE-R5 is not a word boundary', 'TE-R (no number)', '', 'CTE-R5', 'XBFD-R1', 'BFZ-R1', 'XBFS-R1', 'XVR-R1', 'VR-R'])(
    'blocks (exit 2) when no requirement ID is cited: %j',
    (text) => expect(check(text).code).toBe(2),
  );
  it('takes text from argv first, joined with spaces', () => {
    expect(taskText(['n', 's', 'Do', 'TE-R1'], '', {})).toBe('Do TE-R1');
  });
  it('then stdin, then KIRO_TASK', () => {
    expect(taskText(['n', 's'], 'from stdin', { KIRO_TASK: 'env' })).toBe('from stdin');
    expect(taskText(['n', 's'], '  ', { KIRO_TASK: 'FX-1' })).toBe('FX-1');
    expect(taskText(['n', 's'], '', {})).toBe('');
  });
  it('CLI exits 2 with no ID and 0 with one', () => {
    const bad = spawnSync(process.execPath, [SCRIPT, 'no', 'id'], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('does not cite a requirement ID');
    const good = spawnSync(process.execPath, [SCRIPT, 'TE-R7', 'done'], { encoding: 'utf8' });
    expect(good.status).toBe(0);
  });
});
