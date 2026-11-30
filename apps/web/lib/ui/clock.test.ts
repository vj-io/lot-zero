import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportFile } from './api';
import { bindClock, exportHeadline, freezeClock, getClock, resetClock, setClockFiles } from './clock';

// BFD-R1 / UI-R4: the Doom Clock store is keyed to the lot code and the session version.

const file = (kind: ExportFile['kind']): ExportFile => ({ kind, blob: new Blob(['x']), fileName: `f.${kind}`, count: 1, generationMs: 5 });

describe('clock store keyed to lot and session (BFD-R1 / UI-R4)', () => {
  let revoke: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.useFakeTimers();
    revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    resetClock();
    revoke.mockClear();
  });
  afterEach(() => {
    resetClock();
    vi.useRealTimers();
    revoke.mockRestore();
  });

  it('BFD-R1 / UI-R4: a frozen clock for one key is reset when the key changes, and a fresh request starts once the trace has loaded', () => {
    bindClock('TLC-A|s1', true);
    freezeClock(12);
    expect(getClock().phase).toBe('frozen');
    bindClock('TLC-B|s1', false);
    expect(getClock().phase).toBe('idle');
    expect(getClock().key).toBe('TLC-B|s1');
    bindClock('TLC-B|s1', true);
    expect(getClock().phase).toBe('running');
  });

  it('BFD-R1 / UI-R4: a session change for the same lot resets the clock too', () => {
    bindClock('TLC-A|s1', true);
    freezeClock(undefined);
    bindClock('TLC-A|s2', true);
    expect(getClock().phase).toBe('running');
    expect(getClock().files).toEqual([]);
  });

  it('BFD-R1 / UI-R4: binding the same key again keeps a running clock running and a frozen clock frozen with its files', () => {
    bindClock('TLC-A|s1', true);
    const startedAt = getClock().startedAt;
    vi.advanceTimersByTime(1000);
    bindClock('TLC-A|s1', true);
    expect(getClock().startedAt).toBe(startedAt);
    setClockFiles([{ file: file('csv'), url: 'blob:1' }]);
    freezeClock(3);
    bindClock('TLC-A|s1', true);
    expect(getClock().phase).toBe('frozen');
    expect(getClock().files).toHaveLength(1);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('BFD-R1 / UI-R4: the clock never starts while the trace has not loaded (a lot that does not exist)', () => {
    bindClock('TLC-NOPE-9999|none', false);
    vi.advanceTimersByTime(5000);
    expect(getClock().phase).toBe('idle');
  });

  it('BFD-R1 / UI-R4: object URLs are revoked only when files are replaced, the key changes or the clock is reset', () => {
    bindClock('TLC-A|s1', true);
    setClockFiles([{ file: file('csv'), url: 'blob:1' }]);
    expect(revoke).not.toHaveBeenCalled();
    setClockFiles([{ file: file('xlsx'), url: 'blob:2' }]);
    expect(revoke).toHaveBeenCalledWith('blob:1');
    bindClock('TLC-B|s1', true);
    expect(revoke).toHaveBeenCalledWith('blob:2');
    setClockFiles([{ file: file('epcis'), url: 'blob:3' }]);
    resetClock();
    expect(revoke).toHaveBeenCalledWith('blob:3');
    expect(getClock().files).toEqual([]);
  });
});

describe('BFS-R4 export headline measures the server, not the reader', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetClock();
  });
  afterEach(() => {
    resetClock();
    vi.useRealTimers();
  });

  it('BFS-R4 / 2.10: freezeClock keeps both the server generation time and the click-to-last-file time', () => {
    bindClock('TLC-A|s1', true);
    freezeClock(216, 1840);
    expect(getClock()).toMatchObject({ phase: 'frozen', serverMs: 216, exportMs: 1840 });
  });

  it('BFS-R4 / 2.9: the headline is "Six files generated in X" from the server time, with no number when none was reported', () => {
    expect(exportHeadline(6, 216)).toBe('Six files generated in 216 ms');
    expect(exportHeadline(6, 1840)).toBe('Six files generated in 1.84 s');
    expect(exportHeadline(6, undefined)).toBe('Six files generated');
    expect(exportHeadline(1, 5)).toBe('One file generated in 5 ms');
  });
});
