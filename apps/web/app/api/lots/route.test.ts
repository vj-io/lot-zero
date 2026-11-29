import { describe, expect, it } from 'vitest';
import { LotList, type SessionData } from '@lotzero/core';
import { getSeedDataset } from '@lotzero/seed';
import { GET, POST } from './route';

const SID = 'sess_00000000-0000-4000-8000-000000000414';

describe('/api/lots', () => {
  it('GET lists every seed lot sorted by TLC, with orphans, first event time and event count', async () => {
    const res = await GET(new Request('http://test/api/lots'));
    expect(res.status).toBe(200);
    const { lots } = LotList.parse(await res.json());
    const seed = getSeedDataset();
    expect(lots).toHaveLength(seed.lots.length);
    expect(lots.map((l) => l.tlc)).toEqual([...seed.lots.map((l) => l.tlc)].sort());
    expect(lots.find((l) => l.tlc === 'TLC-CSK-7731')).toMatchObject({ isOrphan: true, eventCount: 1 });
    const touching = seed.events.filter((e) => e.lots.some((l) => l.tlc === 'TLC-ROM-0412'));
    expect(lots.find((l) => l.tlc === 'TLC-ROM-0412')).toEqual({
      tlc: 'TLC-ROM-0412',
      productName: 'Romaine, whole head',
      sku: 'ROM',
      isOrphan: false,
      sourceLocationId: 'loc-marrow-field',
      firstSeen: '2026-11-23T07:30:00-08:00',
      eventCount: touching.length,
    });
  });

  it('POST merges the session: a TLC only the session references appears as an orphan', async () => {
    const session: SessionData = {
      id: SID,
      createdAt: '2026-11-30T00:00:00-08:00',
      locations: [],
      lots: [],
      events: [
        {
          id: 'sess-rcv-0999',
          tenantId: SID,
          cteType: 'receive',
          epcisType: 'ObjectEvent',
          eventTime: '2026-11-27T08:20:00-08:00',
          locationId: 'loc-lantern-market-23',
          fromLocationId: 'loc-northgate-dc',
          toLocationId: 'loc-lantern-market-23',
          lots: [{ tlc: 'TLC-GDK-0999', role: 'subject', quantity: 6, uom: 'CA', quantityLb: 45 }],
          kdes: { ref_doc_type: 'BOL', ref_doc_number: 'BOL-NG-100234' },
          sourceFormat: 'csv',
          confidence: 1,
        },
      ],
    };
    const res = await POST(new Request('http://test/api/lots', { method: 'POST', body: JSON.stringify({ session }) }));
    expect(res.status).toBe(200);
    const { lots } = LotList.parse(await res.json());
    expect(lots.find((l) => l.tlc === 'TLC-GDK-0999')).toEqual({ tlc: 'TLC-GDK-0999', productName: 'Unknown (orphan)', isOrphan: true, firstSeen: '2026-11-27T08:20:00-08:00', eventCount: 1 });
    expect((await POST(new Request('http://test/api/lots', { method: 'POST', body: '{"session":1}' }))).status).toBe(400);
  });

  it('rate limits at 120 requests a minute per IP', async () => {
    const req = () => GET(new Request('http://test/api/lots', { headers: { 'x-forwarded-for': '203.0.113.78' } }));
    for (let i = 0; i < 120; i++) expect((await req()).status).toBe(200);
    expect((await req()).status).toBe(429);
  });
});
