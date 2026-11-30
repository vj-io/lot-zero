import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { mergeDataset, toPounds, type SessionData } from '@lotzero/core';
import { getSeedDataset } from '@lotzero/seed';
import { buildGraph, forward, massBalanceRow } from '@lotzero/trace';
import type { ConfirmContext, ConfirmedFields, FaxExtraction } from '../fax';
import { parseBatchCard, SAMPLE_BATCH_CARD } from './batch-card';
import { batchCardToEvents, chatProductFinder, MAX_CHAT_LOTS, type ChatLotLine } from './confirm';

const ds = getSeedDataset();
const tenantId = `sess_${randomUUID()}`;
const ctx = (over: Partial<ConfirmContext> = {}): ConfirmContext => ({ documentType: 'batch_card', cteChoice: 'transform', dataset: ds, tenantId, jobId: 'job_1', ...over });

const cv = (value: string, confidence = 0.95, edited = false) => ({ value, confidence, edited });
function fromExtraction(x: FaxExtraction): { fields: ConfirmedFields; lots: ChatLotLine[] } {
  const fields: ConfirmedFields = {};
  if (x.atLocation) fields.atLocation = cv(x.atLocation.value, x.atLocation.confidence);
  if (x.eventDate) fields.eventDate = cv(x.eventDate.value, x.eventDate.confidence);
  const line = (role: 'input' | 'output') => (l: NonNullable<FaxExtraction['inputLots']>[number]): ChatLotLine => ({
    role,
    tlc: cv(l.tlc.value, l.tlc.confidence),
    ...(l.productName ? { productName: cv(l.productName.value, l.productName.confidence) } : {}),
    quantity: cv(l.quantity?.value ?? '', l.quantity?.confidence),
    uom: cv(l.uom?.value ?? '', l.uom?.confidence),
  });
  return { fields, lots: [...(x.inputLots ?? []).map(line('input')), ...(x.outputLots ?? []).map(line('output'))] };
}
function sample(card = SAMPLE_BATCH_CARD) {
  const r = parseBatchCard(card);
  if (!r.ok) throw new Error('parse');
  return fromExtraction(r.value);
}

