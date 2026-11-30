// UI-R1.3: median and verdict used by scripts/fcp-live.mjs.
import { describe, expect, it } from 'vitest';
import { BUDGET_MS, median, verdict } from './fcp-live.mjs';

describe('fcp-live (UI-R1.3)', () => {
  it('median of odd, even, unsorted and empty lists', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNaN();
  });
  it('verdict is strict against the 3000 ms budget', () => {
    expect(BUDGET_MS).toBe(3000);
    expect(verdict(2999)).toBe('PASS');
    expect(verdict(3000)).toBe('FAIL');
    expect(verdict(Number.NaN)).toBe('FAIL');
  });
});
