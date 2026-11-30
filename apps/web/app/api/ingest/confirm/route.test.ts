import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_BATCH_CARD, parseBatchCard } from '@lotzero/ingest';
import { testDataset } from '../../../../../../packages/ingest/src/testing/dataset';

vi.mock('@/lib/server/dataset', () => ({ loadDataset: () => ({ ds: testDataset() }) }));
import { POST } from './route';
import { POST as DEMO } from '../chat/demo/route';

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

describe('POST /api/ingest/confirm kind: chat (CHAT-R9)', () => {
  const card = () => {
    const x = parseBatchCard(SAMPLE_BATCH_CARD);
    if (!x.ok) throw new Error('sample card must parse');
    const lot = (role: 'input' | 'output', l: NonNullable<typeof x.value.inputLots>[number]) => ({ role, tlc: { ...l.tlc, edited: false }, ...(l.productName ? { productName: { ...l.productName, edited: false } } : {}), quantity: { ...l.quantity, edited: false }, uom: { ...l.uom, edited: false } });
    const fields = Object.fromEntries(Object.entries(x.value).filter(([k]) => ['eventDate', 'atLocation', 'refDocNumber'].includes(k)).map(([k, v]) => [k, { ...(v as { value: string; confidence: number }), edited: false }]));
    return { fields, lots: [...(x.value.inputLots ?? []).map((l) => lot('input', l)), ...(x.value.outputLots ?? []).map((l) => lot('output', l))] };
  };
  const chat = (over: Record<string, unknown> = {}) => call({ jobId: 'job_c', kind: 'chat', documentType: 'batch_card', cteChoice: 'transform', ...card(), ...over });

  it('CHAT-R9.1, R9.4: the sample card gives one Transformation and the new output lots', async () => {
    const res = await chat();
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.events).toHaveLength(1);
    expect(j.events[0]).toMatchObject({ cteType: 'transform', epcisType: 'TransformationEvent', sourceFormat: 'whatsapp', rawRef: 'chat:job_c' });
    expect(j.events[0].lots.map((l: { tlc: string; role: string }) => `${l.role}:${l.tlc}`)).toEqual(['input:TLC-ROM-8031', 'output:TLC-CSK-1129', 'output:TLC-SRM-1129']);
    expect(j.lots.filter((l: { isOrphan: boolean }) => !l.isOrphan).map((l: { tlc: string }) => l.tlc).sort()).toEqual(['TLC-CSK-1129', 'TLC-SRM-1129']);
    expect(j.warnings.join(' ')).toContain('TLC-ROM-8031'); // not in the test dataset: an orphan input
    expect(Object.keys(j).sort()).toEqual(['events', 'jobId', 'locations', 'lots', 'warnings']);
  });
  it('BFR-R4 / CHAT-R8.2, CHAT-R9.4, product rule 2: only confirm with explicit fields creates the event; the demo extraction alone does not', async () => {
    const demo = await DEMO(new Request('http://x/api/ingest/chat/demo', { method: 'POST', headers: { 'x-forwarded-for': '9.9.9.7' }, body: JSON.stringify({ text: SAMPLE_BATCH_CARD }) }));
    const pending = await demo.json();
    expect(pending).not.toHaveProperty('events');
    // the pending extraction posted as-is (no confirmed fields, no lots, no cteChoice) is refused
    const asIs = await call({ ...pending, kind: 'chat', documentType: 'batch_card' });
    expect(asIs.status).toBe(400);
    expect(await asIs.json()).not.toHaveProperty('events');
    // with the explicit confirmed fields and lots it gives one Transformation, TLC Source = GLN, else id (BFR-R2)
    const res = await chat({ jobId: pending.jobId });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.events).toHaveLength(1);
    const plant = testDataset().locations.find((l) => l.id === 'loc-hollow-creek-plant-1');
    expect(j.events[0].kdes.tlc_source).toBe(plant?.gln || plant?.id);
  });
  it('CHAT-R9.2: a document type other than batch_card is 400 MISSING_FIELD', async () => {
    const res = await chat({ documentType: 'coa' });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ code: 'MISSING_FIELD', details: { field: 'documentType' } });
  });
  it('CHAT-R9.2: a missing cteChoice is 400 MISSING_FIELD', async () => {
    const res = await chat({ cteChoice: undefined });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ code: 'MISSING_FIELD', details: { field: 'cteChoice' } });
  });
  it('CHAT-R9.3: 41 lots is 400 VALIDATION_FAILED', async () => {
    const one = card().lots[1];
    const res = await chat({ lots: Array.from({ length: 41 }, () => one) });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_FAILED');
  });
});