describe('batchCardToEvents (sample card)', () => {
  it('CHAT-R9.4/R9.5/R9.7: the A1 sample gives one Transformation with pounds from the seed products', () => {
    const r = batchCardToEvents(sample(), ctx());
    if (!r.ok) throw new Error(r.error.message);
    const [e, ...more] = r.value.delta.events;
    expect(more).toEqual([]);
    const csk = ds.products.find((p) => p.sku === 'CSK');
    const srm = ds.products.find((p) => p.sku === 'SRM');
    expect(e).toMatchObject({ cteType: 'transform', epcisType: 'TransformationEvent', eventTime: '2026-11-29T00:00:00-08:00', locationId: 'loc-hollow-creek-plant-1', sourceFormat: 'whatsapp', confidence: 0.95, rawRef: 'chat:job_1', kdes: { tlc_source: ds.locations.find((l) => l.id === 'loc-hollow-creek-plant-1')?.gln } });
    expect(e?.id).toMatch(/^evt-chat-[0-9a-f]{16}$/);
    const lb = (q: number, u: string, p?: typeof csk) => {
      const x = toPounds(q, u, p);
      return x.ok ? x.value : undefined;
    };
    expect(e?.lots).toEqual([
      { tlc: 'TLC-ROM-8031', role: 'input', quantity: 1800, uom: 'LB', quantityLb: lb(1800, 'LB') },
      { tlc: 'TLC-CSK-1129', role: 'output', quantity: 120, uom: 'CA', quantityLb: lb(120, 'CA', csk) },
      { tlc: 'TLC-SRM-1129', role: 'output', quantity: 40, uom: 'CA', quantityLb: lb(40, 'CA', srm) },
    ]);
    expect(r.value.delta.lots.map((l) => [l.tlc, l.sku, l.isOrphan, l.sourceLocationId])).toEqual([
      ['TLC-CSK-1129', 'CSK', false, 'loc-hollow-creek-plant-1'],
      ['TLC-SRM-1129', 'SRM', false, 'loc-hollow-creek-plant-1'],
    ]);
    expect(r.value.warnings).toEqual([]);
  });

  it('BFR-R2 / CHAT-R9.7: TLC Source is the plant GLN, and its id when the location has no GLN', () => {
    const plant = ds.locations.find((l) => l.id === 'loc-hollow-creek-plant-1');
    expect(plant?.gln).toMatch(/^\d{13}$/);
    const r = batchCardToEvents(sample(), ctx());
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.delta.events[0]?.kdes.tlc_source).toBe(plant?.gln);
    const noGln = { ...ds, locations: ds.locations.map((l) => (l.id === plant?.id ? { ...l, gln: undefined } : l)) };
    const r2 = batchCardToEvents(sample(), ctx({ dataset: noGln }));
    if (!r2.ok) throw new Error(r2.error.message);
    expect(r2.value.delta.events[0]?.kdes.tlc_source).toBe('loc-hollow-creek-plant-1');
    // every other field of the event is unchanged, including the id (content excludes kdes)
    const { kdes: _a, ...rest1 } = r.value.delta.events[0] ?? { kdes: {} };
    const { kdes: _b, ...rest2 } = r2.value.delta.events[0] ?? { kdes: {} };
    expect(rest2).toEqual(rest1);
  });

  it('CHAT-R9.12: forward from TLC-ROM-8031 reaches both outputs and the mass balance is not flagged', () => {
    const r = batchCardToEvents(sample(), ctx());
    if (!r.ok) throw new Error(r.error.message);
    const session: SessionData = { id: tenantId as SessionData['id'], createdAt: '2026-11-29T00:00:00-08:00', ...r.value.delta };
    const g = buildGraph(mergeDataset(ds, session));
    const w = forward(g, 'TLC-ROM-8031');
    if (!w.ok) throw new Error(w.error.message);
    expect(w.value.lots.has('TLC-CSK-1129')).toBe(true);
    expect(w.value.lots.has('TLC-SRM-1129')).toBe(true);
    const e = r.value.delta.events[0];
    if (!e) throw new Error('no event');
    expect(massBalanceRow(e).flagged).toBe(false);
  });

  it('CHAT-R9.7: confirming twice gives the same event id, whatever the job id', () => {
    const a = batchCardToEvents(sample(), ctx({ jobId: 'job_a' }));
    const b = batchCardToEvents(sample(), ctx({ jobId: 'job_b' }));
    expect(a.ok && b.ok && a.value.delta.events[0]?.id === b.value.delta.events[0]?.id).toBe(true);
  });

  it('CHAT-R9.7: confidence is the minimum, with an edited value counted as 1.0', () => {
    const s = sample();
    const low = { ...s, lots: s.lots.map((l, i) => (i === 1 ? { ...l, quantity: cv('120', 0.6) } : l)) };
    const a = batchCardToEvents(low, ctx());
    expect(a.ok && a.value.delta.events[0]?.confidence).toBe(0.6);
    const edited = { ...low, lots: low.lots.map((l, i) => (i === 1 ? { ...l, quantity: cv('120', 0.6, true) } : l)) };
    const b = batchCardToEvents(edited, ctx());
    expect(b.ok && b.value.delta.events[0]?.confidence).toBe(0.95);
  });

  it('CHAT-R9.5: a loose unit that the reviewer has not fixed gives BAD_VALUE at that lot', () => {
    const s = sample('BATCH L · 29 Nov 2026\nAT Hollow Creek Plant 1\nIN TLC-ROM-8031 5 LB\nOUT TLC-AAA-9001 x 2 stone');
    expect(batchCardToEvents(s, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'lots.1.uom' } });
  });
});

describe('batchCardToEvents (errors)', () => {
  it('CHAT-R9.9: a seed TLC as an output gives BAD_VALUE', () => {
    const s = sample();
    const lots = s.lots.map((l) => (l.tlc.value === 'TLC-CSK-1129' ? { ...l, tlc: cv('TLC-ROM-5395') } : l));
    expect(batchCardToEvents({ ...s, lots }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'lots.1.tlc' } });
  });

  it('CHAT-R9.11: an unknown location gives UNKNOWN_LOCATION', () => {
    const s = sample();
    expect(batchCardToEvents({ ...s, fields: { ...s.fields, atLocation: cv('Nowhere Plant') } }, ctx())).toMatchObject({ ok: false, error: { code: 'UNKNOWN_LOCATION', field: 'atLocation' } });
  });

  it('CHAT-R9.3/R9.4: a missing cteChoice and a non-batch_card type give MISSING_FIELD', () => {
    expect(batchCardToEvents(sample(), ctx({ cteChoice: undefined }))).toMatchObject({ ok: false, error: { code: 'MISSING_FIELD', field: 'cteChoice' } });
    expect(batchCardToEvents(sample(), ctx({ documentType: 'coa' }))).toMatchObject({ ok: false, error: { code: 'MISSING_FIELD', field: 'documentType' } });
  });

  it('CHAT-R9.4: missing and unreadable dates, and a missing location name', () => {
    const s = sample();
    const { eventDate: _d, ...noDate } = s.fields;
    expect(batchCardToEvents({ ...s, fields: noDate }, ctx())).toMatchObject({ ok: false, error: { code: 'MISSING_FIELD', field: 'eventDate' } });
    expect(batchCardToEvents({ ...s, fields: { ...s.fields, eventDate: cv('tomorrow') } }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'eventDate' } });
    const { atLocation: _a, ...noAt } = s.fields;
    expect(batchCardToEvents({ ...s, fields: noAt }, ctx())).toMatchObject({ ok: false, error: { code: 'MISSING_FIELD', field: 'atLocation' } });
  });

  it('CHAT-R9.5: bad quantity, no output, duplicate TLC and too many lots', () => {
    const s = sample();
    const set = (i: number, patch: Partial<ChatLotLine>) => s.lots.map((l, k) => (k === i ? { ...l, ...patch } : l));
    expect(batchCardToEvents({ ...s, lots: set(1, { quantity: cv('lots') }) }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'lots.1.quantity' } });
    expect(batchCardToEvents({ ...s, lots: set(1, { quantity: cv('') }) }, ctx())).toMatchObject({ ok: false, error: { code: 'MISSING_FIELD', field: 'lots.1.quantity' } });
    expect(batchCardToEvents({ ...s, lots: set(1, { tlc: cv('') }) }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'lots.1.tlc' } });
    expect(batchCardToEvents({ ...s, lots: s.lots.filter((l) => l.role === 'input') }, ctx())).toMatchObject({ ok: false, error: { code: 'MISSING_FIELD', field: 'lots' } });
    expect(batchCardToEvents({ ...s, lots: set(2, { tlc: cv('TLC-CSK-1129') }) }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'lots.2.tlc' } });
    expect(batchCardToEvents({ ...s, lots: Array.from({ length: MAX_CHAT_LOTS + 1 }, () => s.lots[1] as ChatLotLine) }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'lots' } });
  });

  it('CHAT-R9.6: the CTE must fit the lots', () => {
    expect(batchCardToEvents(sample(), ctx({ cteChoice: 'initial_pack' }))).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'cteChoice', message: 'A batch card with input lots is a Transformation' } });
    const s = sample();
    expect(batchCardToEvents({ ...s, lots: s.lots.filter((l) => l.role === 'output') }, ctx())).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'cteChoice', message: 'A batch card with no input lots is an Initial pack' } });
  });
});

