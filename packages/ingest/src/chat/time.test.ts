import { describe, expect, it } from 'vitest';
import { unixToIso } from './time';

describe('unixToIso', () => {
  it('CHAT-R1.1: formats Unix seconds with the demo offset', () => {
    expect(unixToIso(1795939200)).toEqual({ ok: true, value: '2026-11-29T00:00:00-08:00' });
    expect(unixToIso(1795910400)).toEqual({ ok: true, value: '2026-11-28T16:00:00-08:00' });
    expect(unixToIso(0)).toEqual({ ok: true, value: '1969-12-31T16:00:00-08:00' });
  });
  it('CHAT-R1.1: non-finite, negative and out-of-range inputs give err', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, 1e15]) expect(unixToIso(bad).ok).toBe(false);
  });
});
