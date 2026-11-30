import type { Location, Lot, Product } from '@lotzero/core';
import { asnToEvents, draftAck997, parseX12, type AsnContext, type AsnEvents } from '../index';

// Test-only helpers for the BFC core-audit tests: build an 856 from body segments and map it.

export const PLANT_GLN = '0999900000017';
export const DC_GLN = '0999900000031';
const T = 'demo';
const loc = (id: string, name: string, type: Location['type'], gln: string): Location => ({ id, tenantId: T, name, type, gln });
export const locations: Location[] = [loc('loc-hollow-creek-plant-1', 'Hollow Creek Plant 1', 'processor', PLANT_GLN), loc('loc-northgate-dc', 'Northgate DC', 'dc', DC_GLN)];
export const products: Product[] = [
  { sku: 'CSK', name: 'Caesar Kit 12 oz', kind: 'finished', caseWeightLb: 9, gtin: '00099990004120' },
  { sku: 'GDK', name: 'Garden Kit 10 oz', kind: 'finished', caseWeightLb: 7.5, gtin: '00099990004137' },
  { sku: 'SRM', name: 'Shredded Romaine 2 lb', kind: 'finished', caseWeightLb: 12, gtin: '00099990004144' },
];
export const lots: Lot[] = [{ tenantId: T, tlc: 'TLC-CSK-0931', sku: 'CSK', productName: 'Caesar Kit 12 oz', isOrphan: false, sourceLocationId: 'loc-hollow-creek-plant-1' }];

export const SHIP_FROM_PLANT = 'N1*SF*HOLLOW CREEK PLANT 1*UL*0999900000017';
export const SHIP_FROM_DC = 'N1*SF*NORTHGATE DC*UL*0999900000031';
export const SHIP_TO_DC = 'N1*ST*NORTHGATE DC*UL*0999900000031';
export const SHIP_TO_STORE = 'N1*ST*UNKNOWN STORE*UL*0999900099999';
export const item = (hl: number, parent: number, qty: number, lot?: string | string[], uom = 'CA'): string[] => [
  `HL*${hl}*${parent}*I`,
  'LIN*1*UP*099990004120',
  `SN1*1*${qty}*${uom}`,
  ...(lot === undefined ? [] : (Array.isArray(lot) ? lot : [lot]).map((l) => `REF*LT*${l}`)),
];

export interface EdiOpts {
  sender?: string;
  isa13?: string;
  bsn02?: string;
  shipFrom?: string;
  shipTo?: string;
  /** segments after the order loop's PRF, e.g. items and pack loops */
  loops: string[][];
}

export function edi(o: EdiOpts): string {
  const sender = (o.sender ?? 'HOLLOWCREEK').padEnd(15);
  const isa13 = o.isa13 ?? '000000412';
  const body = [
    'ST*856*0001',
    `BSN*00*${o.bsn02 ?? 'ASN-T1'}*20261126*0715`,
    'HL*1**S',
    'DTM*011*20261126*0715',
    o.shipFrom ?? SHIP_FROM_PLANT,
    o.shipTo ?? SHIP_TO_DC,
    'HL*2*1*O',
    'PRF*PO-T1',
    ...o.loops.flat(),
    `CTT*${o.loops.length + 2}`,
  ];
  const se = `SE*${body.length + 1}*0001`;
  return [
    `ISA*00*          *00*          *ZZ*${sender}*ZZ*NORTHGATEDC    *261126*0715*U*00401*${isa13}*0*T*>`,
    'GS*SH*HOLLOWCREEK*NORTHGATEDC*20261126*0715*412*X*004010',
    ...body,
    se,
    'GE*1*412',
    `IEA*1*${isa13}`,
  ]
    .map((s) => `${s}~`)
    .join('\n');
}

export const ctx = (extra: Partial<AsnContext> = {}): AsnContext => ({ tenantId: 'sess_t', fileName: 'x.edi', locations, products, ...extra });

export function map(text: string, c: AsnContext = ctx()): { mapped: AsnEvents; parseWarnings: string[] } {
  const doc = parseX12(text);
  if (!doc.ok || doc.value.kind !== '856') throw new Error(`parse failed: ${JSON.stringify(doc)}`);
  return { mapped: asnToEvents(doc.value.asn, c), parseWarnings: doc.value.warnings.map((w) => `${w.code}:${w.message}`) };
}

export function ackStatus(text: string, c: AsnContext = ctx()): string {
  const doc = parseX12(text);
  const mapped = doc.ok && doc.value.kind === '856' ? asnToEvents(doc.value.asn, c) : undefined;
  const r = draftAck997(text, doc, mapped?.warnings ?? [], new Date('2026-11-30T07:16:59Z'));
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value.status;
}
