import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseFdaDate, toFdaDate } from './fda-date';

const iso = (d: Date): string =>
  `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const isIsoDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && toFdaDate(s) !== s;

describe('FDA date round trip', () => {
  // Feature: fda-template-export, Property 6: FDA Date round trip and passthrough
  it('FXT-R4.2, FXT-R4.3, FXT-R4.5: valid days round-trip; anything else passes through unchanged', () => {
    const day = fc.date({ min: new Date('0001-01-01T00:00:00Z'), max: new Date('9999-12-31T00:00:00Z'), noInvalidDate: true }).map(iso);
    const nonDay = fc.oneof(
      fc.string().filter((s) => !/^\d{4}-\d{2}-\d{2}$/.test(s)),
      fc.constantFrom('2026-02-30', '2026-13-01', '2026-1-01', '2026-01-01T00:00Z', '2026-00-10', '2025-02-29'),
    );
    fc.assert(
      fc.property(day, nonDay, (d, s) => {
        const f = toFdaDate(d);
        expect(f).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
        expect(f.slice(6)).toBe(d.slice(0, 4));
        expect(parseFdaDate(f)).toEqual({ ok: true, value: d });
        expect(isIsoDay(s)).toBe(false);
        expect(toFdaDate(s)).toBe(s);
      }),
      { numRuns: 100 },
    );
  });
});
