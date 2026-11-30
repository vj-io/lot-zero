import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_SESSION_EVENTS, type Location, type Product } from '@lotzero/core';
import { asnToEvents, detectDelimiters, MAX_SEGMENTS, parseX12, serialize856, tokenize, type Asn856, type X12Document } from './index';

const SAMPLE = readFileSync(fileURLToPath(new URL('../../../samples/asn_856_synthetic.edi', import.meta.url)), 'utf8');

const products: Product[] = [
  { sku: 'CSK', name: 'Caesar Kit 12 oz', gtin: '00099990004120', kind: 'finished', caseWeightLb: 9, eachWeightLb: 0.75 },
  { sku: 'GDK', name: 'Garden Kit 10 oz', gtin: '00099990004137', kind: 'finished', caseWeightLb: 7.5, eachWeightLb: 0.625 },
  { sku: 'SRM', name: 'Shredded Romaine 2 lb', gtin: '00099990004144', kind: 'finished', caseWeightLb: 12, eachWeightLb: 2 },
];
const locations: Location[] = [
  { id: 'loc-hollow-creek-plant-1', tenantId: 'demo', gln: '0999900000017', name: 'Hollow Creek Plant 1', type: 'processor' },
  { id: 'loc-northgate-dc', tenantId: 'demo', gln: '0999900000031', name: 'Northgate DC', type: 'dc' },
];
const ctx = { tenantId: 'sess_t', fileName: 'asn.edi', locations, products };

function asn(text: string): { asn: Asn856; warnings: X12Document['warnings'] } {
  const r = parseX12(text);
  if (!r.ok || r.value.kind !== '856') throw new Error(`expected an 856, got ${JSON.stringify(r)}`);
  return { asn: r.value.asn, warnings: r.value.warnings };
}
const codes = (w: { code: string }[]) => w.map((x) => x.code);

