import { z } from 'zod';
import { err, ok, type Result, type RadarReport } from '@lotzero/core';

// openFDA food enforcement, facts in .kiro/specs/recall-radar/design.md ("openFDA facts").
export const OPENFDA_URL = 'https://api.fda.gov/food/enforcement.json';
export const OPENFDA_LIMIT = 1000; // documented maximum page size

export type FetchError = { kind: 'network' | 'timeout' | 'http' | 'parse'; message: string; status?: number };

const Response_ = z.object({
  results: z.array(
    z.object({
      recall_number: z.string(),
      recalling_firm: z.string(),
      product_description: z.string(),
      reason_for_recall: z.string(),
      classification: z.string(),
      report_date: z.string().regex(/^\d{8}$/),
      distribution_pattern: z.string().optional(),
      status: z.string().optional(),
    }),
  ),
});

export interface FetchOpts {
  fetch?: typeof fetch;
  apiKey?: string;
  timeoutMs?: number;
  /** YYYYMMDD, inclusive upper bound; default today (UTC) */
  until?: string;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '');
const DAY_MS = 86_400_000;

/**
 * `since` as a real calendar date (UTC) within the last 365 days and not in the future; anything that is not a
 * calendar date becomes the 30-day default. Bounds what one request can make openFDA return and the cache keys (review M4).
 */
export function clampSince(since: string, now = Date.now()): string {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(since);
  const valid = m !== null && ymd(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))) === since;
  if (!valid) return ymd(new Date(now - 30 * DAY_MS));
  const earliest = ymd(new Date(now - 365 * DAY_MS));
  const latest = ymd(new Date(now));
  return since < earliest ? earliest : since > latest ? latest : since;
}

/** Newest-first enforcement reports with report_date in [since, until]. A 404 "No matches found!" is an empty list. */
export async function fetchEnforcement(since: string, opts: FetchOpts = {}): Promise<Result<RadarReport[], FetchError>> {
  if (!/^\d{8}$/.test(since)) return err({ kind: 'parse', message: 'since must be YYYYMMDD' });
  const key = opts.apiKey ?? process.env.OPENFDA_API_KEY;
  // Brackets and "+" are part of openFDA's query syntax, so the URL is built by hand, not URLSearchParams.
  // ponytail: first page only (1000 > ~300 reports/month); follow skip= paging if the window grows.
  const url =
    `${OPENFDA_URL}?${key ? `api_key=${encodeURIComponent(key)}&` : ''}` +
    `search=report_date:[${since}+TO+${opts.until ?? ymd(new Date())}]&sort=report_date:desc&limit=${OPENFDA_LIMIT}`;
  let res: Response;
  try {
    res = await (opts.fetch ?? fetch)(url, { signal: AbortSignal.timeout(opts.timeoutMs ?? 8000), headers: { accept: 'application/json' } });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return err({ kind: timeout ? 'timeout' : 'network', message: timeout ? 'openFDA did not answer in time' : 'Could not reach openFDA' });
  }
  if (res.status === 404) return ok([]);
  if (!res.ok) return err({ kind: 'http', status: res.status, message: `openFDA answered HTTP ${res.status}` });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return err({ kind: 'parse', message: 'openFDA sent a response that is not JSON' });
  }
  const parsed = Response_.safeParse(body);
  if (!parsed.success) return err({ kind: 'parse', message: 'openFDA response did not match the expected shape' });
  return ok(
    parsed.data.results.map((r) => ({
      recallNumber: r.recall_number,
      recallingFirm: r.recalling_firm,
      productDescription: r.product_description,
      reasonForRecall: r.reason_for_recall,
      classification: r.classification,
      reportDate: r.report_date,
      distributionPattern: r.distribution_pattern,
      status: r.status,
      sample: false,
    })),
  );
}
