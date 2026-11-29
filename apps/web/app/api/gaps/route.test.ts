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

describe('/api/gaps (GC-8)', () => {
  it('GET returns the seed gaps; partnerId filters to that partner', async () => {
    const all = GapsResponse.parse(await (await GET(new Request('http://test/api/gaps'))).json()).gaps;
    expect(all.filter(isRomShipGap)).toHaveLength(1);
    expect(all.some((g) => g.kind === 'orphan_lot' && g.tlc === 'TLC-CSK-7731')).toBe(true);
    const cooler = GapsResponse.parse(await (await GET(new Request('http://test/api/gaps?partnerId=tp-coldharbour-cooling'))).json()).gaps;
    expect(cooler.map((g) => [g.kind, g.tlc])).toEqual([['missing_ship', 'TLC-ROM-0412']]);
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
    expect(cooler).toEqual([]);
  });

  it('400 on an invalid body; rate limits at 120 a minute per IP', async () => {
    expect((await post({ partnerId: '' })).status).toBe(400);
    expect((await post({ session: { id: 'x' } })).status).toBe(400);
    const req = () => GET(new Request('http://test/api/gaps', { headers: { 'x-forwarded-for': '203.0.113.79' } }));
    for (let i = 0; i < 120; i++) expect((await req()).status).toBe(200);
    expect((await req()).status).toBe(429);
  });
});
