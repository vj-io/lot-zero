// Data gaps the Tracer agent names (GC-8 list_data_gaps): orphan lots, missing KDEs, receives with no
// matching ship, receives at a cooler with no cool record (missing_cte), lots with no upstream events,
// mass-balance flags, and transforms whose mass balance could not be checked (mass_balance_unknown).
import { err, ok, type CanonicalEvent, type CteType, type DataGap, type Dataset, type Lot, type Result, type TradingPartner } from '@lotzero/core';
import { buildGraph, DEFAULT_TOLERANCE, massBalanceRow, type TraceError } from './index';
import { cteLabel, formatDay, formatLb } from './text';

/**
 * KDE keys each CTE needs (.kiro/steering/fsma204-glossary.md "KDEs we store, by CTE"). Product, quantity,
 * UOM, event location and the ship/receive/transform date are carried by the event itself (lots,
 * locationId, eventTime), so only the keys below are looked up in `kdes`.
 */
export const REQUIRED_KDES: Record<CteType, readonly string[]> = {
  harvest: ['harvest_date', 'field_name'],
  cool: ['cooling_date', 'harvest_location'],
  initial_pack: ['pack_date', 'tlc_source'],
  ship: ['tlc_source', 'ref_doc_type', 'ref_doc_number'],
  receive: ['tlc_source', 'ref_doc_type', 'ref_doc_number'],
  transform: ['tlc_source', 'ref_doc_type', 'ref_doc_number'],
};

/** KDE that names the supplier of a transform input with no location, e.g. `supplier:TLC-CAR-0001`. */
export const supplierKde = (tlc: string) => `supplier:${tlc}`;

/**
 * Data gaps of the dataset, optionally only those of one trading partner. An unknown partner id gives `[]`, the same as a
 * partner with no gaps: a caller that takes a partner id from a user must use `dataGapsForPartner`, which tells the two apart.
 */
export function dataGaps(ds: Dataset, partnerId?: string): DataGap[] {
  const r = gapsOf(ds, partnerId);
  return r.ok ? r.value : [];
}

/** The gaps of one trading partner; an id that is not in `ds.partners` is `NOT_FOUND`, never an empty list (BFC-R7 · GC-R2.1, TE-R4.2). */
export function dataGapsForPartner(ds: Dataset, partnerId: string): Result<DataGap[], TraceError> {
  return gapsOf(ds, partnerId);
}

