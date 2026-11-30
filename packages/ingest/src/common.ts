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

/** Map from key to the first item (in order) that has it, like `Array.find` over the keys. */
function firstByKey<T>(items: T[], keys: (t: T) => string[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const t of items) for (const k of keys(t)) if (!m.has(k)) m.set(k, t);
  return m;
}

/** Indexes the dataset's locations once; the returned function resolves a printed name by name or id. Never creates one. */
export function locationResolver(ds: Dataset): (name: string) => Location | undefined {
  const byKey = firstByKey(ds.locations, (l) => [normName(l.name), normName(l.id), normName(l.id.replace(/^loc-/, ''))]);
  return (name) => {
    const n = normName(name);
    return n ? byKey.get(n) : undefined;
  };
}

/** Resolve a printed location name to a dataset location. Never creates one. */
export function resolveLocation(ds: Dataset, name: string): Location | undefined {
  return locationResolver(ds)(name);
}

/** Indexes lots and products once; the returned function finds a lot's product by its SKU, else by printed product name. */
export function productFinder(ds: Dataset): (tlc: string, productName?: string) => Product | undefined {
  const lots = firstByKey(ds.lots, (l) => [l.tlc]);
  const bySku = firstByKey(ds.products, (p) => [p.sku]);
  const byName = firstByKey(ds.products, (p) => [normName(p.name)]);
  return (tlc, productName) => {
    const sku = lots.get(tlc)?.sku;
    const p = sku ? bySku.get(sku) : undefined;
    if (p) return p;
    const n = productName ? normName(productName) : '';
    return n ? byName.get(n) : undefined;
  };
}

export function findProduct(ds: Dataset, tlc: string, productName?: string): Product | undefined {
  return productFinder(ds)(tlc, productName);
}

/**
 * A printed clock time: H:mm or HH:mm (0-23), or h:mm AM/PM (1-12, any case, optional space). Anything else is an error,
 * so an unreadable time is never turned into midnight (BFC-R10 · FAX-R3).
 */
export function parseClock(text: string): Result<{ h: number; m: number }, string> {
  const t = text.trim();
  const bad = () => err<string>(`time "${text}" is not a time I can read (use H:mm, HH:mm or h:mm AM/PM)`);
  const h24 = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (h24) {
    const [h, m] = [Number(h24[1]), Number(h24[2])];
    return h <= 23 && m <= 59 ? ok({ h, m }) : bad();
  }
  const h12 = /^(\d{1,2}):(\d{2})\s*([AaPp])[Mm]$/.exec(t);
  if (h12) {
    const [h, m] = [Number(h12[1]), Number(h12[2])];
    if (h < 1 || h > 12 || m > 59) return bad();
    return ok({ h: (h % 12) + ((h12[3] ?? '').toLowerCase() === 'p' ? 12 : 0), m });
  }
  return bad();
}

/**
 * Printed date (+ optional time) to ISO with the demo offset. Accepts yyyy-mm-dd, m/d/yyyy, an
 * optional hh:mm (in the date text) or `timeText` (H:mm, HH:mm or h:mm AM/PM; any other non-empty text is an error), or an ISO
 * date-time that already has an offset.
 */
export function toIso(dateText: string, timeText?: string, defaultTime = '00:00'): Result<string, string> {
  const d = dateText.trim();
  if (IsoDateTime.safeParse(d).success) return ok(d);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(d);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(d);
  const parts = iso ? { y: iso[1], mo: iso[2], da: iso[3], h: iso[4], mi: iso[5] } : us ? { y: us[3], mo: us[1], da: us[2], h: us[4], mi: us[5] } : undefined;
  if (!parts) return err(`"${dateText}" is not a date I can read (use yyyy-mm-dd or m/d/yyyy)`);
  let tm: ArrayLike<string | undefined> | null;
  if ((timeText ?? '').trim() !== '') {
    const clock = parseClock(timeText ?? '');
    if (!clock.ok) return clock;
    tm = [undefined, String(clock.value.h), String(clock.value.m).padStart(2, '0')];
  } else tm = parts.h ? [undefined, parts.h, parts.mi] : /^(\d{1,2}):(\d{2})$/.exec(defaultTime);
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