describe('batchCardToEvents (lots)', () => {
  it('CHAT-R9.10: an unknown input TLC becomes an orphan lot with a warning', () => {
    const s = sample('BATCH L · 29 Nov 2026\nAT Hollow Creek Plant 1\nIN TLC-ROM-9999 romaine 10 LB\nOUT TLC-CSK-9998 Caesar Kit 1 CA');
    const r = batchCardToEvents(s, ctx());
    if (!r.ok) throw new Error(r.error.message);
    const orphan = r.value.delta.lots.find((l) => l.tlc === 'TLC-ROM-9999');
    expect(orphan).toMatchObject({ isOrphan: true, sku: 'ROM' });
    expect(orphan?.sourceLocationId).toBeUndefined();
    expect(r.value.warnings).toEqual(['Input lot TLC-ROM-9999 has no earlier record; it was added as an orphan lot']);
  });

  it('CHAT-R9.5: an Initial pack records outputs as subjects', () => {
    const s = sample('BATCH L · 29 Nov 2026\nAT Hollow Creek Plant 1\nOUT TLC-CSK-9998 Caesar Kit 1 CA');
    const r = batchCardToEvents(s, ctx({ cteChoice: 'initial_pack' }));
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.delta.events[0]).toMatchObject({ cteType: 'initial_pack', epcisType: 'ObjectEvent', lots: [{ role: 'subject', tlc: 'TLC-CSK-9998' }] });
  });

  it('CHAT-R9.8: a case unit with no product weight records no pounds and warns', () => {
    const s = sample('BATCH L · 29 Nov 2026\nAT Hollow Creek Plant 1\nOUT TLC-ROM-9997 1 CA');
    const r = batchCardToEvents(s, ctx({ cteChoice: 'initial_pack' }));
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.delta.events[0]?.lots[0]?.quantityLb).toBeUndefined();
    expect(r.value.warnings).toHaveLength(1);
  });

  it('CHAT-R9.3: a reference number gives Batch Record KDEs', () => {
    const s = sample();
    const r = batchCardToEvents({ ...s, fields: { ...s.fields, refDocNumber: cv('BR-77') } }, ctx());
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.delta.events[0]?.kdes).toMatchObject({ ref_doc_type: 'Batch Record', ref_doc_number: 'BR-77' });
  });
});

describe('chatProductFinder', () => {
  it('CHAT-R9.3: lot SKU, then TLC segment, then exact name, then a unique prefix', () => {
    const find = chatProductFinder(ds);
    expect(find('TLC-ROM-8031')?.sku).toBe('ROM');
    expect(find('TLC-CSK-1129')?.sku).toBe('CSK');
    expect(find('x-1', 'Caesar Kit 12 oz')?.sku).toBe('CSK');
    expect(find('x-1', 'caesar kit')?.sku).toBe('CSK');
    expect(find('x-1', 'kit')).toBeUndefined();
    expect(find('x-1', 'shredded')).toBeUndefined(); // "Shredded carrot" also starts with it
    expect(find('x-1', 'shredded romaine')?.sku).toBe('SRM');
  });
});
