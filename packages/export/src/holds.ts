// Hold Lists (RA-R1, RA-R2): one list per affected DC and store, naming the traced lots the site received.
// Scope comes only from the trace result (TE-R2); the dataset is read to count receipts and resolve names.
import { roundLb } from '@lotzero/core';
import type { CanonicalEvent, Dataset, EventLot, HoldLine, HoldList, HoldTotals, TraceResult } from '@lotzero/core';
import { lookup } from './lookup';
import { cmp } from './rows';

export const HOLD_HEADING = 'Hold and segregate — do not sell, ship or use';
export const NO_RECEIPT_NOTE = 'No receipt or inbound shipment of a traced lot was recorded at this location.';

const TYPE_RANK: Record<'dc' | 'store', number> = { dc: 0, store: 1 };

interface Entry {
  event: CanonicalEvent;
  line: EventLot;
}
interface Candidates {
  receive: Entry[];
  ship: Entry[];
}

const byTimeThenId = (a: CanonicalEvent, b: CanonicalEvent): number => Date.parse(a.eventTime) - Date.parse(b.eventTime) || cmp(a.id, b.id);

/** Distinct non-empty values, first occurrence order, joined by '; '. */
const joinDistinct = (values: readonly string[]): string => [...new Set(values.filter((v) => v !== ''))].join('; ');

/** Hold Lists of a trace (RA-R1, RA-R2). Pure; never throws on a valid Dataset. */
export function holdLists(trace: Pick<TraceResult, 'lots' | 'locations'>, ds: Dataset): HoldList[] {
  const lk = lookup(trace, ds);
  // 1. listable lots
  const listable = new Set(trace.lots.filter((l) => l.side === 'root' || l.side === 'forward').map((l) => l.tlc));
  // 2. Hold Locations, once each
  const hold = new Map<string, { name: string; type: 'dc' | 'store' }>();
  for (const t of trace.locations) {
    if (t.side !== 'root' && t.side !== 'forward') continue;
    if (t.type !== 'dc' && t.type !== 'store') continue;
    if (!hold.has(t.locationId)) hold.set(t.locationId, { name: t.name, type: t.type });
  }
  // 3. candidate receipts, one pass over the events
  const acc = new Map<string, Map<string, Candidates>>();
  for (const e of ds.events) {
    const via = e.cteType === 'receive' ? 'receive' : e.cteType === 'ship' ? 'ship' : undefined;
    const target = via === 'receive' ? e.locationId : via === 'ship' ? e.toLocationId : undefined;
    if (via === undefined || target === undefined || !hold.has(target)) continue;
    for (const line of e.lots) {
      if (!listable.has(line.tlc)) continue;
      const perLoc = acc.get(target) ?? new Map<string, Candidates>();
      acc.set(target, perLoc);
      const c = perLoc.get(line.tlc) ?? { receive: [], ship: [] };
      perLoc.set(line.tlc, c);
      c[via].push({ event: e, line });
    }
  }

  const shipFromName = (id: string | undefined): string => (id === undefined ? '' : (lk.location(id)?.name ?? id));

  const out: HoldList[] = [];
  for (const [locationId, h] of hold) {
    const lines: HoldLine[] = [];
    for (const [tlc, c] of acc.get(locationId) ?? []) {
      // 4. Counted Events: receives when there are any, else ships
      const via = c.receive.length > 0 ? 'receive' : 'ship';
      const counted = via === 'receive' ? c.receive : c.ship;
      // 5. one Hold Line per Unit of Measure
      const byUom = new Map<string, Entry[]>();
      for (const en of counted) byUom.set(en.line.uom, [...(byUom.get(en.line.uom) ?? []), en]);
      for (const [uom, entries] of byUom) {
        const events = [...new Map(entries.map((en) => [en.event.id, en.event])).values()].sort(byTimeThenId);
        const first = events[0];
        if (first === undefined) continue;
        const lbs = entries.map((en) => en.line.quantityLb);
        const known = lbs.filter((v): v is number => v !== undefined);
        lines.push({
          tlc,
          product: lk.product(tlc),
          quantity: entries.reduce((s, en) => s + en.line.quantity, 0),
          uom,
          lb: known.length === lbs.length ? roundLb(known.reduce((s, v) => s + v, 0)) : null,
          receivedAt: first.eventTime,
          shipFrom: joinDistinct(events.map((e) => shipFromName(e.fromLocationId))),
          refDocType: joinDistinct(events.map((e) => e.kdes.ref_doc_type ?? '')),
          refDocNumber: joinDistinct(events.map((e) => e.kdes.ref_doc_number ?? '')),
          via,
          eventIds: events.map((e) => e.id),
        });
      }
    }
    // 8. line order
    lines.sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt) || cmp(a.tlc, b.tlc) || cmp(a.uom, b.uom));
    const loc = lk.location(locationId);
    out.push({
      locationId,
      name: h.name,
      type: h.type,
      ...(loc?.gln ? { gln: loc.gln } : {}),
      ...(loc?.city ? { city: loc.city } : {}),
      lines,
      totals: totalsOf(lines),
      // 7. empty list
      ...(lines.length === 0 ? { note: NO_RECEIPT_NOTE } : {}),
    });
  }
  // 8. list order
  return out.sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || cmp(a.name, b.name) || cmp(a.locationId, b.locationId));
}

/** 6. Totals from the list's own lines (RA-R2.6). */
function totalsOf(lines: readonly HoldLine[]): HoldTotals {
  const qty = new Map<string, number>();
  for (const l of lines) qty.set(l.uom, (qty.get(l.uom) ?? 0) + l.quantity);
  return {
    lots: new Set(lines.map((l) => l.tlc)).size,
    quantityByUom: [...qty].sort(([a], [b]) => cmp(a, b)).map(([uom, quantity]) => ({ uom, quantity })),
    lb: roundLb(lines.reduce((s, l) => s + (l.lb ?? 0), 0)),
    lbComplete: lines.every((l) => l.lb !== null),
  };
}
