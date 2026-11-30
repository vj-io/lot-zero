import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, SessionData } from '@lotzero/core';
import { COLUMNS, parseCsv } from '@lotzero/export';
import { GET, POST } from './route';

// FX-8: GET/POST /api/export/fda. Handlers called directly (no dev server).
const ROOT = 'TLC-ROM-0412';
const get = (query: string, headers?: HeadersInit) => GET(new Request(`http://test/api/export/fda?${query}`, { headers }));
const post = (body: unknown) => POST(new Request('http://test/api/export/fda', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
const SID = 'sess_00000000-0000-4000-8000-000000000412';
const receipt = (tlc: string, store: string): CanonicalEvent => ({
  id: 'sess-ev-fda-1',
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
const rowCount = (res: Response) => Number(res.headers.get('X-Row-Count'));

describe('GET /api/export/fda (FX-8)', () => {
  it('FX-R5.1: CSV body parses and its row count equals X-Row-Count; timing and download headers present', async () => {
    const res = await get(`tlc=${ROOT}&format=csv`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
    const rows = parseCsv(await res.text());
    expect(rows[0]).toEqual([...COLUMNS]);
    expect(rowCount(res)).toBeGreaterThan(0);
    expect(rows.length - 1).toBe(rowCount(res));
    expect(rows.slice(1).every((r) => r.length === COLUMNS.length)).toBe(true);
    expect(Number(res.headers.get('X-Generation-Ms'))).toBeGreaterThanOrEqual(0);
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="lotzero_fda_TLC-ROM-0412_\d{8}T\d{6}Z\.csv"$/);
    expect(res.headers.get('Access-Control-Expose-Headers')).toMatch(/X-Row-Count.*X-Generation-Ms/);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('BFA-R1 / FX-R1.1: seed 412 CSV has 82 data rows including the four out-of-trace transform inputs; XLSX has the same count', async () => {
    const res = await get(`tlc=${ROOT}&format=csv`);
    const rows = parseCsv(await res.text()).slice(1);
    expect(rows).toHaveLength(82);
    expect(rowCount(res)).toBe(82);
    const inputs = rows.filter((r) => r[2] === 'input' && ['TLC-GRL-8268', 'TLC-CAR-2506', 'TLC-GRL-0990', 'TLC-CAR-7073'].includes(r[1] ?? ''));
    expect(inputs.map((r) => [r[0], r[1], r[3], r[4], r[5], r[10]])).toEqual(
      expect.arrayContaining([
        ['transform', 'TLC-GRL-8268', 'Green leaf lettuce', '380', 'LB', ''],
        ['transform', 'TLC-CAR-2506', 'Shredded carrot', '160', 'LB', ''],
        ['transform', 'TLC-GRL-0990', 'Green leaf lettuce', '340', 'LB', ''],
        ['transform', 'TLC-CAR-7073', 'Shredded carrot', '160', 'LB', ''],
      ]),
    );
    expect(inputs).toHaveLength(4);
    expect(rowCount(await get(`tlc=${ROOT}&format=xlsx`))).toBe(82);
  });

  it('format defaults to csv', async () => {
    expect((await get(`tlc=${ROOT}`)).headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
  });

  it('FX-R3.1: XLSX bytes start with PK; same row count as the CSV', async () => {
    const csv = await get(`tlc=${ROOT}&format=csv`);
    const res = await get(`tlc=${ROOT}&format=xlsx`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(res.headers.get('Content-Disposition')).toMatch(/\.xlsx"$/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
    expect(rowCount(res)).toBe(rowCount(csv)); // sheet contents: packages/export/src/xlsx.test.ts
  });

  it('FX-R3.3: from/to restrict rows to that date range', async () => {
    const all = rowCount(await get(`tlc=${ROOT}`));
    const res = await get(`tlc=${ROOT}&from=2026-11-25&to=2026-11-25`);
    const rows = parseCsv(await res.text()).slice(1);
    expect(rows.length).toBe(rowCount(res));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(all);
    expect(rows.every((r) => r[6]?.startsWith('2026-11-25'))).toBe(true);
  });

  it('400 BAD_REQUEST for a bad format, a bad date, from after to, or a missing TLC', async () => {
    for (const q of [`tlc=${ROOT}&format=pdf`, `tlc=${ROOT}&from=2026-02-30`, `tlc=${ROOT}&from=26-11-01`, `tlc=${ROOT}&from=2026-11-26&to=2026-11-25`, 'format=csv', 'tlc=A%01B']) {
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

  it('rate limits exports at 30 requests a minute per IP', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.30' };
    for (let i = 0; i < 30; i++) expect((await get('tlc=TLC-NOPE', headers)).status).toBe(404);
    expect((await get('tlc=TLC-NOPE', headers)).status).toBe(429);
  });
});

describe('POST /api/export/fda (FX-8, TE-R8)', () => {
  it('exports over the seed merged with the session: a downstream receipt adds a row', async () => {
    const before = await post({ tlc: ROOT, format: 'csv' });
    const after = await post({ tlc: ROOT, format: 'csv', session: session([receipt('TLC-CSK-0931', 'loc-lantern-market-07')]) });
    expect(after.status).toBe(200);
    expect(rowCount(after)).toBe(rowCount(before) + 1);
    const text = await after.text();
    expect(parseCsv(text).length - 1).toBe(rowCount(after));
    expect(text).toContain('TLC-CSK-0931,subject,Caesar Kit 12 oz,12,CA,2026-11-27T06:40:00-08:00,Lantern Market #07');
  });

  it('400 for an invalid body', async () => {
    expect((await post({ tlc: ROOT, format: 'doc' })).status).toBe(400);
    expect((await post({ format: 'csv' })).status).toBe(400);
    expect((await post({ tlc: ROOT, session: { id: 'nope' } })).status).toBe(400);
    expect((await POST(new Request('http://test/api/export/fda', { method: 'POST', body: '{not json' }))).status).toBe(400);
  });
});

describe('format=fda-template (FXT-R7)', () => {
  // own client IP: the tests above already spend most of the per-IP export budget
  const H = { 'x-forwarded-for': '203.0.113.77' };
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const tpost = (body: unknown) => POST(new Request('http://test/api/export/fda', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...H } }));
  it('FXT-R7.1, FXT-R7.2, FXT-R10.5: GET returns the workbook; X-Row-Count equals the CSV count; timing header present', async () => {
    const csv = await get(`tlc=${ROOT}&format=csv`, H);
    const res = await get(`tlc=${ROOT}&format=fda-template`, H);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe(XLSX);
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="lotzero_fda-template_TLC-ROM-0412_\d{8}T\d{6}Z\.xlsx"$/);
    expect(rowCount(res)).toBe(rowCount(csv));
    expect(Number(res.headers.get('X-Generation-Ms'))).toBeGreaterThanOrEqual(0);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]); // workbook contents: packages/export/src/template-xlsx.test.ts
  });

  it('FXT-R7.1, FXT-R7.3: POST merges the session (a downstream receipt adds one row); from/to restrict rows', async () => {
    const before = await tpost({ tlc: ROOT, format: 'fda-template' });
    const after = await tpost({ tlc: ROOT, format: 'fda-template', session: session([receipt('TLC-CSK-0931', 'loc-lantern-market-07')]) });
    expect(after.status).toBe(200);
    expect(rowCount(after)).toBe(rowCount(before) + 1);
    const day = await get(`tlc=${ROOT}&format=fda-template&from=2026-11-25&to=2026-11-25`, H);
    expect(rowCount(day)).toBe(rowCount(await get(`tlc=${ROOT}&format=csv&from=2026-11-25&to=2026-11-25`, H)));
    expect(rowCount(day)).toBeLessThan(rowCount(before));
  });

  it('FXT-R7.4, FXT-R7.5: 400 for an unknown format, 404 for an unknown TLC', async () => {
    const bad = await get(`tlc=${ROOT}&format=pdf`, H);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: { code: 'BAD_REQUEST', message: expect.stringContaining('fda-template') } });
    const missing = await get('tlc=TLC-GDK-0999&format=fda-template', H);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
});
