import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { toIso } from './common';
import { applyMapping, parseCsv, proposeMapping } from './csv';
import { extractionToEvents, SampleProvider, type ConfirmedFields } from './fax';
import { testDataset } from './testing/dataset';

// Preservation tests (Property 12): behaviour outside the bug conditions. Passing on the unfixed code, and still after the fix.

const ds = testDataset();
const sample = readFileSync(new URL('../../../samples/receiving_log_synthetic.csv', import.meta.url), 'utf8');
const png = new Uint8Array(readFileSync(new URL('../../../samples/fax_coa_synthetic.png', import.meta.url)));
const opts = { cte: 'receive' as const, dataset: ds, tenantId: 'sess_x', fileName: 'receiving_log_synthetic.csv' };
const e = (value: string) => ({ value, confidence: 1, edited: true });

async function sampleFields(): Promise<ConfirmedFields> {
  const r = await new SampleProvider().extract({ bytes: png, mediaType: 'image/png' });
  if (!r.ok) throw new Error(r.error.message);
  const out: ConfirmedFields = {};
  for (const [k, v] of Object.entries(r.value)) if (typeof v === 'object' && !Array.isArray(v)) out[k as keyof ConfirmedFields] = { ...v, edited: false };
  return out;
}

describe('BFC-R5 preservation: the sample CSV (FAX-R3)', () => {
  const p = parseCsv(sample);
  if (!p.ok) throw new Error(p.error);
  const mapping = proposeMapping(p.value.headers).mapping;
  const out = applyMapping(p.value.rows, mapping, opts);
  it('BFC-R5: CSV ids stay evt-csv-<sha256(file|row|tlc)>, pinned (FAX-R3)', () => {
    expect(out.map((r) => (r.ok ? r.value.event.id : 'x'))).toEqual([
      'evt-csv-b0b668881c561952', 'evt-csv-80f8b2ab98475068', 'evt-csv-b27b9ed70d803b08', 'evt-csv-52162bb809dc4656', 'evt-csv-ca230608d7b02c16', 'evt-csv-defe81b5f6ef7dbb',
    ]);
  });
  it('BFC-R5: every row keeps its location, time, pounds and reference document KDEs (FAX-R3)', () => {
    const events = out.flatMap((r) => (r.ok ? [r.value.event] : []));
    expect(events.map((x) => x.eventTime)).toEqual(['06:40', '06:40', '07:15', '07:55', '08:20', '08:20'].map((t) => `2026-11-27T${t}:00-08:00`));
    expect(events.map((x) => x.lots[0]?.quantityLb)).toEqual([108, 60, 90, 40, 126, 45]);
    expect(events.map((x) => [x.kdes.ref_doc_type, x.kdes.ref_doc_number])).toEqual([
      ['BOL', 'BOL-NG-100231'], ['BOL', 'BOL-NG-100231'], ['BOL', 'BOL-NG-100232'], ['BOL', 'BOL-NG-100233'], ['BOL', 'BOL-NG-100234'], ['BOL', 'BOL-NG-100234'],
    ]);
    expect(out.flatMap((r) => (r.ok ? r.value.newLots : [])).map((l) => l.tlc)).toEqual(['TLC-GDK-0999']);
  });
  it('BFC-R11: a file with no duplicate header keeps its headers and rows, and the heuristic mapping (FAX-R3.1)', () => {
    expect(p.value.headers).toEqual(['Date Recvd', 'Time', 'Store', 'Supplier / From', 'Item Desc', 'Lot #', 'Qty', 'Unit', 'BOL No']);
    expect(p.value.rows).toHaveLength(6);
    expect(mapping).toMatchObject({ eventDate: 'Date Recvd', tlc: 'Lot #', quantity: 'Qty' });
    expect(proposeMapping(['Lot', 'Qty', 'Date Shipped', 'Date Received']).mapping.eventDate).toBe('Date Shipped');
  });
});

