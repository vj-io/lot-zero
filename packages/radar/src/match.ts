import type { Lot, Product, RadarMatch, RadarReport, TradingPartner } from '@lotzero/core';

export const MATCH_THRESHOLD = 0.6;
const WINDOW_DAYS = 30;
/** the seed's last day; a report newer than this falls back to the whole seed timeline */
const SEED_END = Date.UTC(2026, 10, 28, 23, 59, 59);

const SUFFIX = new Set(['inc', 'llc', 'co', 'company', 'farms', 'farm', 'corp', 'corporation', 'ltd', 'the']);
// words that describe a pack, not the product (so "Romaine, whole head" still matches "romaine lettuce")
const GENERIC = new Set(['whole', 'head', 'oz', 'lb', 'lbs', 'each', 'case']);

const tokens = (s: string, drop: Set<string>): Set<string> =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t && !drop.has(t) && !/^\d+$/.test(t)),
  );

/** Jaccard on token sets, for two company names. */
function firmScore(a: string, b: string): number {
  const x = tokens(a, SUFFIX);
  const y = tokens(b, SUFFIX);
  if (!x.size || !y.size) return 0;
  const inter = [...x].filter((t) => y.has(t)).length;
  return inter / (x.size + y.size - inter);
}

/** Share of the product name's tokens found in a (long) product description. */
function productScore(description: string, name: string): number {
  const d = tokens(description, SUFFIX);
  const n = tokens(name, GENERIC);
  if (!n.size) return 0;
  return [...n].filter((t) => d.has(t)).length / n.size;
}

const parseYmd = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));

export function candidateLots(lots: Lot[], reportDate: string, pick: (l: Lot) => boolean): string[] {
  const day = parseYmd(reportDate);
  const end = day + 86_400_000 - 1;
  const start = day - WINDOW_DAYS * 86_400_000;
  const windowed = end <= SEED_END;
  return lots
    .filter((l) => {
      if (!pick(l)) return false;
      if (!windowed || !l.createdAt) return true;
      const t = Date.parse(l.createdAt);
      return t >= start && t <= end;
    })
    .sort((a, b) => Date.parse(b.createdAt ?? '') - Date.parse(a.createdAt ?? '') || 0) // newest first; undated last
    .map((l) => l.tlc);
}

/** RR-R2: "possible match" only, never confirmed. Pure; no model call. */
export function matchReports(
  reports: RadarReport[],
  partners: TradingPartner[],
  products: Product[],
  lots: Lot[],
): { matches: RadarMatch[]; others: RadarReport[] } {
  const matches: RadarMatch[] = [];
  const others: RadarReport[] = [];
  for (const report of reports) {
    let best: RadarMatch | undefined;
    let firm: { score: number; locationId?: string } | undefined;
    let prod: { score: number; sku: string } | undefined;
    for (const p of partners) {
      const score = firmScore(report.recallingFirm, p.name);
      if (!firm || score > firm.score) firm = { score, locationId: p.locationId };
      if (!best || score > best.score) {
        best = { report, score, matchedField: 'recallingFirm', matchedPartnerId: p.id, matchedName: p.name, candidateTlcs: [] };
      }
    }
    for (const p of products) {
      const score = productScore(report.productDescription, p.name);
      if (!prod || score > prod.score) prod = { score, sku: p.sku };
      if (!best || score > best.score) {
        best = { report, score, matchedField: 'productDescription', matchedProductSku: p.sku, matchedName: p.name, candidateTlcs: [] };
      }
    }
    if (!best || best.score < MATCH_THRESHOLD) {
      others.push(report);
      continue;
    }
    // partner lots (firm matched) first, then product-sku lots (product matched); each newest first
    const partnerLots =
      firm && firm.score >= MATCH_THRESHOLD && firm.locationId
        ? candidateLots(lots, report.reportDate, (l) => l.sourceLocationId === firm.locationId)
        : [];
    const skuLots =
      prod && prod.score >= MATCH_THRESHOLD ? candidateLots(lots, report.reportDate, (l) => l.sku === prod.sku) : [];
    best.candidateTlcs = [...new Set([...partnerLots, ...skuLots])];
    matches.push(best);
  }
  matches.sort((a, b) => b.score - a.score);
  return { matches, others };
}
