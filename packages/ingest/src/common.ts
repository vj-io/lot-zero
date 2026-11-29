import { createHash } from 'node:crypto';
import { err, IsoDateTime, ok, type Dataset, type Location, type Product, type Result } from '@lotzero/core';

/** Demo timeline offset (contract: times carry -08:00). */
export const TZ_OFFSET = '-08:00';

/** lowercase, punctuation to spaces, numeric tokens without leading zeros ("#07" == "7"). */
export function normName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((t) => (/^\d+$/.test(t) ? String(Number(t)) : t))
    .join(' ');
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Resolve a printed location name to a dataset location. Never creates one. */
export function resolveLocation(ds: Dataset, name: string): Location | undefined {
  const n = normName(name);
  if (!n) return undefined;
  return ds.locations.find((l) => normName(l.name) === n || normName(l.id) === n || normName(l.id.replace(/^loc-/, '')) === n);
}

export function findProduct(ds: Dataset, tlc: string, productName?: string): Product | undefined {
  const lot = ds.lots.find((l) => l.tlc === tlc);
  if (lot?.sku) {
    const p = ds.products.find((x) => x.sku === lot.sku);
    if (p) return p;
  }
  const n = productName ? normName(productName) : '';
  return n ? ds.products.find((x) => normName(x.name) === n) : undefined;
}

/**
 * Printed date (+ optional time) to ISO with the demo offset. Accepts yyyy-mm-dd, m/d/yyyy, an
 * optional hh:mm (in the date text or `timeText`), or an ISO date-time that already has an offset.
 */
export function toIso(dateText: string, timeText?: string, defaultTime = '00:00'): Result<string, string> {
  const d = dateText.trim();
  if (IsoDateTime.safeParse(d).success) return ok(d);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(d);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(d);
  const parts = iso ? { y: iso[1], mo: iso[2], da: iso[3], h: iso[4], mi: iso[5] } : us ? { y: us[3], mo: us[1], da: us[2], h: us[4], mi: us[5] } : undefined;
  if (!parts) return err(`"${dateText}" is not a date I can read (use yyyy-mm-dd or m/d/yyyy)`);
  const tm = /^(\d{1,2}):(\d{2})$/.exec((timeText ?? '').trim()) ?? (parts.h ? [, parts.h, parts.mi] : /^(\d{1,2}):(\d{2})$/.exec(defaultTime));
  const out = `${parts.y}-${pad(parts.mo)}-${pad(parts.da)}T${pad(tm?.[1])}:${tm?.[2]}:00${TZ_OFFSET}`;
  // Date.parse rolls 2026-02-31 over to March; compare the calendar parts too.
  const day = new Date(`${parts.y}-${pad(parts.mo)}-${pad(parts.da)}T00:00:00Z`);
  const valid = IsoDateTime.safeParse(out).success && !Number.isNaN(day.getTime()) && day.getUTCDate() === Number(parts.da) && day.getUTCMonth() + 1 === Number(parts.mo);
  return valid ? ok(out) : err(`"${dateText}" is not a valid date or time`);
}
const pad = (s: string | undefined): string => (s ?? '0').padStart(2, '0');

/** "4,200" -> 4200. */
export function parseQty(text: string): number | undefined {
  const n = Number(text.replace(/,/g, '').trim());
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
}