describe('EDI-R1 parse 856 sample', () => {
  const { asn: a, warnings } = asn(SAMPLE);

  it('EDI-R1.1: reads shipment, parties, items', () => {
    expect(warnings).toEqual([]); // SE01 = 31 and CTT01 = 5 are correct in the sample
    expect(a.shipmentNumber).toBe('ASN-HC-20261126-07');
    expect(a.shipment).toMatchObject({ bol: 'BOL-HC-778812', carrier: 'SYNTHETIC CARRIER', shipDate: '20261126' });
    expect(a.shipment.shipFrom).toMatchObject({ name: 'HOLLOW CREEK PLANT 1', id: '0999900000017', city: 'ASHFORD' });
    expect(a.orders).toHaveLength(1);
    expect(a.orders[0]?.poNumber).toBe('PO-NG-551207');
    expect(a.orders[0]?.items.map((i) => [i.lot, i.quantity, i.uom, i.hlId])).toEqual([
      ['TLC-CSK-0931', 120, 'CA', '3'],
      ['TLC-GDK-0644', 80, 'CA', '4'],
      ['TLC-SRM-0277', 600, 'LB', '5'],
    ]);
  });

  it('EDI-R1.1: three ship events with exact TLCs, quantities and case-weight conversion', () => {
    const r = asnToEvents(a, ctx);
    expect(r.warnings).toEqual([]);
    expect(r.newLocations).toEqual([]);
    expect(r.events.map((e) => [e.lots[0]?.tlc, e.lots[0]?.quantity, e.lots[0]?.uom, e.lots[0]?.quantityLb])).toEqual([
      ['TLC-CSK-0931', 120, 'CA', 1080],
      ['TLC-GDK-0644', 80, 'CA', 600],
      ['TLC-SRM-0277', 600, 'LB', 600],
    ]);
    for (const e of r.events) {
      expect(e).toMatchObject({
        tenantId: 'sess_t',
        cteType: 'ship',
        epcisType: 'ObjectEvent',
        eventTime: '2026-11-26T07:15:00-08:00',
        locationId: 'loc-hollow-creek-plant-1',
        fromLocationId: 'loc-hollow-creek-plant-1',
        toLocationId: 'loc-northgate-dc',
        sourceFormat: 'x12',
        confidence: 1,
      });
      expect(e.kdes).toMatchObject({ ref_doc_type: 'ASN', ref_doc_number: 'ASN-HC-20261126-07', bol: 'BOL-HC-778812', po_number: 'PO-NG-551207', carrier: 'SYNTHETIC CARRIER' });
    }
    expect(r.events[0]?.rawRef).toMatch(/^asn\.edi#seg\d+$/);
  });

  it('EDI-R5.2: event ids are deterministic across re-ingest', () => {
    const ids = (t: string) => asnToEvents(asn(t).asn, ctx).events.map((e) => e.id);
    expect(ids(SAMPLE)).toEqual(ids(SAMPLE));
    expect(new Set(ids(SAMPLE)).size).toBe(3);
    expect(ids(SAMPLE.replace('*000000412*', '*000000413*'))).not.toEqual(ids(SAMPLE));
  });

  it('EDI-R5.1: unknown GLN creates a location (processor for ship-from, dc for ship-to)', () => {
    const r = asnToEvents(a, { ...ctx, locations: [] });
    expect(r.newLocations.map((l) => [l.id, l.type, l.tenantId, l.name])).toEqual([
      ['loc-gln-0999900000017', 'processor', 'sess_t', 'HOLLOW CREEK PLANT 1'],
      ['loc-gln-0999900000031', 'dc', 'sess_t', 'NORTHGATE DC'],
    ]);
    expect(r.events[0]?.toLocationId).toBe('loc-gln-0999900000031');
  });

  it('EDI-R1.1: DTM*011 time overrides the BSN time; invalid date yields a warning and no events', () => {
    const withTime = asn(SAMPLE.replace('DTM*011*20261126~', 'DTM*011*20261126*0930~'));
    expect(asnToEvents(withTime.asn, ctx).events[0]?.eventTime).toBe('2026-11-26T09:30:00-08:00');
    const bad = asnToEvents(asn(SAMPLE.replace('DTM*011*20261126~', 'DTM*011*20261331~')).asn, ctx);
    expect(bad.events).toEqual([]);
    expect(codes(bad.warnings)).toEqual(['BAD_DATE']);
  });

  it('EDI-R1.1: no GLN on N1 means no events and a warning', () => {
    const r = asnToEvents(asn(SAMPLE.replace('*UL*0999900000031~', '~')).asn, ctx);
    expect(r.events).toEqual([]);
    expect(codes(r.warnings)).toEqual(['NO_GLN']);
  });

  it('EDI-R1.1: CA without a known product gives no quantityLb and a warning', () => {
    const r = asnToEvents(a, { ...ctx, products: [] });
    expect(r.events.map((e) => e.lots[0]?.quantityLb)).toEqual([undefined, undefined, 600]);
    expect(codes(r.warnings).sort()).toEqual(['UNIT_NOT_CONVERTIBLE', 'UNIT_NOT_CONVERTIBLE', 'UNKNOWN_PRODUCT', 'UNKNOWN_PRODUCT', 'UNKNOWN_PRODUCT']);
  });
});

describe('EDI-R1.2 delimiters and tokenizing', () => {
  it('EDI-R1.2: alternate delimiters', () => {
    const alt = SAMPLE.replaceAll('*', '|').replaceAll('>~', ':!').replaceAll('~', '!');
    const r = asn(alt);
    expect(r.warnings).toEqual([]);
    expect(asnToEvents(r.asn, ctx).events).toHaveLength(3);
  });

  it('EDI-R1.2: CRLF after the terminator, and a BOM / leading blank line', () => {
    const crlf = SAMPLE.replaceAll('~\n', '~\r\n');
    expect(asn(crlf).warnings).toEqual([]);
    expect(asn('﻿\r\n' + crlf).asn.orders[0]?.items).toHaveLength(3);
  });

  it('EDI-1: detectDelimiters reads index 3, 104, 105', () => {
    expect(detectDelimiters(SAMPLE)).toEqual({ ok: true, value: { element: '*', component: '>', segment: '~' } });
    const d = detectDelimiters(SAMPLE.replaceAll('*', '|'));
    expect(d.ok && d.value.element).toBe('|');
  });

  it('EDI-R3.1: truncated ISA -> ISA_TOO_SHORT; garbage ISA -> BAD_DELIMITERS', () => {
    for (const cut of [0, 3, 50, 105]) {
      const r = parseX12(SAMPLE.slice(0, cut));
      expect(r).toMatchObject({ ok: false, error: { code: 'ISA_TOO_SHORT', segmentIndex: 0 } });
    }
    expect(parseX12(SAMPLE.replace('ISA*00*', 'ISA*00X'))).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS' } });
    expect(parseX12('x'.repeat(200))).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS' } });
    // alphanumeric terminator
    expect(parseX12(SAMPLE.slice(0, 105) + 'A' + SAMPLE.slice(106))).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS' } });
  });

  it('EDI-1: tokenize numbers segments and skips blanks', () => {
    const segs = tokenize('AB*1*2~\n\nCD*3~  ', { element: '*', component: '>', segment: '~' });
    expect(segs.map((s) => [s.index, s.id, s.el])).toEqual([[0, 'AB', ['1', '2']], [1, 'CD', ['3']]]);
  });
});

describe('EDI-R3 robustness', () => {
  it('EDI-R3.2: item without REF*LT -> warning and no event for it', () => {
    const noLot = SAMPLE.replace('REF*LT*TLC-GDK-0644~\n', '').replace('SE*31', 'SE*30');
    const r = asn(noLot);
    expect(r.warnings).toEqual([]);
    const out = asnToEvents(r.asn, ctx);
    expect(out.events.map((e) => e.lots[0]?.tlc)).toEqual(['TLC-CSK-0931', 'TLC-SRM-0277']);
    expect(out.warnings).toMatchObject([{ code: 'MISSING_LOT' }]);
  });

  it('EDI-R3.3: wrong SE01 is a warning, not an error', () => {
    const r = asn(SAMPLE.replace('SE*31', 'SE*30'));
    expect(codes(r.warnings)).toEqual(['SE_COUNT_MISMATCH']);
    expect(r.asn.orders[0]?.items).toHaveLength(3);
  });

  it('EDI-R3.3: wrong CTT01 is a warning', () => {
    expect(codes(asn(SAMPLE.replace('CTT*5', 'CTT*9')).warnings)).toEqual(['CTT_COUNT_MISMATCH']);
  });

  it('EDI-R3.4: unknown segments are preserved raw and reported', () => {
    const r = asn(SAMPLE.replace('PRF*PO-NG-551207~', 'PRF*PO-NG-551207~\nZZZ*mystery*1~').replace('SE*31', 'SE*32'));
    expect(r.asn.unknownSegments).toHaveLength(1);
    expect(r.asn.unknownSegments[0]?.raw).toBe('ZZZ*mystery*1');
    expect(r.warnings).toMatchObject([{ code: 'UNKNOWN_SEGMENT', segmentIndex: r.asn.unknownSegments[0]?.index }]);
  });

  it('EDI-R1.3: HL with a missing parent -> HL_PARENT_MISSING with the HL segment index', () => {
    const r = parseX12(SAMPLE.replace('HL*3*2*I', 'HL*3*9*I'));
    expect(r).toMatchObject({ ok: false, error: { code: 'HL_PARENT_MISSING', segmentId: 'HL' } });
    expect(r.ok ? -1 : tokenize(SAMPLE, { element: '*', component: '>', segment: '~' }).find((s) => s.raw === 'HL*3*2*I')?.index).toBe(r.ok ? -1 : r.error.segmentIndex);
  });

  it('EDI-R1.3: HL cycle and duplicate id are errors, not hangs', () => {
    expect(parseX12(SAMPLE.replace('HL*1**S', 'HL*1*3*S'))).toMatchObject({ ok: false, error: { code: 'HL_PARENT_MISSING' } });
    expect(parseX12(SAMPLE.replace('HL*4*2*I', 'HL*3*2*I'))).toMatchObject({ ok: false, error: { code: 'HL_PARENT_MISSING' } });
  });

  it('EDI-R1.3: tree comes from parent ids, not segment order or numbering', () => {
    const renumbered = SAMPLE.replace('HL*1**S', 'HL*10**S').replace('HL*2*1*O', 'HL*20*10*O').replace('HL*3*2*I', 'HL*30*20*I').replace('HL*4*2*I', 'HL*40*20*I').replace('HL*5*2*I', 'HL*50*20*I');
    const r = asn(renumbered);
    expect(r.asn.orders[0]?.items.map((i) => i.hlId)).toEqual(['30', '40', '50']);
    // an item that lists its parent after itself still attaches to the right order
    const early = SAMPLE.replace('HL*2*1*O~\nPRF*PO-NG-551207~\n', '').replace('CTT*5', 'HL*2*1*O~\nPRF*PO-NG-551207~\nCTT*5');
    expect(asn(early).asn.orders[0]?.poNumber).toBe('PO-NG-551207');
  });

  it('EDI-R3.1: unbalanced envelope, unknown transaction set, missing required segments', () => {
    expect(parseX12(SAMPLE.replace('IEA*1*000000412~\n', ''))).toMatchObject({ ok: false, error: { code: 'UNBALANCED_ENVELOPE' } });
    expect(parseX12(SAMPLE.replace('GE*1*412~\n', ''))).toMatchObject({ ok: false, error: { code: 'UNBALANCED_ENVELOPE' } });
    expect(parseX12(SAMPLE.replace('SE*31*0001~\n', ''))).toMatchObject({ ok: false, error: { code: 'UNBALANCED_ENVELOPE' } });
    expect(parseX12(SAMPLE.replace('ST*856', 'ST*810'))).toMatchObject({ ok: false, error: { code: 'UNKNOWN_TRANSACTION_SET' } });
    expect(parseX12(SAMPLE.replace('BSN*00*ASN-HC-20261126-07*20261126*0715~\n', ''))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT' } });
    expect(parseX12(SAMPLE.replace(/N1\*ST.*\n/, ''))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT' } });
    expect(parseX12(SAMPLE.replace('SN1*2*80*CA', 'SN1*2*8e1*CA'))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT', segmentId: 'SN1' } });
  });

  it('EDI-R3.1: a LIN qualifier named __proto__ is kept as data', () => {
    const r = asn(SAMPLE.replace('LIN*1*UP*099990004120', 'LIN*1*__proto__*x*UP*099990004120'));
    expect(Object.keys(r.asn.orders[0]?.items[0]?.productIds ?? {})).toEqual(['__proto__', 'UP']);
  });

  it('EDI-R3: a second transaction set is reported, not silently dropped', () => {
    const st2 = 'ST*856*0002~\nBSN*00*X*20261126~\nSE*3*0002~\n';
    const two = SAMPLE.replace('GE*1*412~', st2 + 'GE*2*412~');
    expect(codes(asn(two).warnings)).toContain('EXTRA_TRANSACTION_SET');
  });
});

/** The sample's envelope and shipment loop (ISA .. N4 of the ship-to) around `body`, with a correct SE01. */
function wrap856(body: string[]): string {
  const head = SAMPLE.trim().split('\n').slice(0, 14);
  return [...head, ...body, `SE*${head.length - 2 + body.length + 1}*0001~`, 'GE*1*412~', 'IEA*1*000000412~'].join('\n');
}
const timed = <T,>(f: () => T): [T, number] => {
  const t0 = performance.now();
  const v = f();
  return [v, performance.now() - t0];
};

describe('EDI-R1.3 / EDI-R3.1 large interchanges (review 2026-11-30 H1, M1)', () => {
  it('EDI-R1.3: a 20,000-HL parent chain resolves in linear time (was quadratic: 16,000 HL took 10 s and 1.3 GB)', () => {
    const body = Array.from({ length: 20_000 }, (_, i) => `HL*${i + 2}*${i + 1}*P~`);
    const [r, ms] = timed(() => parseX12(wrap856(body)));
    expect(r.ok).toBe(true);
    expect(ms).toBeLessThan(1000);
  });

  it('EDI-R1.3: memoised resolution keeps nearest-order, extra-shipment and cycle semantics on deep chains', () => {
    const packs = (from: number, n: number) => Array.from({ length: n }, (_, i) => `HL*${from + i}*${from + i - 1}*P~`);
    // item under 500 packs under an order: still attaches to that order
    const deep = asn(wrap856(['HL*2*1*O~', 'PRF*PO-DEEP~', ...packs(3, 500), 'HL*503*502*I~', 'SN1**1*LB~', 'REF*LT*TLC-DEEP-1~']));
    expect(deep.asn.orders.map((o) => [o.poNumber, o.items.map((i) => i.lot)])).toEqual([['PO-DEEP', ['TLC-DEEP-1']]]);
    // everything under a second shipment loop is ignored, however deep
    const extra = asn(wrap856(['HL*2**S~', ...packs(3, 300), 'HL*303*302*I~', 'SN1**1*LB~', 'REF*LT*TLC-IGNORED~']));
    expect(extra.asn.orders).toEqual([]);
    expect(extra.warnings.some((w) => w.message.includes('only the first is mapped'))).toBe(true);
    // a 1,000-HL cycle (HL 2 names HL 1001, the bottom of its own chain) is reported, not looped on
    const cyc = parseX12(wrap856(packs(2, 1000)).replace('HL*2*1*P~', 'HL*2*1001*P~'));
    expect(cyc).toMatchObject({ ok: false, error: { code: 'HL_PARENT_MISSING', message: expect.stringContaining('cycle') } });
  });

  it(`EDI-R3.1: more than MAX_SESSION_EVENTS (${MAX_SESSION_EVENTS}) item loops -> TOO_LARGE at the first one over`, () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => [`HL*${i + 2}*1*I~`, 'SN1**1*LB~', `REF*LT*TLC-CAP-${i}~`]).flat();
    const atCap = parseX12(wrap856(items(MAX_SESSION_EVENTS)));
    expect(atCap.ok && atCap.value.kind === '856' && atCap.value.asn.orders[0]?.items.length).toBe(MAX_SESSION_EVENTS);
    const text = wrap856(items(MAX_SESSION_EVENTS + 1));
    const over = parseX12(text);
    const firstOver = tokenize(text, { element: '*', component: '>', segment: '~' }).find((s) => s.raw === `HL*${MAX_SESSION_EVENTS + 2}*1*I`);
    expect(over).toMatchObject({ ok: false, error: { code: 'TOO_LARGE', segmentId: 'HL', segmentIndex: firstOver?.index } });
  });

  it(`EDI-R3.1: more than MAX_SEGMENTS (${MAX_SEGMENTS}) segments -> TOO_LARGE before any segment is mapped`, () => {
    const [r, ms] = timed(() => parseX12(wrap856(Array.from({ length: MAX_SEGMENTS }, () => 'ZZZ*1~'))));
    expect(r).toMatchObject({ ok: false, error: { code: 'TOO_LARGE', message: expect.stringContaining('50,000 segments') } });
    expect(ms).toBeLessThan(1000);
  });
});

describe('EDI-R4 parse 850', () => {
  const po = SAMPLE.split('\n').slice(0, 2).join('\n') + '\nST*850*0001~\nBEG*00*SA*PO-NG-551207**20261120~\nPO1*1*120*CA*10.5*PE*UP*099990004120~\nPID*F****CAESAR KIT 12 OZ~\nPO1*2*80*CA*9*PE*UP*099990004137~\nCTT*2~\nSE*7*0001~\nGE*1*412~\nIEA*1*000000412~\n';

  it('EDI-R4.1: PO number and lines, no CTE events', () => {
    const r = parseX12(po);
    expect(r.ok && r.value.kind).toBe('850');
    if (!r.ok || r.value.kind !== '850') return;
    expect(r.value.warnings).toEqual([]);
    expect(r.value.po).toMatchObject({ poNumber: 'PO-NG-551207', date: '20261120' });
    expect(r.value.po.lines).toEqual([
      { lineId: '1', quantity: 120, uom: 'CA', productIds: { UP: '099990004120' }, description: 'CAESAR KIT 12 OZ' },
      { lineId: '2', quantity: 80, uom: 'CA', productIds: { UP: '099990004137' } },
    ]);
  });

  it('EDI-R4.1: 850 without BEG is MISSING_REQUIRED_SEGMENT', () => {
    expect(parseX12(po.replace(/BEG.*\n/, '').replace('SE*7', 'SE*6'))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT' } });
  });
});

describe('EDI-R2 serialize', () => {
  const d = { element: '*', component: '>', segment: '~' };

  it('EDI-R2.1: sample round-trips on the typed structure; ISA is 106 chars; counts recomputed', () => {
    const a = asn(SAMPLE).asn;
    const out = serialize856(a, d);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.value.split('\n')[0]).toHaveLength(106);
    expect(out.value).toContain('SE*31*0001~');
    expect(out.value).toContain('CTT*5~');
    const back = asn(out.value);
    expect(back.warnings).toEqual([]);
    expect(back.asn.orders[0]?.items.map((i) => [i.lot, i.quantity])).toEqual(a.orders[0]?.items.map((i) => [i.lot, i.quantity]));
    expect(back.asn.shipment).toEqual(a.shipment);
  });

  it('EDI-R2.2: a value with an active delimiter or line break is an error and emits nothing', () => {
    const a = asn(SAMPLE).asn;
    for (const lot of ['A*B', 'A~B', 'A>B', 'A\nB']) {
      const bad = { ...a, orders: [{ ...a.orders[0], items: [{ ...(a.orders[0]?.items[0] as AsnItemLike), lot }] }] } as Asn856;
      expect(serialize856(bad, d)).toMatchObject({ ok: false, error: { code: 'DELIMITER_COLLISION', field: 'orders[0].items[0].lot' } });
    }
    expect(serialize856(a, { ...d, segment: '*' })).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS' } });
  });

  it('EDI-R2: exponent quantities and over-long ids are refused', () => {
    const a = asn(SAMPLE).asn;
    const q = { ...a, orders: [{ items: [{ ...(a.orders[0]?.items[0] as AsnItemLike), quantity: 1e21 }] }] } as Asn856;
    expect(serialize856(q, d)).toMatchObject({ ok: false, error: { code: 'INVALID_FIELD' } });
    expect(serialize856({ ...a, interchange: { ...a.interchange, senderId: 'X'.repeat(16) } }, d)).toMatchObject({ ok: false, error: { code: 'INVALID_FIELD' } });
  });
});

type AsnItemLike = Asn856['orders'][number]['items'][number];
