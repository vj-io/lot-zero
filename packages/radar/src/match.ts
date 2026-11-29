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
    for (const p of partners) {
      const score = firmScore(report.recallingFirm, p.name);
      if (!best || score > best.score) {
        best = { report, score, matchedField: 'recallingFirm', matchedPartnerId: p.id, matchedName: p.name, candidateTlcs: [] };
      }
    }
    for (const p of products) {
      const score = productScore(report.productDescription, p.name);
      if (!best || score > best.score) {
        best = { report, score, matchedField: 'productDescription', matchedProductSku: p.sku, matchedName: p.name, candidateTlcs: [] };
      }
    }
    if (!best || best.score < MATCH_THRESHOLD) {
      others.push(report);
      continue;
    }
    const partner = partners.find((p) => p.id === best.matchedPartnerId);
    const sku = best.matchedProductSku;
    best.candidateTlcs = candidateLots(lots, report.reportDate, (l) =>
      sku ? l.sku === sku : !!partner?.locationId && l.sourceLocationId === partner.locationId,
    );
    matches.push(best);
  }
  matches.sort((a, b) => b.score - a.score);
  return { matches, others };
}
