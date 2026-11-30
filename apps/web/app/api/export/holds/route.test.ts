import { describe, expect, it } from 'vitest';
import { HoldListsResponse, type CanonicalEvent, type SessionData } from '@lotzero/core';
import { holdLists } from '@lotzero/export';
import { trace } from '@lotzero/trace';
import { loadDataset } from '@/lib/server/dataset';
import { GET as fdaGet } from '../fda/route';
import { GET, POST } from './route';

// RA-R5: GET/POST /api/export/holds. Handlers called directly (no dev server).
const ROOT = 'TLC-ROM-0412';
const get = (query: string, headers?: HeadersInit) => GET(new Request(`http://test/api/export/holds?${query}`, { headers }));
const post = (body: unknown) => POST(new Request('http://test/api/export/holds', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
const SID = 'sess_00000000-0000-4000-8000-000000000412';
const receipt = (tlc: string, store: string): CanonicalEvent => ({
  id: 'sess-ev-holds-1',
  tenantId: SID,
  cteType: 'receive',
  epcisType: 'ObjectEvent',
  eventTime: '2026-11-27T06:40:00-08:00',
  locationId: store,
  fromLocationId: 'loc-northgate-dc',
  toLocationId: store,
  lots: [{ tlc, role: 'subject', quantity: 12, uom: 'CA', quantityLb: 108 }],
  kdes: { ref_doc_type: 'BOL', ref_doc_number: 'BOL-NG-100231' },
  sourceFormat: 'csv',
  confidence: 1,
});
const session = (events: CanonicalEvent[]): SessionData => ({ id: SID, createdAt: '2026-11-30T00:00:00-08:00', locations: [], lots: [], events });
const lineCount = (lists: { lines: unknown[] }[]) => lists.reduce((n, l) => n + l.lines.length, 0);

describe('GET /api/export/holds (RA-R5)', () => {
  it.each([
    ['csv', 'text/csv; charset=utf-8'],
    ['html', 'text/html; charset=utf-8'],
    ['json', 'application/json; charset=utf-8'],
  ])('RA-R5.1-5.4: format=%s is 200 with its content type and exposed count headers', async (format, type) => {
    const res = await get(`tlc=${ROOT}&format=${format}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe(type);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(Number(res.headers.get('X-Location-Count'))).toBe(27);
    expect(Number(res.headers.get('X-Generation-Ms'))).toBeGreaterThanOrEqual(0);
    expect(res.headers.get('Access-Control-Expose-Headers')).toMatch(/X-Location-Count.*X-Generation-Ms/);
    if (format === 'json') expect(res.headers.get('Content-Disposition')).toBeNull();
    else expect(res.headers.get('Content-Disposition')).toMatch(new RegExp(`^attachment; filename="lotzero_holds_${ROOT}_\\d{8}T\\d{6}Z\\.${format}"$`));
  });

  it('defaults to csv', async () => {
    expect((await get(`tlc=${ROOT}`)).headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
  });

  it('RA-R5.5: format=json lists equal holdLists(trace(g, tlc, both), ds)', async () => {
    const body = HoldListsResponse.parse(await (await get(`tlc=${ROOT}&format=json`)).json());
    const { graph } = loadDataset();
    const t = trace(graph, ROOT, 'both');
    if (!t.ok) throw new Error('trace failed');
    expect(body.rootTlc).toBe(ROOT);
    expect(body.lists).toEqual(holdLists(t.value, graph.dataset));
  });

  it('RA-R5.7: 404 NOT_FOUND for an unknown TLC', async () => {
    const res = await get('tlc=TLC-GDK-0999');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('RA-R5.8: 400 BAD_REQUEST for an unknown format or a control-character TLC', async () => {
    for (const q of [`tlc=${ROOT}&format=pdf`, `tlc=${encodeURIComponent('TLC-\u0001X')}`, '']) {
      const res = await get(q);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    }
  });

  it('RA-R5.9: shares the export bucket with /api/export/fda (30 a minute per IP)', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.91' };
    for (let i = 0; i < 60; i++) expect((await fdaGet(new Request('http://test/api/export/fda?tlc=TLC-NOPE', { headers }))).status).toBe(404);
    expect((await get(`tlc=${ROOT}`, headers)).status).toBe(429);
  });
});

describe('POST /api/export/holds (RA-R5.6)', () => {
  it('adds a store line for a session receipt of a traced lot', async () => {
    const before = HoldListsResponse.parse(await (await post({ tlc: ROOT, format: 'json' })).json());
    const res = await post({ tlc: ROOT, format: 'json', session: session([receipt('TLC-CSK-0931', 'loc-lantern-market-07')]) });
    expect(res.status).toBe(200);
    const after = HoldListsResponse.parse(await res.json());
    expect(lineCount(after.lists)).toBe(lineCount(before.lists) + 1);
    expect(after.lists.some((l) => l.locationId === 'loc-lantern-market-07' && l.lines.some((x) => x.tlc === 'TLC-CSK-0931'))).toBe(true);
  });

  it('400 for an invalid body', async () => {
    expect((await post({ tlc: ROOT, format: 'doc' })).status).toBe(400);
    expect((await post({ format: 'csv' })).status).toBe(400);
  });
});
