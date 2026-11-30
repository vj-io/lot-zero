import { describe, expect, it } from 'vitest';
import { afterTrace } from './gate';

// BFS-R8: scope and hold lists belong to a trace; they are requested only once the trace for the same key succeeded.

describe('BFS-R8 afterTrace', () => {
  it('BFS-R8 / 2.20: no key (no request) while the trace loads or after it failed, e.g. 404 for an unknown lot', () => {
    expect(afterTrace({ status: 'loading' }, 'TLC-NOPE-9999|none')).toBeNull();
    expect(afterTrace({ status: 'error' }, 'TLC-NOPE-9999|none')).toBeNull();
  });
  it('BFS-R8 / 3.9: a trace that answered gives its own key, so a known lot still requests scope and hold lists', () => {
    expect(afterTrace({ status: 'ok' }, 'TLC-ROM-0412|none')).toBe('TLC-ROM-0412|none');
  });
});
