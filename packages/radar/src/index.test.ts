import { beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '@lotzero/core';
import { clearCache, fetchEnforcement, searchRadar } from './index';

const dataset: Pick<Dataset, 'partners' | 'products' | 'lots'> = {
  partners: [{ id: 'p-marrow', tenantId: 'demo', name: 'Marrow Field', locationId: 'loc-marrow-field' }],
  products: [{ sku: 'ROM', name: 'Romaine, whole head', kind: 'raw' }],
  lots: [{ tenantId: 'demo', tlc: 'TLC-ROM-0412', productName: 'Romaine', sku: 'ROM', sourceLocationId: 'loc-marrow-field', isOrphan: false, createdAt: '2026-11-23T08:00:00-08:00' }],
};
const rec = (o: Record<string, string>) => ({
  recall_number: 'F-1', recalling_firm: 'Other Co', product_description: 'Cookies', reason_for_recall: 'Undeclared milk', classification: 'Class II', report_date: '20261120', ...o,
});
const jsonFetch = (body: unknown, status = 200): typeof fetch => async () => new Response(JSON.stringify(body), { status });
const failFetch: typeof fetch = async () => { throw new TypeError('fetch failed'); };

beforeEach(clearCache);

describe('RR-R1 fetchEnforcement', () => {
  it('RR-R1.1: parses openFDA fields and sends the date range, sort and limit', async () => {
    let url = '';
    const f: typeof fetch = async (u) => { url = String(u); return new Response(JSON.stringify({ results: [rec({})] })); };
    const r = await fetchEnforcement('20261101', { fetch: f, until: '20261130', apiKey: 'K' });
    expect(url).toContain('api_key=K&search=report_date:[20261101+TO+20261130]&sort=report_date:desc&limit=1000');
    expect(r.ok && r.value[0]).toMatchObject({ recallNumber: 'F-1', recallingFirm: 'Other Co', reportDate: '20261120', sample: false });
  });
  it('RR-R1.1: a 404 "No matches found!" is an empty list', async () => {
    const r = await fetchEnforcement('20261101', { fetch: jsonFetch({ error: { code: 'NOT_FOUND', message: 'No matches found!' } }, 404) });
    expect(r).toEqual({ ok: true, value: [] });
  });
  it('RR-R1.1: HTTP 500, bad shape, and network errors are errors, not throws', async () => {
    const kinds = await Promise.all([
      fetchEnforcement('20261101', { fetch: jsonFetch({}, 500) }),
      fetchEnforcement('20261101', { fetch: jsonFetch({ results: [{ nope: 1 }] }) }),
      fetchEnforcement('20261101', { fetch: failFetch }),
      fetchEnforcement('bad', { fetch: failFetch }),
    ]);
    expect(kinds.map((k) => !k.ok && k.error.kind)).toEqual(['http', 'parse', 'network', 'parse']);
  });
});

describe('RR-R1/R4/R5 searchRadar', () => {
  const live = jsonFetch({ results: [rec({ recalling_firm: 'Marrow Field LLC', report_date: '20261125' }), rec({})] });

  it('RR-R5.1: live matches and others; sample matched separately', async () => {
    const r = await searchRadar({ since: '20261101', dataset, fetch: live });
    expect(r.ok && r.value.source).toBe('live');
    if (!r.ok) return;
    expect(r.value.matches.map((m) => m.report.recallingFirm)).toEqual(['Marrow Field LLC']);
    expect(r.value.others).toHaveLength(1);
    expect(r.value.matches.every((m) => !m.report.sample)).toBe(true);
    expect(r.value.sample.matches).toHaveLength(1);
    expect(r.value.sample.matches[0]?.report.sample).toBe(true);
    expect(r.value.sample.matches[0]?.candidateTlcs).toEqual(['TLC-ROM-0412']);
  });
  it('RR-R1.2: a fresh response is served from cache without a second request', async () => {
    let calls = 0;
    const f: typeof fetch = async (...a) => { calls++; return live(...a); };
    await searchRadar({ since: '20261101', dataset, fetch: f });
    const r = await searchRadar({ since: '20261101', dataset, fetch: f });
    expect(calls).toBe(1);
    expect(r.ok && r.value.source).toBe('live');
  });
  it('RR-R1.3: network failure serves the last good response labelled cached with its fetch time', async () => {
    const t0 = Date.parse('2026-11-29T10:00:00Z');
    const first = await searchRadar({ since: '20261101', dataset, fetch: live, now: t0 });
    const r = await searchRadar({ since: '20261101', dataset, fetch: failFetch, now: t0 + 16 * 60_000 });
    expect(r.ok && r.value.source).toBe('cached');
    if (!r.ok || !first.ok) return;
    expect(r.value.fetchedAt).toBe(first.value.fetchedAt);
    expect(r.value.matches).toHaveLength(1);
    expect(r.value.error).toBeTruthy();
  });
  it('RR-R1.3: with nothing in memory the bundled live snapshot serves, with its real fetchedAt', async () => {
    const r = await searchRadar({ since: '20260101', dataset, fetch: failFetch });
    expect(r.ok && r.value.source).toBe('cached');
    if (r.ok) expect(Date.parse(r.value.fetchedAt)).toBeLessThan(Date.now());
  });
  it('RR-R5.2: query filters reports', async () => {
    const r = await searchRadar({ since: '20261101', dataset, fetch: live, query: 'other co' });
    expect(r.ok && r.value.matches.length + r.value.others.length).toBe(1);
  });
});

describe('review M4: since is clamped and the cache is bounded', () => {
  const NOW = Date.parse('2026-11-30T12:00:00Z');
  const counting = () => {
    const urls: string[] = [];
    const f: typeof fetch = async (u) => {
      urls.push(String(u));
      return new Response(JSON.stringify({ results: [rec({})] }));
    };
    return { urls, f };
  };

  it('RR-R5.1: since older than 365 days, in the future, or not a calendar date is clamped before fetching', async () => {
    const cases: [string, string][] = [
      ['19990101', '20251130'], // 365 days before NOW
      ['20991231', '20261130'], // today
      ['20261399', '20261031'], // not a date: the 30-day default
      ['20260230', '20261031'],
      ['20261101', '20261101'], // in range: unchanged
    ];
    for (const [since, want] of cases) {
      clearCache();
      const { urls, f } = counting();
      const r = await searchRadar({ since, dataset, fetch: f, now: NOW });
      expect(r.ok && r.value.since, since).toBe(want);
      expect(urls[0], since).toContain(`report_date:[${want}+TO+`);
    }
  });

  it('RR-R1.2: the cache keeps at most 10 dates, evicting the least recently used', async () => {
    const { urls, f } = counting();
    const day = (i: number) => `202611${String(i + 1).padStart(2, '0')}`;
    for (let i = 0; i < 10; i++) await searchRadar({ since: day(i), dataset, fetch: f, now: NOW });
    expect(urls).toHaveLength(10);
    await searchRadar({ since: day(0), dataset, fetch: f, now: NOW }); // cached; now most recently used
    expect(urls).toHaveLength(10);
    await searchRadar({ since: day(10), dataset, fetch: f, now: NOW }); // 11th date evicts day(1), the LRU
    expect(urls).toHaveLength(11);
    await searchRadar({ since: day(0), dataset, fetch: f, now: NOW });
    expect(urls).toHaveLength(11); // still cached
    await searchRadar({ since: day(1), dataset, fetch: f, now: NOW });
    expect(urls).toHaveLength(12); // evicted, fetched again
  });
});
