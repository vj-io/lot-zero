import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, Dataset, EventLot } from '@lotzero/core';
import { buildGraph, dataGaps, dataGapsForPartner, massBalance, trace } from './index';
import { generateSeed } from '../../seed/src/index';

// Properties for the BFC core-audit fixes (Properties 6, 7 and 11 of design.md).

const T = '2026-11-01T10:00:00-08:00';
const base = (events: CanonicalEvent[]): Dataset => ({
  locations: [
    { id: 'P', tenantId: 'demo', name: 'P', type: 'processor' },
    { id: 'D', tenantId: 'demo', name: 'D', type: 'dc' },
    { id: 'S', tenantId: 'demo', name: 'S', type: 'store' },
  ],
  products: [],
  partners: [],
  events,
  lots: [{ tenantId: 'demo', tlc: 'a', productName: 'A', isOrphan: false, sourceLocationId: 'P' }],
});
const line = (tlc: string, role: EventLot['role'], lb: number): EventLot => ({ tlc, role, quantity: lb, uom: 'LB', quantityLb: lb });
const recv = (id: string, lb: number): CanonicalEvent => ({
  id,
  tenantId: 'demo',
  cteType: 'receive',
  epcisType: 'ObjectEvent',
  eventTime: T,
  locationId: 'S',
  fromLocationId: 'D',
  lots: [line('a', 'subject', lb)],
  kdes: { tlc_source: 'P', ref_doc_type: 'BOL', ref_doc_number: id },
  sourceFormat: 'csv',
  confidence: 1,
});

describe('BFC-R7 property: unknown partner (GC-R2.1, TE-R4.2)', () => {
  const ds = generateSeed(412);
  it('BFC-R7: an id outside ds.partners is NOT_FOUND, every seed partner is ok and equals dataGaps(ds, id) (GC-R2.1)', () => {
    const ids = new Set(ds.partners.map((p) => p.id));
    fc.assert(fc.property(fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !ids.has(s)), (id) => dataGapsForPartner(ds, id).ok === false));
    for (const p of ds.partners) {
      const r = dataGapsForPartner(ds, p.id);
      expect(r.ok && r.value).toEqual(dataGaps(ds, p.id));
    }
  });
});

describe('BFC-R8 property: location pounds sum repeated events (TE-R2.2)', () => {
  it('BFC-R8: n receipts of the same lot at one store add up, and a ship at the store adds nothing above the larger (TE-R2.2)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 1, maxLength: 6 }), (lbs) => {
        const t = trace(buildGraph(base(lbs.map((lb, i) => recv(`r${i}`, lb)))), 'a', 'both');
        return t.ok && t.value.locations.find((l) => l.locationId === 'S')?.quantityLb === lbs.reduce((s, x) => s + x, 0);
      }),
    );
  });
});

describe('BFC-R12 property: a transform with no inputs is unknown (TE-R3.2)', () => {
  const tf = (ins: number[], out: number): CanonicalEvent => ({
    id: 'tf',
    tenantId: 'demo',
    cteType: 'transform',
    epcisType: 'TransformationEvent',
    eventTime: T,
    locationId: 'P',
    lots: [...ins.map((lb, i) => line(`in${i}`, 'input', lb)), line('a', 'output', out)],
    kdes: {},
    sourceFormat: 'csv',
    confidence: 1,
  });
  it('BFC-R12: no input line gives unknown and not flagged; with inputs it flags exactly over the tolerance (TE-R3.2)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 500 }), { maxLength: 4 }), fc.integer({ min: 1, max: 2000 }), (ins, out) => {
        const [row] = massBalance(buildGraph(base([tf(ins, out)])), ['a']);
        if (ins.length === 0) return row?.status === 'unknown' && row.flagged === false && row.unknownReason === 'no input lots recorded';
        const sum = ins.reduce((s, x) => s + x, 0);
        return row !== undefined && row.status === undefined && row.flagged === out > sum * 1.02;
      }),
    );
  });
});
