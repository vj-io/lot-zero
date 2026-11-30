import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { draftAck997, parseX12 } from './index';
import { ackStatus, ctx, edi, item, map, PLANT_GLN, SHIP_FROM_DC, SHIP_TO_STORE } from './testing/bfc-edi';

// Preservation tests (Property 12): behaviour outside the bug conditions. Passing on the unfixed code, and still after the fix.

const SAMPLE = readFileSync(fileURLToPath(new URL('../../../samples/asn_856_synthetic.edi', import.meta.url)), 'utf8');

describe('BFC-R1, R2, R3, R9 preservation: the sample ASN (EDI-R1.1)', () => {
  const { mapped, parseWarnings } = map(SAMPLE);
  it('BFC-R1: three ship events with the same lots, quantities, pounds and parties, only id may change (EDI-R1.1)', () => {
    expect(mapped.events.map((e) => e.lots)).toEqual([
      [{ tlc: 'TLC-CSK-0931', role: 'subject', quantity: 120, uom: 'CA', quantityLb: 1080 }],
      [{ tlc: 'TLC-GDK-0644', role: 'subject', quantity: 80, uom: 'CA', quantityLb: 600 }],
      [{ tlc: 'TLC-SRM-0277', role: 'subject', quantity: 600, uom: 'LB', quantityLb: 600 }],
    ]);
    for (const e of mapped.events) {
      expect(e).toMatchObject({
        cteType: 'ship',
        epcisType: 'ObjectEvent',
        eventTime: '2026-11-26T07:15:00-08:00',
        locationId: 'loc-hollow-creek-plant-1',
        fromLocationId: 'loc-hollow-creek-plant-1',
        toLocationId: 'loc-northgate-dc',
        sourceFormat: 'x12',
        confidence: 1,
      });
      expect(e.kdes).toEqual({ ref_doc_type: 'ASN', ref_doc_number: 'ASN-HC-20261126-07', bol: 'BOL-HC-778812', po_number: 'PO-NG-551207', carrier: 'SYNTHETIC CARRIER', tlc_source: PLANT_GLN });
    }
    expect(mapped.events.map((e) => e.rawRef)).toEqual(['x.edi#seg20', 'x.edi#seg25', 'x.edi#seg30']);
    expect(new Set(mapped.events.map((e) => e.id)).size).toBe(3);
    expect(mapped.newLocations).toEqual([]);
    expect(mapped.warnings).toEqual([]);
    expect(parseWarnings).toEqual([]);
  });
  it('BFC-R1: the draft 997 of the sample stays A (EDI-R1.1)', () => {
    expect(ackStatus(SAMPLE)).toBe('A');
  });
  it('BFC-R2: the same file maps to the same ids twice (EDI-R5.2)', () => {
    expect(map(SAMPLE).mapped.events.map((e) => e.id)).toEqual(mapped.events.map((e) => e.id));
  });
});

describe('BFC-R3 preservation: items with their own lot and parse problems (EDI-R3.2)', () => {
  it('BFC-R3: an item with its own REF*LT keeps it, and an unused pack REF*LT stays UNKNOWN_SEGMENT (EDI-R3.2)', () => {
    const text = edi({ loops: [['HL*3*2*P', 'REF*LT*TLC-PACK-1'], item(4, 3, 5, 'TLC-CSK-0931')] });
    const { mapped, parseWarnings } = map(text);
    expect(mapped.events.map((e) => e.lots[0]?.tlc)).toEqual(['TLC-CSK-0931']);
    expect(parseWarnings.some((w) => w.startsWith('UNKNOWN_SEGMENT'))).toBe(true);
  });
  it('BFC-R3: an item with no lot anywhere keeps MISSING_LOT and no event (EDI-R3.2)', () => {
    const { mapped } = map(edi({ loops: [item(3, 2, 5)] }));
    expect(mapped.events).toEqual([]);
    expect(mapped.warnings.map((w) => w.code)).toEqual(['MISSING_LOT']);
  });
  it('BFC-R3: a repeated lot on two items gives two events (EDI-R3.2)', () => {
    const { mapped } = map(edi({ loops: [item(3, 2, 5, 'TLC-CSK-0931'), item(4, 2, 7, 'TLC-CSK-0931')] }));
    expect(mapped.events.map((e) => e.lots[0]?.quantity)).toEqual([5, 7]);
  });
  it('BFC-R3: a wrong SE count and a missing HL parent keep today\'s outcomes (EDI-R3.2)', () => {
    const wrongSe = edi({ loops: [item(3, 2, 5, 'TLC-CSK-0931')] }).replace(/SE\*\d+\*0001/, 'SE*99*0001');
    expect(map(wrongSe).parseWarnings.some((w) => w.startsWith('SE_COUNT_MISMATCH'))).toBe(true);
    const orphan = parseX12(edi({ loops: [item(3, 9, 5, 'TLC-CSK-0931')] }));
    expect(orphan).toMatchObject({ ok: false, error: { code: 'HL_PARENT_MISSING' } });
  });
});

