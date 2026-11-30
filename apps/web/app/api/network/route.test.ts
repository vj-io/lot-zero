import { describe, expect, it } from 'vitest';
import { MapGraph, type SessionData } from '@lotzero/core';
import { GET, POST } from './route';

const SID = 'sess_00000000-0000-4000-8000-000000000413';

describe('/api/network (TE-9, TE-8)', () => {
  it('GET returns the seed network with no trace flags', async () => {
    const res = await GET(new Request('http://test/api/network'));
    expect(res.status).toBe(200);
    const m = MapGraph.parse(await res.json());
    expect(m.nodes).toHaveLength(47);
    expect(m.nodes.some((n) => n.affected) || m.edges.some((e) => e.affected)).toBe(false);
    expect(m.edges.find((e) => e.id === 'loc-coldharbour-cooling->loc-hollow-creek-plant-1')?.sourceFormats.length).toBeGreaterThan(0);
  });

  it('POST merges the session: a new location and a shipment to it appear', async () => {
    const session: SessionData = {
      id: SID,
      createdAt: '2026-11-30T00:00:00-08:00',
      locations: [{ id: 'loc-gln-0999900000999', tenantId: SID, name: 'New DC', type: 'dc' }],
      lots: [],
      events: [
        {
          id: 'sess-ship-1',
          tenantId: SID,
          cteType: 'ship',
          epcisType: 'ObjectEvent',
          eventTime: '2026-11-26T07:15:00-08:00',
          locationId: 'loc-hollow-creek-plant-1',
          fromLocationId: 'loc-hollow-creek-plant-1',
          toLocationId: 'loc-gln-0999900000999',
          lots: [{ tlc: 'TLC-CSK-0931', role: 'subject', quantity: 120, uom: 'CA', quantityLb: 1080 }],
          kdes: { ref_doc_type: 'ASN', ref_doc_number: 'ASN-TEST-1' },
          sourceFormat: 'x12',
          confidence: 1,
        },
      ],
    };
    const res = await POST(new Request('http://test/api/network', { method: 'POST', body: JSON.stringify({ session }) }));
    expect(res.status).toBe(200);
    const m = MapGraph.parse(await res.json());
    expect(m.nodes).toHaveLength(48);
    expect(m.edges.find((e) => e.id === 'loc-hollow-creek-plant-1->loc-gln-0999900000999')).toMatchObject({ eventCount: 1, quantityLb: 1080, sourceFormats: ['x12'], tlcCount: 1 });
  });

  it('POST rejects an invalid session with 400', async () => {
    const res = await POST(new Request('http://test/api/network', { method: 'POST', body: JSON.stringify({ session: { id: 'sess_bad' } }) }));
    expect(res.status).toBe(400);
  });

  it('review L1: 120 requests per minute per IP across GET and POST, then 429', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.120' };
    const statuses: number[] = [];
    for (let i = 0; i < 119; i++) statuses.push((await GET(new Request('http://test/api/network', { headers }))).status);
    statuses.push((await POST(new Request('http://test/api/network', { method: 'POST', headers, body: '{}' }))).status);
    statuses.push((await GET(new Request('http://test/api/network', { headers }))).status);
    expect(statuses.slice(0, 120).every((s) => s === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
    expect((await POST(new Request('http://test/api/network', { method: 'POST', headers, body: '{}' }))).status).toBe(429);
  });
});
