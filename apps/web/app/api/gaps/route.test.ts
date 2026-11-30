import { describe, expect, it } from 'vitest';
import { GapsResponse, type SessionData } from '@lotzero/core';
import { GET, POST } from './route';

const SID = 'sess_00000000-0000-4000-8000-000000000415';
const isRomShipGap = (g: GapsResponse['gaps'][number]) => g.kind === 'missing_ship' && g.tlc === 'TLC-ROM-0412';
// the cooler → plant ship that exists only in samples/fax_coa_synthetic.txt
const faxShip: SessionData = {
  id: SID,
  createdAt: '2026-11-30T00:00:00-08:00',
  locations: [],
  lots: [],
  events: [
    {
      id: 'sess-fax-ship-1',
      tenantId: SID,
      cteType: 'ship',
      epcisType: 'ObjectEvent',
      eventTime: '2026-11-24T05:30:00-08:00',
      locationId: 'loc-coldharbour-cooling',
      fromLocationId: 'loc-coldharbour-cooling',
      toLocationId: 'loc-hollow-creek-plant-1',
      lots: [{ tlc: 'TLC-ROM-0412', role: 'subject', quantity: 4200, uom: 'LB', quantityLb: 4200 }],
      kdes: { ref_doc_type: 'BOL', ref_doc_number: 'BOL-CH-220417', tlc_source: '0999900000123' },
      sourceFormat: 'fax',
      confidence: 0.91,
    },
  ],
};
const post = (body: unknown) => POST(new Request('http://test/api/gaps', { method: 'POST', body: JSON.stringify(body) }));
const isRomCteGap = (g: GapsResponse['gaps'][number]) => g.kind === 'missing_cte' && g.tlc === 'TLC-ROM-0412';
// the confirmed fax cool record from samples/fax_coa_synthetic.txt, with the KDEs extractionToEvents emits (packages/ingest/src/fax.ts)
const faxCool: SessionData['events'][number] = {
  id: 'sess-fax-cool-1',
  tenantId: SID,
  cteType: 'cool',
  epcisType: 'ObjectEvent',
  eventTime: '2026-11-23T21:05:00-08:00',
  locationId: 'loc-coldharbour-cooling',
  lots: [{ tlc: 'TLC-ROM-0412', role: 'subject', quantity: 4200, uom: 'LB', quantityLb: 4200 }],
  kdes: { harvest_date: '2026-11-23', field_name: 'Marrow Field, Block 7', tlc_source: 'Marrow Field', cooling_date: '2026-11-23' },
  sourceFormat: 'fax',
  confidence: 0.95,
};

describe('/api/gaps (GC-8)', () => {
  it('GET returns the seed gaps; partnerId filters to that partner', async () => {
    const all = GapsResponse.parse(await (await GET(new Request('http://test/api/gaps'))).json()).gaps;
    expect(all.filter(isRomShipGap)).toHaveLength(1);
    expect(all.some((g) => g.kind === 'orphan_lot' && g.tlc === 'TLC-CSK-7731')).toBe(true);
    const cooler = GapsResponse.parse(await (await GET(new Request('http://test/api/gaps?partnerId=tp-coldharbour-cooling'))).json()).gaps;
    expect(cooler.map((g) => [g.kind, g.tlc])).toEqual([
      ['missing_ship', 'TLC-ROM-0412'],
      ['missing_cte', 'TLC-ROM-0412'],
    ]);
    const carrots = GapsResponse.parse(await (await GET(new Request('http://test/api/gaps?partnerId=tp-fernhollow-root-co'))).json()).gaps;
    expect(carrots.length).toBeGreaterThan(0);
    expect(carrots.every((g) => g.kind === 'no_upstream_events' && g.tlc?.startsWith('TLC-CAR-'))).toBe(true);
    expect(GapsResponse.parse(await (await GET(new Request('http://test/api/gaps?partnerId=tp-nobody'))).json()).gaps).toEqual([]);
    expect((await GET(new Request(`http://test/api/gaps?partnerId=${'x'.repeat(201)}`))).status).toBe(400);
  });

  it("POST with the fax's cooler → plant ship removes the TLC-ROM-0412 missing_ship gap", async () => {
    const before = GapsResponse.parse(await (await post({})).json()).gaps;
    expect(before.filter(isRomShipGap)).toHaveLength(1);
    const after = GapsResponse.parse(await (await post({ session: faxShip })).json()).gaps;
    expect(after.filter(isRomShipGap)).toEqual([]);
    expect(after.length).toBe(before.length - 1);
    const cooler = GapsResponse.parse(await (await post({ session: faxShip, partnerId: 'tp-coldharbour-cooling' })).json()).gaps;
    // the fax ship clears missing_ship; the cooler still has no cool record for TLC-ROM-0412 (BFA-R4)
    expect(cooler.map((g) => [g.kind, g.tlc])).toEqual([['missing_cte', 'TLC-ROM-0412']]);
  });

  it('BFA-R4 / GC-8: POST with the confirmed fax cool event for TLC-ROM-0412 at Coldharbour Cooling removes the missing_cte gap (2.9)', async () => {
    const before = GapsResponse.parse(await (await post({})).json()).gaps;
    expect(before.filter(isRomCteGap)).toMatchObject([{ locationId: 'loc-coldharbour-cooling', partnerId: 'tp-coldharbour-cooling' }]);
    const session: SessionData = { ...faxShip, events: [faxCool, ...faxShip.events] };
    const after = GapsResponse.parse(await (await post({ session })).json()).gaps;
    expect(after.filter(isRomCteGap)).toEqual([]);
    expect(after.filter(isRomShipGap)).toEqual([]);
    // the fax cooling record has no structured harvest location, so the new cool event is itself a missing_kde gap
    const coolKde = after.filter((g) => g.eventId === faxCool.id);
    expect(coolKde).toMatchObject([{ kind: 'missing_kde', tlc: 'TLC-ROM-0412', partnerId: 'tp-coldharbour-cooling' }]);
    expect(coolKde[0]?.message).toMatch(/harvest_location/);
    expect(after.length).toBe(before.length - 2 + 1);
    const cooler = GapsResponse.parse(await (await post({ session, partnerId: 'tp-coldharbour-cooling' })).json()).gaps;
    expect(cooler.map((g) => [g.kind, g.tlc])).toEqual([['missing_kde', 'TLC-ROM-0412']]);
  });

  it('400 on an invalid body; rate limits at 120 a minute per IP', async () => {
    expect((await post({ partnerId: '' })).status).toBe(400);
    expect((await post({ session: { id: 'x' } })).status).toBe(400);
    const req = () => GET(new Request('http://test/api/gaps', { headers: { 'x-forwarded-for': '203.0.113.79' } }));
    for (let i = 0; i < 120; i++) expect((await req()).status).toBe(200);
    expect((await req()).status).toBe(429);
  });
});
