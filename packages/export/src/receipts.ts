// Shipment matching for Hold Lists and scope shrink (BFR-R1 · RA-R2.2, RA-R2.3, FX-R6).
// A receive matches a ship of the same lot to the same location when ship-from and reference document number
// agree; pairs are made one-to-one in time order. Every receive is counted, and every ship no receive matches.
import type { CanonicalEvent, EventLot } from '@lotzero/core';
import { cmp } from './rows';

export interface CountedLine {
  event: CanonicalEvent;
  line: EventLot;
  /** index of the line within event.lots */
  index: number;
  via: 'receive' | 'ship';
  /** the location the lot arrived at: the receive's location or the ship's destination */
  target: string;
}

const order = (a: CountedLine, b: CountedLine): number =>
  Date.parse(a.event.eventTime) - Date.parse(b.event.eventTime) || cmp(a.event.id, b.event.id) || a.index - b.index;

/**
 * The lines to count for lots arriving at target locations (BFR-R1, D1 and D2). Pure; never throws.
 * Key: (TLC, target, ship-from, trimmed reference document number). Units are not part of the key.
 * Output is sorted by event time, then event id, then line index.
 */
export function countedLines(events: readonly CanonicalEvent[], isTarget: (locationId: string) => boolean, isLot: (tlc: string) => boolean): CountedLine[] {
  const groups = new Map<string, { receive: CountedLine[]; ship: CountedLine[] }>();
  for (const event of events) {
    let via: 'receive' | 'ship';
    let target: string;
    let from: string;
    if (event.cteType === 'receive') {
      via = 'receive';
      target = event.locationId;
      from = event.fromLocationId ?? '';
    } else if (event.cteType === 'ship' && event.toLocationId !== undefined) {
      via = 'ship';
      target = event.toLocationId;
      from = event.fromLocationId ?? event.locationId;
    } else continue;
    if (!isTarget(target)) continue;
    const ref = event.kdes.ref_doc_number?.trim() ?? '';
    event.lots.forEach((line, index) => {
      if (!isLot(line.tlc)) return;
      const key = JSON.stringify([line.tlc, target, from, ref]);
      const g = groups.get(key) ?? { receive: [], ship: [] };
      groups.set(key, g);
      g[via].push({ event, line, index, via, target });
    });
  }
  const out: CountedLine[] = [];
  for (const g of groups.values()) {
    g.ship.sort(order);
    out.push(...g.receive, ...g.ship.slice(Math.min(g.ship.length, g.receive.length)));
  }
  return out.sort(order);
}
