import { z } from 'zod';
import { err, ok, RadarReport, type Dataset, type RadarResponse, type Result } from '@lotzero/core';
import snapshotJson from '../../../fixtures/radar-live-snapshot.json';
import sampleJson from '../../../fixtures/radar-sample.json';
import { getCached, isFresh, setCached, type Cached } from './cache';
import { clampSince, fetchEnforcement, type FetchError } from './openfda';
import { matchReports } from './match';

export * from './openfda';
export * from './match';
export * from './category';
export { clearCache, FRESH_MS } from './cache';

export const SAMPLE_REPORT: RadarReport = RadarReport.parse(sampleJson);

// Last-resort cache: one real openFDA response saved at build time (real fetchedAt, never faked).
const SNAPSHOT: Cached | undefined = (() => {
  const p = z.object({ fetchedAt: z.string(), since: z.string(), reports: z.array(RadarReport) }).safeParse(snapshotJson);
  return p.success ? { fetchedAt: p.data.fetchedAt, reports: p.data.reports } : undefined;
})();

export interface SearchOpts {
  /** YYYYMMDD; clamped to the last 365 days (clampSince) */
  since: string;
  /** optional free text; every word must appear in firm, product or reason */
  query?: string;
  /** the tenant's data: Pick<Dataset, 'partners' | 'products' | 'lots'> */
  dataset: Pick<Dataset, 'partners' | 'products' | 'lots'>;
  fetch?: typeof fetch;
  now?: number;
}

const filterQuery = (reports: RadarReport[], q?: string): RadarReport[] => {
  const words = (q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return reports;
  return reports.filter((r) => {
    const hay = `${r.recallingFirm} ${r.productDescription} ${r.reasonForRecall}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
};

/** RR-R1/R2/R4/R5: live (or fresh cache) -> stale cache -> bundled snapshot -> error. Sample matched separately. */
export async function searchRadar(o: SearchOpts): Promise<Result<RadarResponse, FetchError>> {
  const { partners, products, lots } = o.dataset;
  const since = clampSince(o.since, o.now);
  let source: 'live' | 'cached' = 'live';
  let data = getCached(since);
  let error: string | undefined;
  if (!data || !isFresh(data, o.now)) {
    const r = await fetchEnforcement(since, { fetch: o.fetch });
    if (r.ok) {
      data = { fetchedAt: new Date(o.now ?? Date.now()).toISOString(), reports: r.value };
      setCached(since, data);
    } else {
      source = 'cached';
      error = r.error.message;
      data ??= SNAPSHOT && { fetchedAt: SNAPSHOT.fetchedAt, reports: SNAPSHOT.reports.filter((x) => x.reportDate >= since) };
      if (!data) return err(r.error);
    }
  }
  const { matches, others } = matchReports(filterQuery(data.reports, o.query), partners, products, lots);
  return ok({
    source,
    fetchedAt: data.fetchedAt,
    since,
    matches,
    others,
    sample: { matches: matchReports([SAMPLE_REPORT], partners, products, lots).matches },
    ...(error ? { error } : {}),
  });
}
