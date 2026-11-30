import { describe, expect, it } from 'vitest';
import { detailNeedsScroll, scrollBehavior } from './viewport';

// BFS-R5: a selection brings the location detail into view when its heading is outside the upper half of the viewport.

describe('BFS-R5 detailNeedsScroll', () => {
  it('BFS-R5 / 2.11: scrolls when the heading is above the viewport or below its upper half (900 px high)', () => {
    expect(detailNeedsScroll(-10, 900)).toBe(true);
    expect(detailNeedsScroll(713, 900)).toBe(true);
    expect(detailNeedsScroll(451, 900)).toBe(true);
  });
  it('BFS-R5 / 3.6: does not scroll when the heading is already in the upper half', () => {
    expect(detailNeedsScroll(0, 900)).toBe(false);
    expect(detailNeedsScroll(450, 900)).toBe(false);
    expect(detailNeedsScroll(120, 900)).toBe(false);
  });
  it('BFS-R5 / 2.11: no smooth scroll with prefers-reduced-motion', () => {
    expect(scrollBehavior(true)).toBe('auto');
    expect(scrollBehavior(false)).toBe('smooth');
  });
});
