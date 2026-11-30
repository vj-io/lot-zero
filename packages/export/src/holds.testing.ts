// Test-only helpers for the Hold Lists properties (RA-R9.1). Imported by tests only; not exported from index.ts.
import fc from 'fast-check';
import { roundLb } from '@lotzero/core';
import type { CanonicalEvent, Dataset, EventLot, HoldLine, TraceResult } from '@lotzero/core';
import { buildGraph, trace } from '@lotzero/trace';
import { arbSupplyDag, arbSupplyGraphWithRework } from '@lotzero/trace/testing';

const bit = (mask: number, i: number): boolean => ((mask >> (i % 8)) & 1) === 1;

/**
 * fc.oneof(arbSupplyDag, arbSupplyGraphWithRework) with mutations that exercise what the base generators never
 * make: DCs (some processors retyped), ship-only receipts (some receives dropped), mixed units (some lines in CA
 * keeping quantityLb) and unknown pounds (some quantityLb deleted). `pick` selects the root lot.
 */
export const arbHoldDataset: fc.Arbitrary<{ ds: Dataset; pick: number }> = fc
  .tuple(
    fc.oneof(arbSupplyDag, arbSupplyGraphWithRework),
    fc.record({ dc: fc.nat(255), drop: fc.nat(255), ca: fc.nat(255), noLb: fc.nat(255) }),
    fc.nat(),
  )
  .map(([base, m, pick]) => {
    let procs = 0;
    const locations = base.locations.map((l) => (l.type === 'processor' && bit(m.dc, procs++) ? { ...l, type: 'dc' as const } : l));
    let receives = 0;
    let lines = 0;
    const events: CanonicalEvent[] = [];
    for (const e of base.events) {
      if (e.cteType === 'receive' && bit(m.drop, receives++) && bit(m.drop, receives + 3)) continue;
      const lots = e.lots.map((l): EventLot => {
        const i = lines++;
        let out = l;
        if (bit(m.ca, i) && bit(m.ca, i + 5)) out = { ...out, uom: 'CA' };
        if (bit(m.noLb, i) && bit(m.noLb, i + 3)) {
          const { quantityLb: _dropped, ...rest } = out;
          out = rest;
        }
        return out;
      });
      events.push({ ...e, lots });
    }
    return { ds: { ...base, locations, events }, pick };
  });

/** A generated case: the dataset, a root TLC picked from its graph, and the engine's 'both' trace. */
export function caseOf(c: { ds: Dataset; pick: number }): { ds: Dataset; root: string; trace: Omit<TraceResult, 'durationMs'> } {
  const g = buildGraph(c.ds);
  const tlcs = [...g.lots.keys()];
  const root = tlcs[c.pick % tlcs.length] ?? '';
  const t = trace(g, root, 'both');
  if (!t.ok) throw new Error(t.error.message);
  return { ds: c.ds, root, trace: t.value };
}

export interface RefList {
  locationId: string;
  name: string;
  type: 'dc' | 'store';
  lines: HoldLine[];
}

const time = (e: CanonicalEvent): number => Date.parse(e.eventTime);
const before = (a: CanonicalEvent, b: CanonicalEvent): number => time(a) - time(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Naive reference of Assumptions 1 to 7 with plain loops, independent of holds.ts. Lists and lines in Assumption 6 order. */
export function refHolds(t: Pick<TraceResult, 'lots' | 'locations'>, ds: Dataset): RefList[] {
  const lots = t.lots.filter((l) => l.side !== 'back');
  const seen = new Set<string>();
  const lists: RefList[] = [];
  for (const loc of t.locations) {
    if (loc.side === 'back' || (loc.type !== 'dc' && loc.type !== 'store') || seen.has(loc.locationId)) continue;
    seen.add(loc.locationId);
    const lines: HoldLine[] = [];
    for (const lot of lots) {
      let counted = ds.events.filter((e) => e.cteType === 'receive' && e.locationId === loc.locationId && e.lots.some((l) => l.tlc === lot.tlc));
      let via: 'receive' | 'ship' = 'receive';
      if (counted.length === 0) {
        counted = ds.events.filter((e) => e.cteType === 'ship' && e.toLocationId === loc.locationId && e.lots.some((l) => l.tlc === lot.tlc));
        via = 'ship';
      }
      const uoms = new Set<string>();
      for (const e of counted) for (const l of e.lots) if (l.tlc === lot.tlc) uoms.add(l.uom);
      for (const uom of uoms) {
        const evs = counted.filter((e) => e.lots.some((l) => l.tlc === lot.tlc && l.uom === uom)).sort(before);
        let quantity = 0;
        let lb = 0;
        let unknown = false;
        for (const e of counted) {
          for (const l of e.lots) {
            if (l.tlc !== lot.tlc || l.uom !== uom) continue;
            quantity += l.quantity;
            if (l.quantityLb === undefined) unknown = true;
            else lb += l.quantityLb;
          }
        }
        const distinct = (f: (e: CanonicalEvent) => string): string => {
          const vals: string[] = [];
          for (const e of evs) {
            const v = f(e);
            if (v !== '' && !vals.includes(v)) vals.push(v);
          }
          return vals.join('; ');
        };
        const first = evs[0];
        if (first === undefined) continue;
        lines.push({
          tlc: lot.tlc,
          product: lot.productName,
          quantity,
          uom,
          lb: unknown ? null : roundLb(lb),
          receivedAt: first.eventTime,
          shipFrom: distinct((e) => (e.fromLocationId === undefined ? '' : (ds.locations.find((x) => x.id === e.fromLocationId)?.name ?? e.fromLocationId))),
          refDocType: distinct((e) => e.kdes.ref_doc_type ?? ''),
          refDocNumber: distinct((e) => e.kdes.ref_doc_number ?? ''),
          via,
          eventIds: evs.map((e) => e.id),
        });
      }
    }
    lines.sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt) || (a.tlc < b.tlc ? -1 : a.tlc > b.tlc ? 1 : 0) || (a.uom < b.uom ? -1 : a.uom > b.uom ? 1 : 0));
    lists.push({ locationId: loc.locationId, name: loc.name, type: loc.type, lines });
  }
  const rank = (x: RefList): number => (x.type === 'dc' ? 0 : 1);
  return lists.sort((a, b) => rank(a) - rank(b) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || (a.locationId < b.locationId ? -1 : a.locationId > b.locationId ? 1 : 0));
}
