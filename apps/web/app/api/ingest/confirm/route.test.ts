import { describe, expect, it, vi } from 'vitest';
import { testDataset } from '../../../../../../packages/ingest/src/testing/dataset';

vi.mock('@/lib/server/dataset', () => ({ loadDataset: () => ({ ds: testDataset() }) }));
import { POST } from './route';

const f = (value: string, confidence = 0.95, edited = false) => ({ value, confidence, edited });
const fields = () => ({
  tlc: f('TLC-ROM-0412', 0.97), productName: f('Romaine, whole head'), quantity: f('4,200'), uom: f('LB'),
  coolingDate: f('11/23/2026 21:05'), shipDate: f('11/24/2026'), fromLocation: f('Coldharbour Cooling'),
  toLocation: f('Hollow Creek Plant 1'), refDocType: f('BOL'), refDocNumber: f('BOL-CH-22O417', 0.62),
});
const call = (body: unknown) => POST(new Request('http://x/api/ingest/confirm', { method: 'POST', body: JSON.stringify(body) }));
const base = { jobId: 'job_1', kind: 'fax', documentType: 'cooling_record' };

describe('POST /api/ingest/confirm', () => {
  it('FAX-R2.1: one edited field counts 1.0, so confidence is the lowest of the rest', async () => {
    const res = await call({ ...base, fields: { ...fields(), refDocNumber: f('BOL-CH-220417', 0.62, true) } });
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.events.map((e: { cteType: string }) => e.cteType)).toEqual(['cool', 'ship']);
    expect(j.events.map((e: { confidence: number }) => e.confidence)).toEqual([0.95, 0.95]);
    expect(j.events[1].kdes.ref_doc_number).toBe('BOL-CH-220417');
    expect(j.events[1].locationId).toBe('loc-coldharbour-cooling');
    expect(j.events[1].toLocationId).toBe('loc-hollow-creek-plant-1');
    expect(j.events.every((e: { sourceFormat: string }) => e.sourceFormat === 'fax')).toBe(true);
  });
  it('FAX-R2.1: unedited low-confidence field keeps its 0.62', async () => {
    const j = await (await call({ ...base, fields: fields() })).json();
    expect(j.events[0].confidence).toBe(0.62);
  });
  it('FAX-R2: validation errors are 400 and name the field', async () => {
    const res = await call({ ...base, fields: { ...fields(), toLocation: f('Atlantis', 1, true) } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ code: 'UNKNOWN_LOCATION', details: { field: 'toLocation' } });
    const bad = await call({ ...base, fields: { ...fields(), quantity: f('lots') } });
    expect((await bad.json()).error.details.field).toBe('quantity');
  });
  it('FAX-R2: a malformed body is 400 VALIDATION_FAILED', async () => {
    expect((await call({ ...base, kind: 'csv', fields: {} })).status).toBe(400);
  });
  it('FAX-R5.2: rate limit 30/min per IP (review 2026-11-30 L1)', async () => {
    const req = () => POST(new Request('http://x/api/ingest/confirm', { method: 'POST', headers: { 'x-forwarded-for': '9.9.9.8' }, body: JSON.stringify({ ...base, fields: fields() }) }));
    for (let i = 0; i < 30; i++) expect((await req()).status).toBe(200);
    const res = await req();
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe('RATE_LIMITED');
  });
});
