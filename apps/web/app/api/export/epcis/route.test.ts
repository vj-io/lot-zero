import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, SessionData } from '@lotzero/core';
import { EPCIS_CONTEXT, fromEpcis } from '@lotzero/export';
import { GET, POST } from './route';

// FX-8: GET/POST /api/export/epcis. Handlers called directly (no dev server).
const ROOT = 'TLC-ROM-0412';
const get = (query: string) => GET(new Request(`http://test/api/export/epcis?${query}`));
const post = (body: unknown) => POST(new Request('http://test/api/export/epcis', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
const SID = 'sess_00000000-0000-4000-8000-000000000412';
const receipt: CanonicalEvent = {
  id: 'sess-ev-epcis-1',
  tenantId: SID,
  cteType: 'receive',
  epcisType: 'ObjectEvent',
  eventTime: '2026-11-27T06:40:00-08:00',
  locationId: 'loc-lantern-market-12',
  fromLocationId: 'loc-northgate-dc',
  toLocationId: 'loc-lantern-market-12',
  lots: [{ tlc: 'TLC-SRM-0277', role: 'subject', quantity: 4, uom: 'CA', quantityLb: 48 }],
  kdes: { ref_doc_type: 'BOL', ref_doc_number: 'BOL-NG-100232' },
  sourceFormat: 'csv',
  confidence: 1,
};
const session: SessionData = { id: SID, createdAt: '2026-11-30T00:00:00-08:00', locations: [], lots: [], events: [receipt] };
const count = (res: Response) => Number(res.headers.get('X-Event-Count'));

describe('GET /api/export/epcis (FX-8)', () => {
  it('FX-R4.1/FX-R5.1: JSON-LD with the EPCIS 2.0 context; X-Event-Count matches; round-trips to canonical events', async () => {
    const res = await get(`tlc=${ROOT}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/ld+json');
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="lotzero_epcis_TLC-ROM-0412_\d{8}T\d{6}Z\.jsonld"$/);
    expect(res.headers.get('Access-Control-Expose-Headers')).toMatch(/X-Event-Count.*X-Generation-Ms/);
    expect(Number(res.headers.get('X-Generation-Ms'))).toBeGreaterThanOrEqual(0);
    const doc = (await res.json()) as { '@context': unknown[]; type: string; epcisBody: { eventList: unknown[] } };
    expect(doc['@context']).toContain(EPCIS_CONTEXT);
    expect(doc.type).toBe('EPCISDocument');
    expect(count(res)).toBeGreaterThan(0);
    expect(doc.epcisBody.eventList).toHaveLength(count(res));
    const back = fromEpcis(doc);
    expect(back.ok && back.value.length).toBe(count(res));
  });

  it('TE-R4.2: 404 NOT_FOUND for an unknown TLC; 400 for a missing one', async () => {
    const res = await get('tlc=TLC-GDK-0999');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect((await get('')).status).toBe(400);
  });
});

describe('POST /api/export/epcis (FX-8, TE-R8)', () => {
  it('a session receipt of a traced lot adds one event', async () => {
    const before = await post({ tlc: ROOT });
    const after = await post({ tlc: ROOT, session });
    expect(after.status).toBe(200);
    expect(count(after)).toBe(count(before) + 1);
    const back = fromEpcis(await after.json());
    expect(back.ok && back.value.find((e) => e.id === receipt.id)).toEqual(receipt);
  });

  it('400 for an invalid body', async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ tlc: ROOT, session: { id: 'nope' } })).status).toBe(400);
  });
});
