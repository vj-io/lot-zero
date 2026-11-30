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
 * keeping quantityLb), unknown pounds (some quantityLb deleted) and partial receipts (BFR-R1: some ships copied as
 * a second shipment with its own reference number and no receive). Each receive first takes the reference number
 * of the ship it answers (the nearest earlier ship of the same lot, ship-from and destination), as in the seed, so
 * ship + receive pairs match on (TLC, ship-from, reference document number). `pick` selects the root lot.
 */
export const arbHoldDataset: fc.Arbitrary<{ ds: Dataset; pick: number }> = fc
  .tuple(
    fc.oneof(arbSupplyDag, arbSupplyGraphWithRework),
    fc.record({ dc: fc.nat(255), drop: fc.nat(255), ca: fc.nat(255), noLb: fc.nat(255), dup: fc.nat(255) }),
    fc.nat(),
  )
  .map(([base, m, pick]) => {
    let procs = 0;
    const locations = base.locations.map((l) => (l.type === 'processor' && bit(m.dc, procs++) ? { ...l, type: 'dc' as const } : l));
    const aligned = alignRefs(base.events);
    let receives = 0;
    let ships = 0;
    let lines = 0;
    const events: CanonicalEvent[] = [];
    const mutateLines = (e: CanonicalEvent): CanonicalEvent => ({
      ...e,
      lots: e.lots.map((l): EventLot => {
        const i = lines++;
        let out = l;
        if (bit(m.ca, i) && bit(m.ca, i + 5)) out = { ...out, uom: 'CA' };
        if (bit(m.noLb, i) && bit(m.noLb, i + 3)) {
          const { quantityLb: _dropped, ...rest } = out;
          out = rest;
        }
        return out;
      }),
    });
    for (const e of aligned) {
      if (e.cteType === 'receive' && bit(m.drop, receives++) && bit(m.drop, receives + 3)) continue;
      events.push(mutateLines(e));
      if (e.cteType === 'ship' && bit(m.dup, ships++) && bit(m.dup, ships + 2)) {
        events.push(mutateLines({ ...e, id: `${e.id}-dup`, kdes: { ...e.kdes, ref_doc_number: `${e.kdes.ref_doc_number ?? ''}-B` } }));
      }
    }
    return { ds: { ...base, locations, events }, pick };
  });

/** Copy each receive's reference number from the nearest earlier unused ship of the same first lot, ship-from and destination. */
function alignRefs(events: readonly CanonicalEvent[]): CanonicalEvent[] {
  const used = new Set<number>();
  return events.map((e, i) => {
    if (e.cteType !== 'receive') return e;
    const tlc = e.lots[0]?.tlc;
    for (let j = i - 1; j >= 0; j--) {
      const s = events[j];
      if (s === undefined || used.has(j) || s.cteType !== 'ship') continue;
      if (s.toLocationId !== e.locationId || (s.fromLocationId ?? s.locationId) !== e.fromLocationId || s.lots[0]?.tlc !== tlc) continue;
      used.add(j);
      const ref = s.kdes.ref_doc_number;
      return ref === undefined ? e : { ...e, kdes: { ...e.kdes, ref_doc_number: ref } };
    }
    return e;
  });
}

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

/**
 * The pre-fix rule (per (location, TLC): receives when there are any, else ships), kept only for the BFR-R1
 * preservation property on cases with no partial receipt. Lists and lines in Assumption 6 order.
 */
export function refHoldsLegacy(t: Pick<TraceResult, 'lots' | 'locations'>, ds: Dataset): RefList[] {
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

/** A line of an event, as counted by the reference pairing. */
export interface RefLine {
  event: CanonicalEvent;
  line: EventLot;
  via: 'receive' | 'ship';
}
export interface RefPairing {
  receives: RefLine[];
  /** ships of the lot to the location that no receive matched */
  unmatched: RefLine[];
  /** true when the location has a receive of the lot and also an unmatched ship of it */
  partial: boolean;
}

/**
 * Reference pairing of D1/D2 with plain nested loops, independent of receipts.ts and holds.ts: for one location
 * and lot, each receive (in time-then-id order) takes the earliest unpaired ship with the same ship-from and
 * trimmed reference document number.
 */
export function refPairing(ds: Dataset, locationId: string, tlc: string): RefPairing {
  const receives: RefLine[] = [];
  const ships: RefLine[] = [];
  for (const e of [...ds.events].sort(before)) {
    for (const line of e.lots) {
      if (line.tlc !== tlc) continue;
      if (e.cteType === 'receive' && e.locationId === locationId) receives.push({ event: e, line, via: 'receive' });
      if (e.cteType === 'ship' && e.toLocationId === locationId) ships.push({ event: e, line, via: 'ship' });
    }
  }
  const ref = (e: CanonicalEvent): string => (e.kdes.ref_doc_number ?? '').trim();
  const paired: boolean[] = ships.map(() => false);
  for (const r of receives) {
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s === undefined || paired[i]) continue;
      if ((s.event.fromLocationId ?? s.event.locationId) !== (r.event.fromLocationId ?? '') || ref(s.event) !== ref(r.event)) continue;
      paired[i] = true;
      break;
    }
  }
  const unmatched = ships.filter((_, i) => !paired[i]);
  return { receives, unmatched, partial: receives.length > 0 && unmatched.length > 0 };
}

/** Naive reference of Assumptions 1 to 7 with the per-shipment rule (BFR-R1), plain loops, independent of holds.ts. */
export function refHolds(t: Pick<TraceResult, 'lots' | 'locations'>, ds: Dataset): RefList[] {
  const lots = t.lots.filter((l) => l.side !== 'back');
  const seen = new Set<string>();
  const lists: RefList[] = [];
  const name = (id: string | undefined): string => (id === undefined ? '' : (ds.locations.find((x) => x.id === id)?.name ?? id));
  for (const loc of t.locations) {
    if (loc.side === 'back' || (loc.type !== 'dc' && loc.type !== 'store') || seen.has(loc.locationId)) continue;
    seen.add(loc.locationId);
    const lines: HoldLine[] = [];
    for (const lot of lots) {
      const p = refPairing(ds, loc.locationId, lot.tlc);
      const counted = [...p.receives, ...p.unmatched];
      const uoms: string[] = [];
      for (const c of counted) if (!uoms.includes(c.line.uom)) uoms.push(c.line.uom);
      for (const uom of uoms) {
        const mine = counted.filter((c) => c.line.uom === uom);
        const evs: CanonicalEvent[] = [];
        for (const c of mine) if (!evs.some((e) => e.id === c.event.id)) evs.push(c.event);
        evs.sort(before);
        let quantity = 0;
        let lb = 0;
        let unknown = false;
        for (const c of mine) {
          quantity += c.line.quantity;
          if (c.line.quantityLb === undefined) unknown = true;
          else lb += c.line.quantityLb;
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
        const hasReceive = mine.some((c) => c.via === 'receive');
        const hasShip = mine.some((c) => c.via === 'ship');
        lines.push({
          tlc: lot.tlc,
          product: lot.productName,
          quantity,
          uom,
          lb: unknown ? null : roundLb(lb),
          receivedAt: first.eventTime,
          shipFrom: distinct((e) => name(e.fromLocationId)),
          refDocType: distinct((e) => e.kdes.ref_doc_type ?? ''),
          refDocNumber: distinct((e) => e.kdes.ref_doc_number ?? ''),
          via: hasReceive && hasShip ? 'receive_and_ship' : hasShip ? 'ship' : 'receive',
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