function gapsOf(ds: Dataset, partnerId?: string): Result<DataGap[], TraceError> {
  const g = buildGraph(ds);
  const partnerAt = new Map<string, TradingPartner>();
  for (const p of ds.partners) if (p.locationId) partnerAt.set(p.locationId, p);
  const name = new Map(g.dataset.locations.map((l) => [l.id, l.name]));
  const where = (id: string | undefined) => (id ? (name.get(id) ?? id) : 'an unknown location');
  const partnerOfLot = (lot: Lot, evs: CanonicalEvent[]): TradingPartner | undefined => {
    if (lot.sourceLocationId) {
      const p = partnerAt.get(lot.sourceLocationId);
      if (p) return p;
    }
    for (const e of evs) {
      const v = e.kdes[supplierKde(lot.tlc)];
      const p = v && ds.partners.find((x) => x.id === v || x.name === v);
      if (p) return p;
    }
    return undefined;
  };
  const pid = (p: TradingPartner | undefined) => (p ? { partnerId: p.id } : {});
  const productOf = new Map(g.dataset.lots.map((l) => [l.tlc, l.productName]));
  /**
   * A record in words, for a sentence: "Receiving of Garden Kit 10 oz (TLC-GDK-0999) at Lantern Market #23 on 27 Nov 2026".
   * The record id stays in the gap's eventId (shown as a detail), never in the sentence (BFS-R6 / 2.14).
   */
  const describe = (e: CanonicalEvent): string => {
    const tlc = e.lots[0]?.tlc;
    const product = tlc === undefined ? undefined : productOf.get(tlc);
    const what = tlc === undefined ? '' : ` of ${product && product !== tlc ? `${product} (${tlc})` : tlc}`;
    return `${cteLabel(e.cteType)}${what} at ${where(e.locationId)} on ${formatDay(e.eventTime)}`;
  };
  const gaps: DataGap[] = [];

  for (const lot of g.lots.values()) {
    if (!lot.isOrphan) continue;
    const evs = g.eventsByTlc.get(lot.tlc) ?? [];
    const first = evs[0];
    gaps.push({
      kind: 'orphan_lot',
      tlc: lot.tlc,
      ...(first ? { eventId: first.id, locationId: first.locationId } : {}),
      ...pid(first ? partnerAt.get(first.locationId) : undefined),
      message: `${lot.tlc} is an orphan lot: referenced by ${evs.length} event(s)${first ? ` (first at ${where(first.locationId)})` : ''} with no known origin`,
    });
  }

  for (const e of ds.events) {
    const missing = REQUIRED_KDES[e.cteType].filter((k) => !e.kdes[k]?.trim());
    if (e.cteType === 'ship' || e.cteType === 'receive') {
      if (!e.fromLocationId) missing.push('ship_from');
      if (!e.toLocationId) missing.push('ship_to');
    }
    if (missing.length === 0) continue;
    gaps.push({
      kind: 'missing_kde',
      eventId: e.id,
      locationId: e.locationId,
      ...(e.lots[0] ? { tlc: e.lots[0].tlc } : {}),
      ...pid(partnerAt.get(e.locationId)),
      message: `${describe(e)} is missing ${missing.join(', ')}`,
    });
  }

  // a receive whose ship record never arrived (e.g. a cooler that only faxes its BOLs)
  const shipped = new Set<string>();
  for (const e of ds.events) if (e.cteType === 'ship') for (const l of e.lots) shipped.add(`${l.tlc}\u0000${e.fromLocationId}\u0000${e.toLocationId}`);
  for (const e of ds.events) {
    if (e.cteType !== 'receive' || !e.fromLocationId || !e.toLocationId) continue;
    for (const l of e.lots) {
      if (shipped.has(`${l.tlc}\u0000${e.fromLocationId}\u0000${e.toLocationId}`)) continue;
      gaps.push({
        kind: 'missing_ship',
        tlc: l.tlc,
        eventId: e.id,
        locationId: e.fromLocationId,
        ...pid(partnerAt.get(e.fromLocationId)),
        message: `${where(e.toLocationId)} received ${l.tlc} from ${where(e.fromLocationId)}, but no ship record from ${where(e.fromLocationId)} exists`,
      });
    }
  }

  // a lot received at a cooler with no cool record for it there (BFA-R4, TE-R4)
  const cooled = new Set<string>();
  for (const e of ds.events) if (e.cteType === 'cool') for (const l of e.lots) cooled.add(`${l.tlc}\u0000${e.locationId}`);
  const typeOf = new Map(g.dataset.locations.map((l) => [l.id, l.type]));
  for (const e of ds.events) {
    if (e.cteType !== 'receive' || typeOf.get(e.locationId) !== 'cooler') continue;
    for (const tlc of new Set(e.lots.map((l) => l.tlc))) {
      if (cooled.has(`${tlc}\u0000${e.locationId}`)) continue;
      gaps.push({
        kind: 'missing_cte',
        tlc,
        eventId: e.id,
        locationId: e.locationId,
        ...pid(partnerAt.get(e.locationId)),
        // ends with a period: the workspace adds "Add the cooling record" after it (BFS-R6 / 2.15)
        message: `${where(e.locationId)} received ${tlc} on ${formatDay(e.eventTime)}, but no cool record for it at ${where(e.locationId)} exists.`,
      });
    }
  }

  // lots only ever seen as a transform input: nothing records where they came from
  for (const lot of g.lots.values()) {
    if (lot.isOrphan) continue;
    const evs = g.eventsByTlc.get(lot.tlc) ?? [];
    if (evs.some((e) => e.lots.some((l) => l.tlc === lot.tlc && l.role !== 'input'))) continue;
    const p = partnerOfLot(lot, evs);
    gaps.push({
      kind: 'no_upstream_events',
      tlc: lot.tlc,
      ...pid(p),
      ...(lot.sourceLocationId ? { locationId: lot.sourceLocationId } : {}),
      message: `${lot.tlc} (${lot.productName}) has no harvest, cooling, packing, shipping or receiving records${p ? ` from supplier ${p.name}` : ''}`,
    });
  }

  for (const e of ds.events) {
    if (e.cteType !== 'transform') continue;
    const row = massBalanceRow(e, DEFAULT_TOLERANCE);
    if (row.status === 'unknown') {
      const tlcs = row.unknownLbTlcs ?? [];
      gaps.push({
        kind: 'mass_balance_unknown',
        eventId: e.id,
        locationId: e.locationId,
        ...(tlcs[0] !== undefined ? { tlc: tlcs[0] } : {}),
        ...pid(partnerAt.get(e.locationId)),
        message: `Mass balance of the transformation at ${where(e.locationId)} on ${formatDay(e.eventTime)} could not be checked: ${row.unknownReason ?? `no pounds for ${tlcs.join(', ')}`}`,
      });
      continue;
    }
    if (!row.flagged) continue;
    gaps.push({
      kind: 'mass_balance',
      eventId: e.id,
      locationId: e.locationId,
      ...pid(partnerAt.get(e.locationId)),
      message: `The transformation at ${where(e.locationId)} on ${formatDay(e.eventTime)} produced ${formatLb(row.outputLb)} from ${formatLb(row.inputLb)} of inputs (over the ${DEFAULT_TOLERANCE * 100}% tolerance)`,
    });
  }

  if (partnerId === undefined) return ok(gaps);
  const partner = ds.partners.find((p) => p.id === partnerId);
  if (!partner) return err({ code: 'NOT_FOUND', message: `No trading partner ${partnerId}` });
  const partnerLots = new Set<string>();
  for (const lot of g.lots.values()) if (partnerOfLot(lot, g.eventsByTlc.get(lot.tlc) ?? []) === partner) partnerLots.add(lot.tlc);
  return ok(
    gaps.filter(
      (gap) =>
        gap.partnerId === partner.id ||
        (partner.locationId !== undefined && gap.locationId === partner.locationId) ||
        (gap.tlc !== undefined && partnerLots.has(gap.tlc)),
    ),
  );
}
