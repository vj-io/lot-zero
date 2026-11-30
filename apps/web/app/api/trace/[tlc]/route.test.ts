import { describe, expect, it } from 'vitest';
import { TraceResult, type CanonicalEvent, type SessionData } from '@lotzero/core';
import { GET, POST } from './route';

// TE-9: GET/POST /api/trace/{tlc}. Handlers called directly (no dev server).
const ROOT = 'TLC-ROM-0412';
const ctx = (tlc: string) => ({ params: Promise.resolve({ tlc }) });
const get = (tlc: string, query = '', headers?: HeadersInit) => GET(new Request(`http://test/api/trace/${encodeURIComponent(tlc)}${query}`, { headers }), ctx(tlc));
const post = (tlc: string, body: unknown) =>
  POST(new Request(`http://test/api/trace/${encodeURIComponent(tlc)}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), ctx(tlc));

const SID = 'sess_00000000-0000-4000-8000-000000000412';
const receipt = (id: string, tlc: string, store: string): CanonicalEvent => ({
  id,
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

describe('GET /api/trace/[tlc] (TE-9)', () => {
  it('TE-R6: 200 with a TraceResult and a non-negative durationMs; direction defaults to both', async () => {
    const res = await get(ROOT);
    expect(res.status).toBe(200);
    const body = TraceResult.parse(await res.json());
    expect(body.direction).toBe('both');
    expect(body.rootTlc).toBe(ROOT);
    expect(body.durationMs).toBeGreaterThanOrEqual(0);
    expect(body.lots.map((l) => l.tlc)).toEqual(expect.arrayContaining(['TLC-CSK-0931', 'TLC-GDK-0644', 'TLC-SRM-0277']));
    expect(body.edges.find((e) => e.id === 'loc-coldharbour-cooling->loc-hollow-creek-plant-1')).toMatchObject({ affected: true, side: 'root' });
    expect(body.massBalance.filter((m) => m.flagged)).toHaveLength(1);
    expect(body.nodes).toHaveLength(47);
  });

  it('BFA-R5 / TE-R2.2: Hollow Creek Plant 1 reports traced input and output pounds on its location and map node', async () => {
    const body = TraceResult.parse(await (await get(ROOT)).json());
    const plant = 'loc-hollow-creek-plant-1';
    expect(body.locations.find((l) => l.locationId === plant)).toMatchObject({ quantityLb: 9024, inputLb: 4200, outputLb: 4824 });
    expect(body.nodes.find((n) => n.id === plant)).toMatchObject({ inputLb: 4200, outputLb: 4824 });
    // non-transform locations carry no split figures
    const cooler = body.nodes.find((n) => n.id === 'loc-coldharbour-cooling');
    expect(cooler).toBeDefined();
    expect(cooler && 'inputLb' in cooler).toBe(false);
  });

  it('honours direction=back', async () => {
    const body = TraceResult.parse(await (await get('TLC-GDK-0644', '?direction=back')).json());
    expect(body.lots.every((l) => l.side !== 'forward')).toBe(true);
    expect(body.lots.map((l) => l.tlc)).toContain(ROOT);
  });

  it('TE-R4.2: 404 NOT_FOUND for an unknown TLC', async () => {
    const res = await get('TLC-GDK-0999');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('400 BAD_REQUEST for a bad direction or a TLC with control characters', async () => {
    const bad = await get(ROOT, '?direction=sideways');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    expect((await get('TLC\u0001X')).status).toBe(400);
    expect((await get('x'.repeat(81))).status).toBe(400);
  });

  it('rate limits at 120 requests a minute per IP', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.77' };
    for (let i = 0; i < 120; i++) expect((await get('TLC-NOPE', '', headers)).status).toBe(404);
    expect((await get('TLC-NOPE', '', headers)).status).toBe(429);
  });
});

describe('POST /api/trace/[tlc] (TE-9, TE-R8)', () => {
  it('traces over the seed merged with the session: an added store receipt becomes an affected location', async () => {
    const before = TraceResult.parse(await (await post(ROOT, { direction: 'forward' })).json());
    const res = await post(ROOT, { direction: 'forward', session: session([receipt('sess-ev-1', 'TLC-CSK-0931', 'loc-lantern-market-07')]) });
    expect(res.status).toBe(200);
    const after = TraceResult.parse(await res.json());
    expect(after.direction).toBe('forward');
    expect(after.durationMs).toBeGreaterThanOrEqual(0);
    const store = after.locations.find((l) => l.locationId === 'loc-lantern-market-07');
    expect(store?.tlcs).toContain('TLC-CSK-0931');
    expect(store?.side).toBe('forward');
    expect(after.edges.find((e) => e.id === 'loc-northgate-dc->loc-lantern-market-07')?.affectedTlcs).toContain('TLC-CSK-0931');
    expect(before.locations.find((l) => l.locationId === 'loc-lantern-market-07')?.tlcs ?? []).not.toContain('TLC-CSK-0931');
  });

  it('a TLC only the session knows is found by POST and not by GET (orphan from the session)', async () => {
    expect((await get('TLC-GDK-0999')).status).toBe(404);
    const res = await post('TLC-GDK-0999', { session: session([receipt('sess-ev-2', 'TLC-GDK-0999', 'loc-lantern-market-23')]) });
    expect(res.status).toBe(200);
    const body = TraceResult.parse(await res.json());
    expect(body.lots).toEqual([expect.objectContaining({ tlc: 'TLC-GDK-0999', isOrphan: true, side: 'root' })]);
  });

  it('400 for an invalid body or session', async () => {
    expect((await post(ROOT, { direction: 'up' })).status).toBe(400);
    expect((await post(ROOT, { session: { id: 'nope' } })).status).toBe(400);
    const res = await POST(new Request('http://test/api/trace/x', { method: 'POST', body: '{not json' }), ctx(ROOT));
    expect(res.status).toBe(400);
  });
});
