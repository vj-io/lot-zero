import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, Dataset, EventLot, Location, LocationType } from '@lotzero/core';
import { buildGraph, dataGaps, dataGapsForPartner, massBalance, trace } from './index';

// Bug-condition tests for the core audit (docs/kiro-evidence/15-fda-auditor-core-findings.md). Written before the fix.

const T = '2026-11-01T10:00:00-08:00';
const loc = (id: string, type: LocationType): Location => ({ id, tenantId: 'demo', name: `Name ${id}`, type });
const line = (tlc: string, role: EventLot['role'], lb: number): EventLot => ({ tlc, role, quantity: lb, uom: 'LB', quantityLb: lb });
const ev = (id: string, cteType: CanonicalEvent['cteType'], at: string, lots: EventLot[], extra: Partial<CanonicalEvent> = {}): CanonicalEvent => ({
  id,
  tenantId: 'demo',
  cteType,
  epcisType: cteType === 'transform' ? 'TransformationEvent' : 'ObjectEvent',
  eventTime: T,
  locationId: at,
  lots,
  kdes: { tlc_source: 'P', ref_doc_type: 'BOL', ref_doc_number: id },
  sourceFormat: 'csv',
  confidence: 1,
  ...extra,
});
const dataset = (events: CanonicalEvent[]): Dataset => ({
  locations: [loc('P', 'processor'), loc('D', 'dc'), loc('S', 'store')],
  products: [],
  partners: [{ id: 'tp-clean', tenantId: 'demo', name: 'Clean Partner', locationId: 'D' }],
  events,
  lots: [{ tenantId: 'demo', tlc: 'a', productName: 'A', isOrphan: false, sourceLocationId: 'P' }],
});
const storeLb = (ds: Dataset): number | undefined => {
  const t = trace(buildGraph(ds), 'a', 'both');
  return t.ok ? t.value.locations.find((l) => l.locationId === 'S')?.quantityLb : undefined;
};
const recv = (id: string, lb: number) => ev(id, 'receive', 'S', [line('a', 'subject', lb)], { fromLocationId: 'D' });

describe('BFC-R7: an unknown partner is an error, not an empty list (GC-R2.1, TE-R4.2)', () => {
  it('BFC-R7: dataGaps with an unknown partner id returns NOT_FOUND (GC-R2.1)', () => {
    const r = dataGapsForPartner(dataset([]), 'tp-nobody');
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});

describe('BFC-R8: location pounds sum repeated events of one CTE type (TE-R2.2)', () => {
  it('BFC-R8: the same 54 lb receipt recorded twice at one store is 108 lb (TE-R2.2)', () => {
    expect(storeLb(dataset([recv('r1', 54), recv('r2', 54)]))).toBe(108);
  });
  it('BFC-R8: one receive plus one ship of 54 lb at one location stays 54 lb (TE-R2.2)', () => {
    const ship = ev('s1', 'ship', 'S', [line('a', 'subject', 54)], { fromLocationId: 'S', toLocationId: 'D' });
    expect(storeLb(dataset([recv('r1', 54), ship]))).toBe(54);
  });
});

describe('BFC-R12: a transform with no inputs is unknown, not a gain (TE-R3.2)', () => {
  const noInputs = () => dataset([ev('t1', 'transform', 'P', [line('a', 'output', 500)])]);
  it('BFC-R12: massBalance reports unknown, not flagged, with a reason (TE-R3.2)', () => {
    const rows = massBalance(buildGraph(noInputs()), ['a']);
    expect(rows[0]).toMatchObject({ flagged: false, status: 'unknown', unknownReason: 'no input lots recorded' });
  });
  it('BFC-R12: dataGaps lists it as mass_balance_unknown and not as mass_balance (TE-R3.2)', () => {
    const kinds = dataGaps(noInputs()).map((g) => g.kind);
    expect(kinds).toContain('mass_balance_unknown');
    expect(kinds).not.toContain('mass_balance');
  });
});
