// FDA date format for the template workbook (FXT-R4): FDA writes every date column as mm/dd/yyyy.
import { err, ok, type Result } from '@lotzero/core';

const pad = (n: number, w: number): string => String(n).padStart(w, '0');

/** True when y-m-d names a real calendar day (rejects 2026-02-30, 2026-13-01). */
function isCalendarDay(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const t = new Date(Date.UTC(2000, m - 1, d));
  t.setUTCFullYear(y); // Date.UTC maps years 0–99 to 1900–1999; set the year explicitly
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** `YYYY-MM-DD` that names a real calendar day → `mm/dd/yyyy`; anything else → the value unchanged. Never throws (FXT-R4.2, FXT-R4.3). */
export function toFdaDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return isCalendarDay(y, mo, d) ? `${pad(mo, 2)}/${pad(d, 2)}/${pad(y, 4)}` : value;
}

/** `mm/dd/yyyy` that names a real calendar day → `YYYY-MM-DD`; otherwise err (FXT-R4.5). */
export function parseFdaDate(value: string): Result<string, { code: 'BAD_DATE'; message: string }> {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!m) return err({ code: 'BAD_DATE', message: `not mm/dd/yyyy: ${value}` });
  const [mo, d, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!isCalendarDay(y, mo, d)) return err({ code: 'BAD_DATE', message: `not a calendar day: ${value}` });
  return ok(`${pad(y, 4)}-${pad(mo, 2)}-${pad(d, 2)}`);
}

/** The `YYYY-MM-DD` written in an ISO 8601 date-time, with no time-zone conversion (FXT-R4.1). */
export const eventDay = (eventTime: string): string => eventTime.slice(0, 10);
