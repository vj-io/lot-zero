import { parseX12, type Delimiters, type X12Document } from '../index';

// Test-only builders for the mutation-sweep properties (docs/PBT_FINDINGS.md, 2026-11-30 sweep).
// Every document uses `*`, `>`, `~`. Segments are plain strings so a property can damage exactly one of them.

export const D: Delimiters = { element: '*', component: '>', segment: '~' };
/** index of the first segment of a transaction set body in a single-group, single-set document: ISA 0, GS 1, ST 2 */
export const IN = 3;

export const isa = (sender = 'HOLLOWCREEK', ctl = '000000412'): string =>
  `ISA*00*          *00*          *ZZ*${sender.padEnd(15)}*ZZ*${'NORTHGATEDC'.padEnd(15)}*261126*0715*U*00401*${ctl}*0*T*>`;
export const tx = (inner: string[], set = '856', st02 = '0001'): string[] => [`ST*${set}*${st02}`, ...inner, `SE*${inner.length + 2}*${st02}`];
export const group = (txs: string[][], gs06 = '412'): string[] => [`GS*SH*HOLLOWCREEK*NORTHGATEDC*20261126*0715*${gs06}*X*004010`, ...txs.flat(), `GE*${txs.length}*${gs06}`];
export const interchange = (groups: string[][], o: { sender?: string; ctl?: string } = {}): string[] => [
  isa(o.sender, o.ctl),
  ...groups.flat(),
  `IEA*${groups.length}*${o.ctl ?? '000000412'}`,
];
export const text = (segs: string[], sep = '\n'): string => segs.map((s) => `${s}~`).join(sep) + sep;

/** append a CTT whose count is the number of HL segments */
export const withCtt = (inner: string[]): string[] => [...inner, `CTT*${inner.filter((s) => s.startsWith('HL*')).length}`];

/** one shipment, one order, one item; the comment gives each segment's position in the body */
export const BASE_856 = [
  'BSN*00*ASN-1*20261126*0715', // 0
  'HL*1**S', // 1
  'TD5*B*2**M*CARRIER1', // 2
  'REF*BM*BOL1', // 3
  'DTM*011*20261125*0630', // 4
  'N1*SF*FROM CO*UL*0999900000017', // 5
  'N3*1 ROAD', // 6
  'N4*TOWN*CA*95000', // 7
  'N1*ST*TO DC*UL*0999900000031', // 8
  'HL*2*1*O', // 9
  'PRF*PO-1', // 10
  'HL*3*2*I', // 11
  'LIN*1*UP*099990004120', // 12
  'SN1*1*5*CA', // 13
  'PID*F****A DESC', // 14
  'REF*LT*TLC-A', // 15
] as const;
export const base856 = (): string[] => withCtt([...BASE_856]);
export const BASE_850 = ['BEG*00*SA*PO-9**20261126', 'PO1*1*10*CA***UP*099990004120', 'PID*F****DESC1', 'CTT*1'] as const;

export const doc = (inner: string[], set = '856'): string[] => interchange([group([tx(inner, set)])]);
export const parse = (segs: string[]) => parseX12(text(segs));

export function asOk(r: ReturnType<typeof parseX12>): X12Document {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r.error)}`);
  return r.value;
}
export function as856(r: ReturnType<typeof parseX12>) {
  const v = asOk(r);
  if (v.kind !== '856') throw new Error('expected an 856');
  return v;
}
export function as850(r: ReturnType<typeof parseX12>) {
  const v = asOk(r);
  if (v.kind !== '850') throw new Error('expected an 850');
  return v;
}
/** an Asn856 without the provenance that moves when a segment is inserted */
export function core856(a: ReturnType<typeof as856>['asn']) {
  const { unknownSegments: _u, ...rest } = a;
  return { ...rest, orders: a.orders.map((o) => ({ ...o, items: o.items.map(({ srcIndex: _s, ...it }) => it) })) };
}