describe('BFC-R4 preservation: GLN parties (EDI-R1.1)', () => {
  const one = item(3, 2, 5, 'TLC-CSK-0931');
  it('BFC-R4: N103 UL with 13 digits and no N103 with 13 digits both stay GLNs, and an unknown GLN creates loc-gln- (EDI-R1.1)', () => {
    for (const to of ['N1*ST*X*UL*0999900099999', 'N1*ST*X**0999900099999']) {
      const { mapped } = map(edi({ shipTo: to, loops: [one] }));
      expect(mapped.events).toHaveLength(1);
      expect(mapped.newLocations).toEqual([{ id: 'loc-gln-0999900099999', tenantId: 'sess_t', gln: '0999900099999', name: 'X', type: 'dc' }]);
    }
  });
  it('BFC-R4: a ship-to with no GLN at all keeps NO_GLN and no events (EDI-R1.1)', () => {
    const { mapped } = map(edi({ shipTo: 'N1*ST*X', loops: [one] }));
    expect(mapped.events).toEqual([]);
    expect(mapped.warnings.map((w) => w.code)).toEqual(['NO_GLN']);
  });
  it('BFC-R4: a clean ASN stays A and an ASN with MISSING_LOT stays E (EDI-R1.1)', () => {
    expect(ackStatus(edi({ loops: [one] }))).toBe('A');
    expect(ackStatus(edi({ loops: [item(3, 2, 5)] }))).toBe('E');
  });
  it('BFC-R1: an unknown ship-from lot and an unknown ship-to still map from the ASN parties (EDI-R1.1)', () => {
    const { mapped } = map(edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, 5, 'TLC-NEW-0001')] }), ctx());
    expect(mapped.events[0]?.fromLocationId).toBe('loc-northgate-dc');
    expect(mapped.events[0]?.toLocationId).toBe('loc-gln-0999900099999');
  });
});

describe('BFC-R1 preservation: an 850 PO (EDI-R4.1)', () => {
  it('BFC-R1: an 850 is kind 850 with the PO number and no events (EDI-R4.1)', () => {
    const body = ['ST*850*0001', 'BEG*00*SA*PO-T9**20261126', 'PO1*1*10*CA***UP*099990004120', 'CTT*1', 'SE*5*0001'];
    const text = [
      'ISA*00*          *00*          *ZZ*NORTHGATEDC    *ZZ*HOLLOWCREEK    *261126*0715*U*00401*000000500*0*T*>',
      'GS*PO*NORTHGATEDC*HOLLOWCREEK*20261126*0715*500*X*004010',
      ...body,
      'GE*1*500',
      'IEA*1*000000500',
    ]
      .map((s) => `${s}~`)
      .join('\n');
    const doc = parseX12(text);
    expect(doc.ok && doc.value.kind).toBe('850');
    if (doc.ok && doc.value.kind === '850') expect(doc.value.po.poNumber).toBe('PO-T9');
    expect(draftAck997(text, doc, [], new Date('2026-11-30T07:16:59Z'))).toMatchObject({ ok: true });
  });
});
