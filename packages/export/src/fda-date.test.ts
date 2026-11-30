import { describe, expect, it } from 'vitest';
import { eventDay, parseFdaDate, toFdaDate } from './fda-date';

describe('FDA dates (FXT-R4)', () => {
  it('FXT-R4.2: YYYY-MM-DD becomes mm/dd/yyyy', () => {
    expect(toFdaDate('2026-11-20')).toBe('11/20/2026');
    expect(toFdaDate('0001-01-01')).toBe('01/01/0001');
    expect(toFdaDate('2028-02-29')).toBe('02/29/2028');
  });
  it('FXT-R4.3: a value that is not a calendar date is written as recorded', () => {
    expect(toFdaDate('2026-02-29')).toBe('2026-02-29');
    expect(toFdaDate('Nov 20')).toBe('Nov 20');
    expect(toFdaDate('')).toBe('');
  });
  it('FXT-R4.5: parseFdaDate reads mm/dd/yyyy back and rejects non-days', () => {
    expect(parseFdaDate('11/20/2026')).toEqual({ ok: true, value: '2026-11-20' });
    expect(parseFdaDate('02/30/2026').ok).toBe(false);
    expect(parseFdaDate('2026-11-20').ok).toBe(false);
  });
  it('FXT-R4.1: eventDay keeps the written date of an offset time', () => {
    expect(eventDay('2026-11-20T23:30:00-08:00')).toBe('2026-11-20');
  });
});