describe('BFC-R10 preservation: readable and empty times (FAX-R3)', () => {
  it('BFC-R10: a 24-hour time and an empty time keep their ISO value (FAX-R3)', () => {
    const p = parseCsv('Date,Time,Store,Supplier,Lot,Qty,Unit\n2026-11-27,13:05,Lantern Market #07,Northgate DC,TLC-CSK-0931,5,CA\n2026-11-27,,Lantern Market #07,Northgate DC,TLC-CSK-0931,5,CA\n');
    if (!p.ok) throw new Error(p.error);
    const out = applyMapping(p.value.rows, proposeMapping(p.value.headers).mapping, opts);
    expect(out.map((r) => r.ok && r.value.event.eventTime)).toEqual(['2026-11-27T13:05:00-08:00', '2026-11-27T00:00:00-08:00']);
  });
  it('BFC-R10: toIso keeps date forms, ISO input and the calendar check (FAX-R3)', () => {
    expect(toIso('2026-11-27')).toEqual({ ok: true, value: '2026-11-27T00:00:00-08:00' });
    expect(toIso('11/7/2026', '6:30')).toEqual({ ok: true, value: '2026-11-07T06:30:00-08:00' });
    expect(toIso('2026-11-27 09:05')).toEqual({ ok: true, value: '2026-11-27T09:05:00-08:00' });
    expect(toIso('2026-11-27T09:05:00-08:00')).toEqual({ ok: true, value: '2026-11-27T09:05:00-08:00' });
    expect(toIso('2026-02-31').ok).toBe(false);
  });
});

describe('BFC-R2, R6 preservation: fax events (FAX-R2, FAX-R2.1)', () => {
  const ctx = { documentType: 'cooling_record' as const, dataset: ds, tenantId: 'sess_x', jobId: 'job_1' };
  it('BFC-R6: the sample cooling record keeps its cool id, time and KDEs, and the ship its destination and reference document (FAX-R2)', async () => {
    const r = extractionToEvents(await sampleFields(), ctx);
    if (!r.ok) throw new Error(r.error.message);
    const [cool, ship] = r.value.delta.events;
    expect(cool).toMatchObject({ id: 'evt-fax-6a7102f08c8f805b', cteType: 'cool', eventTime: '2026-11-23T21:05:00-08:00' });
    expect(cool?.kdes).toMatchObject({ harvest_date: '2026-11-23', field_name: 'Marrow Field, Block 7', tlc_source: 'loc-marrow-field', cooling_date: '2026-11-23' });
    expect(ship).toMatchObject({ cteType: 'ship', fromLocationId: 'loc-coldharbour-cooling', toLocationId: 'loc-hollow-creek-plant-1', eventTime: '2026-11-24T00:00:00-08:00' });
    expect(ship?.kdes).toMatchObject({ ref_doc_type: 'BOL', ref_doc_number: 'BOL-CH-22O417' });
    expect(ship?.kdes.harvest_location).toBeUndefined();
  });
  it('BFC-R2: initial_pack and transform ids are unchanged, pinned (FAX-R2.1)', async () => {
    const f = { ...(await sampleFields()), atLocation: e('Hollow Creek Plant 1'), eventDate: e('2026-11-25') };
    const pack = extractionToEvents(f, { ...ctx, documentType: 'batch_card', cteChoice: 'initial_pack' });
    const tf = extractionToEvents(f, { ...ctx, documentType: 'batch_card', cteChoice: 'transform' });
    expect(pack.ok && pack.value.delta.events.map((x) => x.id)).toEqual(['evt-fax-b10f8d7a44c07388']);
    expect(tf.ok && tf.value.delta.events.map((x) => x.id)).toEqual(['evt-fax-244791eb97afcf6b']);
  });
  it('BFC-R2: confirming the same page twice yields the same ids (FAX-R2.1)', async () => {
    const a = extractionToEvents(await sampleFields(), ctx);
    const b = extractionToEvents(await sampleFields(), { ...ctx, jobId: 'job_2' });
    expect(a.ok && b.ok && a.value.delta.events.map((x) => x.id)).toEqual(b.ok ? b.value.delta.events.map((x) => x.id) : []);
  });
});
