import { describe, expect, it } from 'vitest';
import { ScopeResult, type CanonicalEvent, type SessionData } from '@lotzero/core';
import { getSeedDataset } from '@lotzero/seed';
import { GET, POST } from './route';

// FX-8: GET/POST /api/scope. Handlers called directly (no dev server).
const ROOT = 'TLC-ROM-0412';
const get = (query: string, headers?: HeadersInit) => GET(new Request(`http://test/api/scope?${query}`, { headers }));
const post = (body: unknown) => POST(new Request('http://test/api/scope', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
const SID = 'sess_00000000-0000-4000-8000-000000000412';
const receipt = (store: string): CanonicalEvent => ({
  id: 'sess-ev-scope-1',
  tenantId: SID,
  cteType: 'receive',
  epcisType: 'ObjectEvent',
  eventTime: '2026-11-27T06:40:00-08:00',
  locationId: store,
  fromLocationId: 'loc-northgate-dc',
  toLocationId: store,
  lots: [{ tlc: 'TLC-GDK-0644', role: 'subject', quantity: 2, uom: 'CA', quantityLb: 15 }],
  kdes: { ref_doc_type: 'BOL', ref_doc_number: 'BOL-NG-100233' },
  sourceFormat: 'csv',
  confidence: 1,
});
const session = (events: CanonicalEvent[]): SessionData => ({ id: SID, createdAt: '2026-11-30T00:00:00-08:00', locations: [], lots: [], events });

describe('GET /api/scope (FX-8)', () => {
  it('FX-R6: a ScopeResult with windowDays 3 by default; lot level inside SKU level', async () => {
    const res = await get(`tlc=${ROOT}`);
    expect(res.status).toBe(200);
    const s = ScopeResult.parse(await res.json());
    expect(s.tlc).toBe(ROOT);
    expect(s.windowDays).toBe(3);
    expect(s.lotLevel.stores).toBeGreaterThan(0);
    expect(s.lotLevel.storeIds.every((id) => s.skuLevel.storeIds.includes(id))).toBe(true);
    expect(s.lotLevel.lbs).toBeLessThanOrEqual(s.skuLevel.lbs);
    expect(s.shrinkPct).toBeGreaterThan(0);
  });

  it('windowDays narrows or widens the SKU level', async () => {
    const narrow = ScopeResult.parse(await (await get(`tlc=${ROOT}&windowDays=0`)).json());
    const wide = ScopeResult.parse(await (await get(`tlc=${ROOT}&windowDays=30`)).json());
    expect(narrow.windowDays).toBe(0);
    expect(narrow.skuLevel.lots.every((t) => wide.skuLevel.lots.includes(t))).toBe(true);
    expect(narrow.skuLevel.lbs).toBeLessThanOrEqual(wide.skuLevel.lbs);
  });

  it('400 for windowDays outside 0–30 or not an integer, or a missing TLC', async () => {
    for (const q of [`tlc=${ROOT}&windowDays=31`, `tlc=${ROOT}&windowDays=-1`, `tlc=${ROOT}&windowDays=1.5`, `tlc=${ROOT}&windowDays=abc`, 'windowDays=3']) {
      const res = await get(q);
      expect(res.status, q).toBe(400);
      expect(await res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    }
  });

  it('TE-R4.2: 404 NOT_FOUND for an unknown TLC', async () => {
    const res = await get('tlc=TLC-GDK-0999');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('rate limits at 120 requests a minute per IP', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.120' };
    for (let i = 0; i < 120; i++) expect((await get('tlc=TLC-NOPE', headers)).status).toBe(404);
    expect((await get('tlc=TLC-NOPE', headers)).status).toBe(429);
  });
});

describe('POST /api/scope (FX-8, TE-R8)', () => {
  it('FX-R6.1: a session receipt at a new store increases the lot-level store count', async () => {
    const before = ScopeResult.parse(await (await post({ tlc: ROOT })).json());
    const store = getSeedDataset().locations.find((l) => l.type === 'store' && !before.lotLevel.storeIds.includes(l.id));
    if (!store) throw new Error('every store already affected');
    const res = await post({ tlc: ROOT, windowDays: 3, session: session([receipt(store.id)]) });
    expect(res.status).toBe(200);
    const after = ScopeResult.parse(await res.json());
    expect(after.lotLevel.stores).toBe(before.lotLevel.stores + 1);
    expect(after.lotLevel.storeIds).toContain(store.id);
    expect(after.lotLevel.lbs).toBeCloseTo(before.lotLevel.lbs + 15, 2);
  });

  it('400 for an invalid body', async () => {
    expect((await post({ tlc: ROOT, windowDays: 99 })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });
});
