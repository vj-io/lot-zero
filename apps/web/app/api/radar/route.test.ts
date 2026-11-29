import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RadarResponse } from '@lotzero/core';
import { clearCache } from '@lotzero/radar';
import { GET } from './route';

// Seed may still be a stub while the engine worker builds it.
vi.mock('@/lib/server/dataset', () => ({
  loadDataset: () => ({
    ds: {
      locations: [], events: [],
      partners: [{ id: 'p-marrow', tenantId: 'demo', name: 'Marrow Field', locationId: 'loc-marrow-field' }],
      products: [{ sku: 'ROM', name: 'Romaine, whole head', kind: 'raw' }],
      lots: [{ tenantId: 'demo', tlc: 'TLC-ROM-0412', productName: 'Romaine', sku: 'ROM', sourceLocationId: 'loc-marrow-field', isOrphan: false, createdAt: '2026-11-23T08:00:00-08:00' }],
    },
  }),
}));

const ok200 = () => new Response(JSON.stringify({ results: [{ recall_number: 'F-9', recalling_firm: 'Marrow Field Inc', product_description: 'Salad', reason_for_recall: 'x', classification: 'Class I', report_date: '20261125' }] }));
const call = (since = '20261101') => GET(new Request(`http://localhost/api/radar?since=${since}`, { headers: { 'x-forwarded-for': `t${Math.random()}` } }));

beforeEach(clearCache);
afterEach(() => vi.unstubAllGlobals());

describe('RR-R5 GET /api/radar', () => {
  it('RR-R5.1: live success returns a RadarResponse with the sample kept separate', async () => {
    vi.stubGlobal('fetch', async () => ok200());
    const res = await call();
    expect(res.status).toBe(200);
    const body = RadarResponse.parse(await res.json());
    expect(body.source).toBe('live');
    expect(body.matches).toHaveLength(1);
    expect(body.sample.matches[0]?.report.sample).toBe(true);
  });
  it('RR-R1.3: network failure falls back to cached', async () => {
    vi.stubGlobal('fetch', async () => ok200());
    await call();
    vi.stubGlobal('fetch', async () => { throw new TypeError('down'); });
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 20 * 60_000 });
    try {
      const body = RadarResponse.parse(await (await call()).json());
      expect(body.source).toBe('cached');
      expect(body.matches).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });
  it('RR-R1.4: failure with nothing cached and no snapshot returns 502', async () => {
    vi.resetModules();
    vi.doMock('../../../../../fixtures/radar-live-snapshot.json', () => ({ default: {} }));
    vi.stubGlobal('fetch', async () => { throw new TypeError('down'); });
    const { GET: freshGet } = await import('./route');
    const res = await freshGet(new Request('http://localhost/api/radar?since=20250101', { headers: { 'x-forwarded-for': 'x502' } }));
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe('RADAR_UNAVAILABLE');
    vi.doUnmock('../../../../../fixtures/radar-live-snapshot.json');
  });
  it('RR-R5.1: rejects a malformed since', async () => {
    expect((await call('yesterday')).status).toBe(400);
  });
});
