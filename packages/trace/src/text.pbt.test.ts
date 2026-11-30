import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatLb } from './text';

describe('BFS-R6 formatLb (property)', () => {
  it('BFS-R6 / 2.13: every figure of 1,000 lb or more carries thousands separators and reads back as the rounded value', () => {
    fc.assert(
      fc.property(fc.double({ min: 999.5, max: 1e9, noNaN: true }), (n) => {
        const s = formatLb(n);
        expect(s).toMatch(/^\d{1,3}(,\d{3})+ lb$/);
        expect(Number(s.replace(/,| lb$/g, ''))).toBe(Math.round(n));
      }),
    );
  });
});

import { formatShrinkPct } from './text';

describe('BFS-R7 formatShrinkPct (property)', () => {
  it('BFS-R7 / 2.19: the shown percentage has one decimal and reads back within 0.05 of the value', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 100, noNaN: true }), (p) => {
        const s = formatShrinkPct(p);
        expect(s).toMatch(/^\d{1,3}\.\d%$/);
        expect(Math.abs(Number(s.slice(0, -1)) - p)).toBeLessThanOrEqual(0.05 + 1e-9);
      }),
    );
  });
});
