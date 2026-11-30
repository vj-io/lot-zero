// Scope shrink (FX-R6): pounds and stores of a lot-level recall versus a naive SKU/date-window recall.
import { err, ok, roundLb } from '@lotzero/core';
import type { CanonicalEvent, Result, ScopeResult } from '@lotzero/core';
import { forward, type LotGraph } from '@lotzero/trace';
import { cmp } from './rows';

const DAY_MS = 86_400_000;
/** Calendar day number of the event's own local date. */
const dayOf = (eventTime: string): number => Date.parse(`${eventTime.slice(0, 10)}T00:00:00Z`) / DAY_MS;
const lbOf = (e: CanonicalEvent, tlc: string): number => e.lots.reduce((s, l) => (l.tlc === tlc ? s + (l.quantityLb ?? 0) : s), 0);

/**
 * Lot level: finished lots F in forward(tlc) (tlc itself when finished) → stores that received any of them.
 * SKU level: every finished lot of a SKU in F whose production (transform output) date is within
 * ±windowDays of a production date of F, plus F itself → stores the same way. A store "received" a lot
 * through a `receive` at the store or a `ship` to it; pounds per (lot, store) come from the receives, or
 * from the ships when the store has no receive of that lot (so a ship + receive pair counts once).
 */
export function scopeShrink(g: LotGraph, tlc: string, windowDays = 3): Result<ScopeResult, { code: 'NOT_FOUND'; message: string }> {
  const fwd = forward(g, tlc);
  if (!fwd.ok) return err({ code: 'NOT_FOUND', message: fwd.error.message });
  const ds = g.dataset;
  const finishedSkus = new Set(ds.products.filter((p) => p.kind === 'finished').map((p) => p.sku));
  const finishedSku = (t: string): string | undefined => {
    const sku = g.lots.get(t)?.sku;
    return sku !== undefined && finishedSkus.has(sku) ? sku : undefined;
  };
  const stores = new Set(ds.locations.filter((l) => l.type === 'store').map((l) => l.id));
  const madeOn = new Map<string, number[]>();
  for (const e of ds.events) {
    if (e.cteType !== 'transform') continue;
    for (const l of e.lots) {
      if (l.role !== 'output') continue;
      const days = madeOn.get(l.tlc);
      if (days) days.push(dayOf(e.eventTime));
      else madeOn.set(l.tlc, [dayOf(e.eventTime)]);
    }
  }

  const lotLevel = [...fwd.value.lots.keys()].filter((t) => finishedSku(t) !== undefined);
  const skus = new Set(lotLevel.flatMap((t) => finishedSku(t) ?? []));
  const days = lotLevel.flatMap((t) => madeOn.get(t) ?? []);
  const skuLevel = new Set(lotLevel);
  for (const t of g.lots.keys()) {
    const s = finishedSku(t);
    if (s === undefined || !skus.has(s) || skuLevel.has(t)) continue;
    if ((madeOn.get(t) ?? []).some((d) => days.some((fd) => Math.abs(d - fd) <= windowDays))) skuLevel.add(t);
  }

  const side = (tlcs: Iterable<string>) => {
    const reached = new Set<string>();
    let lbs = 0;
    for (const t of tlcs) {
      const received = new Map<string, number>();
      const shipped = new Map<string, number>();
      for (const e of g.eventsByTlc.get(t) ?? []) {
        const store = e.cteType === 'receive' ? e.locationId : e.cteType === 'ship' ? e.toLocationId : undefined;
        if (store === undefined || !stores.has(store)) continue;
        reached.add(store);
        const m = e.cteType === 'receive' ? received : shipped;
        m.set(store, (m.get(store) ?? 0) + lbOf(e, t));
      }
      for (const s of new Set([...received.keys(), ...shipped.keys()])) lbs += received.get(s) ?? shipped.get(s) ?? 0;
    }
    const storeIds = [...reached].sort(cmp);
    return { lbs: roundLb(lbs), stores: storeIds.length, lots: [...tlcs].sort(cmp), storeIds };
  };
  const lot = side(lotLevel);
  const sku = side(skuLevel);
  return ok({
    tlc,
    windowDays,
    lotLevel: lot,
    skuLevel: sku,
    shrinkPct: sku.lbs === 0 ? 0 : (1 - lot.lbs / sku.lbs) * 100,
    skus: [...skus].sort(cmp),
  });
}
