import { describe, expect, it } from 'vitest';
import { cteLabel, formatDay, formatLb, formatShrinkPct } from './text';

// BFS-R6: one pounds formatter for engine, crew and panel text, with thousands separators.

describe('BFS-R6 formatLb', () => {
  it('BFS-R6 / 2.13: separates thousands; whole pounds from 100 up, one decimal below (3.7)', () => {
    expect(formatLb(0)).toBe('0 lb');
    expect(formatLb(99.95)).toBe('100 lb');
    expect(formatLb(12.34)).toBe('12.3 lb');
    expect(formatLb(100)).toBe('100 lb');
    expect(formatLb(999)).toBe('999 lb');
    expect(formatLb(1734)).toBe('1,734 lb');
    expect(formatLb(76704)).toBe('76,704 lb');
  });
});

describe('BFS-R6 formatDay and cteLabel', () => {
  it('BFS-R6 / 2.14: a record is named by its day in its own offset and its CTE in words, not by its id', () => {
    expect(formatDay('2026-11-27T06:40:00-08:00')).toBe('27 Nov 2026');
    expect(formatDay('not a date')).toBe('not a date');
    expect(cteLabel('receive')).toBe('Receiving');
    expect(cteLabel('transform')).toBe('Transformation');
    expect(cteLabel('initial_pack')).toBe('Initial packing');
  });
});

describe('BFS-R7 formatShrinkPct', () => {
  it('BFS-R7 / 2.19: one rule everywhere — rounded half up to one decimal, always shown with one decimal', () => {
    expect(formatShrinkPct(96.19)).toBe('96.2%');
    expect(formatShrinkPct(96.04)).toBe('96.0%');
    expect(formatShrinkPct(96.15)).toBe('96.2%');
    // toFixed(1) would say 96.0% and 96.3%; the one rule says 96.1% and 96.4%
    expect(formatShrinkPct(96.05)).toBe('96.1%');
    expect(formatShrinkPct(96.35)).toBe('96.4%');
    expect(formatShrinkPct(0)).toBe('0.0%');
    expect(formatShrinkPct(100)).toBe('100.0%');
  });
});
