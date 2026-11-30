// Deterministic trace engine (.kiro/specs/trace-engine). Pure functions over an in-memory LotGraph;
// the SQL functions in supabase/migrations/0001_init.sql implement the same walk (TE-R7).
import { err, ok, roundLb, SOURCE_FORMATS, TIER } from '@lotzero/core';
import type {
  CanonicalEvent,
  CteType,
  Dataset,
  EdgeProvenance,
  Lot,
  LotSummary,
  MapEdge,
  MapGraph,
  MapNode,
  MassBalanceRow,
  Result,
  SourceFormat,
  TraceDirection,
  TraceLocation,
  TraceLot,
  TraceResult,
  TraceSide,
} from '@lotzero/core';

export { dataGaps, dataGapsForPartner, REQUIRED_KDES } from './gaps';

export interface LotGraph {
  /** the input dataset, plus orphan lots created for TLCs that events reference without a lot record */
  dataset: Dataset;
  lots: Map<string, Lot>;
  /** child tlc -> parent tlcs (derived from transform events) */
  parents: Map<string, Set<string>>;
  /** parent tlc -> child tlcs */
  children: Map<string, Set<string>>;
  /** tlc -> events that touch it (each event once per tlc) */
  eventsByTlc: Map<string, CanonicalEvent[]>;
}
export type TraceError = { code: 'NOT_FOUND' | 'BAD_REQUEST'; message: string };
export interface Walk { lots: Map<string, number>; truncated: boolean }
/** A trace without timing or map data — what toMapGraph needs to colour the network. */
export type TraceCore = Omit<TraceResult, 'durationMs' | 'nodes' | 'edges'>;

export const MAX_DEPTH = 64;
export const DEFAULT_TOLERANCE = 0.02;
export const ORPHAN_PRODUCT_NAME = 'Unknown (orphan)';

const addTo = <K, V>(m: Map<K, Set<V>>, k: K, v: V) => {
  const s = m.get(k);
  if (s) s.add(v);
  else m.set(k, new Set([v]));
};

/** Lot genealogy: in a transform every input TLC is a parent of every output TLC (TE-R1, TE-R2). */
export function buildGraph(ds: Dataset): LotGraph {
  const lots = new Map<string, Lot>();
  for (const l of ds.lots) if (!lots.has(l.tlc)) lots.set(l.tlc, l);
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<string>>();
  const eventsByTlc = new Map<string, CanonicalEvent[]>();
  const orphans: Lot[] = [];
  for (const e of ds.events) {
    const seen = new Set<string>();
    for (const el of e.lots) {
      if (!lots.has(el.tlc)) {
        // TE-R4.1: an event references a TLC with no lot record
        const o: Lot = { tenantId: e.tenantId, tlc: el.tlc, productName: ORPHAN_PRODUCT_NAME, isOrphan: true };
        lots.set(el.tlc, o);
        orphans.push(o);
      }
      if (seen.has(el.tlc)) continue;
      seen.add(el.tlc);
      const list = eventsByTlc.get(el.tlc);
      if (list) list.push(e);
      else eventsByTlc.set(el.tlc, [e]);
    }
    if (e.cteType !== 'transform') continue;
    for (const i of e.lots) {
      if (i.role !== 'input') continue;
      for (const o of e.lots) {
        if (o.role !== 'output') continue;
        addTo(parents, o.tlc, i.tlc);
        addTo(children, i.tlc, o.tlc);
      }
    }
  }
  const dataset = orphans.length ? { ...ds, lots: [...ds.lots, ...orphans] } : ds;
  return { dataset, lots, parents, children, eventsByTlc };
}

/** BFS with a visited set (TE-R5.1) and a depth cap (TE-R5.2). The root is included at depth 0. */
function walk(g: LotGraph, adj: Map<string, Set<string>>, tlc: string, maxDepth: number): Result<Walk, TraceError> {
  if (!g.lots.has(tlc) && !g.eventsByTlc.has(tlc)) return err({ code: 'NOT_FOUND', message: `No lot or event references TLC ${tlc}` });
  const lots = new Map<string, number>([[tlc, 0]]);
  let truncated = false;
  let frontier = [tlc];
  for (let depth = 0; frontier.length > 0; depth++) {
    const next: string[] = [];
    for (const t of frontier) {
      for (const n of adj.get(t) ?? []) {
        if (lots.has(n)) continue;
        if (depth >= maxDepth) {
          truncated = true;
          continue;
        }
        lots.set(n, depth + 1);
        next.push(n);
      }
    }
    frontier = next;
  }
  return ok({ lots, truncated });
}

/** Every transitive input of `tlc`, including itself (TE-R1). */
export function back(g: LotGraph, tlc: string, maxDepth = MAX_DEPTH): Result<Walk, TraceError> {
  return walk(g, g.parents, tlc, maxDepth);
}

/** Every lot transitively derived from `tlc`, including itself (TE-R2). */
export function forward(g: LotGraph, tlc: string, maxDepth = MAX_DEPTH): Result<Walk, TraceError> {
  return walk(g, g.children, tlc, maxDepth);
}

const SIDE_RANK: Record<TraceSide, number> = { back: 0, forward: 1, root: 2 };
const byTime = (a: CanonicalEvent, b: CanonicalEvent) => Date.parse(a.eventTime) - Date.parse(b.eventTime) || a.id.localeCompare(b.id);

/** Full trace minus durationMs (the caller measures). */
export function trace(g: LotGraph, tlc: string, direction: TraceDirection): Result<Omit<TraceResult, 'durationMs'>, TraceError> {
  const walks: { side: TraceSide; walk: Walk }[] = [];
  for (const [side, fn] of [['back', back], ['forward', forward]] as const) {
    if (direction !== 'both' && direction !== side) continue;
    const r = fn(g, tlc);
    if (!r.ok) return r;
    walks.push({ side, walk: r.value });
  }
  // forward wins over back for a lot on both sides (a rework cycle): it is affected either way
  const placed = new Map<string, { side: TraceSide; depth: number }>([[tlc, { side: 'root', depth: 0 }]]);
  for (const { side, walk: w } of walks) {
    for (const [t, depth] of w.lots) {
      const cur = placed.get(t);
      if (!cur || SIDE_RANK[side] > SIDE_RANK[cur.side]) placed.set(t, { side, depth });
    }
  }
  const lots: TraceLot[] = [...placed]
    .map(([t, p]) => {
      const lot = g.lots.get(t);
      return {
        tlc: t,
        depth: p.depth,
        side: p.side,
        isOrphan: lot?.isOrphan ?? true,
        productName: lot?.productName ?? ORPHAN_PRODUCT_NAME,
        ...(lot?.sku === undefined ? {} : { sku: lot.sku }),
        ...(lot?.sourceLocationId === undefined ? {} : { sourceLocationId: lot.sourceLocationId }),
      };
    })
    .sort((a, b) => SIDE_RANK[b.side] - SIDE_RANK[a.side] || a.depth - b.depth || a.tlc.localeCompare(b.tlc));
  const sides = new Map([...placed].map(([t, p]) => [t, p.side]));
  const core: TraceCore = {
    rootTlc: tlc,
    direction,
    lots,
    locations: locationsFor(g, sides.keys(), sides),
    massBalance: massBalance(g, sides.keys()),
    truncated: walks.some((w) => w.walk.truncated),
  };
  const map = toMapGraph(g, core);
  return ok({ ...core, nodes: map.nodes, edges: map.edges });
}

const lbOf = (e: CanonicalEvent, tlc: string) => e.lots.reduce((s, l) => (l.tlc === tlc ? s + (l.quantityLb ?? 0) : s), 0);

/**
 * Every location touched by the given lots (an event's locationId, fromLocationId or toLocationId, like the
 * SQL `locations_for_lots`). quantityLb counts each lot once per location: the largest, over CTE types, of the sum of
 * its pounds in that CTE type's events whose locationId is the location (harvest 4,200 + ship 4,200 at a farm → 4,200; two
 * receipts of 54 lb at a store → 108; BFC-R8) — summed over lots.
 * `sides` gives each lot's trace side; a location takes the strongest side of the lots touching it
 * (root > forward > back). Lots missing from `sides` count as forward.
 * At a transform location quantityLb therefore adds traced inputs and traced outputs; such a location also
 * carries inputLb / outputLb: the pounds of traced lots' input and output lines of the transform events there,
 * each (lot, event) once (BFA-R5, TE-R2.2). Other locations have neither key.
 */
export function locationsFor(g: LotGraph, tlcs: Iterable<string>, sides?: ReadonlyMap<string, TraceSide>): TraceLocation[] {
  const acc = new Map<string, { lbByLot: Map<string, Map<CteType, number>>; tlcs: Set<string>; side: TraceSide; inLb: number; outLb: number; hasTransform: boolean }>();
  for (const t of new Set(tlcs)) {
    const lotSide = sides?.get(t) ?? 'forward';
    // eventsByTlc lists each event once per TLC, and the location set visits each location once per event
    for (const e of g.eventsByTlc.get(t) ?? []) {
      for (const loc of new Set([e.locationId, e.fromLocationId, e.toLocationId])) {
        if (!loc) continue;
        let a = acc.get(loc);
        if (!a) acc.set(loc, (a = { lbByLot: new Map(), tlcs: new Set(), side: lotSide, inLb: 0, outLb: 0, hasTransform: false }));
        a.tlcs.add(t);
        if (SIDE_RANK[lotSide] > SIDE_RANK[a.side]) a.side = lotSide;
        if (loc !== e.locationId) continue;
        let perCte = a.lbByLot.get(t);
        if (!perCte) a.lbByLot.set(t, (perCte = new Map()));
        perCte.set(e.cteType, (perCte.get(e.cteType) ?? 0) + lbOf(e, t));
        if (e.cteType !== 'transform') continue;
        a.hasTransform = true;
        for (const l of e.lots) {
          if (l.tlc !== t) continue;
          if (l.role === 'input') a.inLb += l.quantityLb ?? 0;
          else if (l.role === 'output') a.outLb += l.quantityLb ?? 0;
        }
      }
    }
  }
  const byId = new Map(g.dataset.locations.map((l) => [l.id, l]));
  const out: TraceLocation[] = [];
  for (const [id, a] of acc) {
    const l = byId.get(id);
    if (!l) continue; // an event points at a location the dataset does not have; nothing to draw
    out.push({
      locationId: id,
      name: l.name,
      type: l.type,
      quantityLb: roundLb([...a.lbByLot.values()].reduce((s, perCte) => s + Math.max(0, ...perCte.values()), 0)),
      ...(a.hasTransform ? { inputLb: roundLb(a.inLb), outputLb: roundLb(a.outLb) } : {}),
      tlcs: [...a.tlcs].sort(),
      side: a.side,
    });
  }
  return out.sort((a, b) => TIER[a.type] - TIER[b.type] || a.locationId.localeCompare(b.locationId));
}

/**
 * Input vs output pounds of one transform event (TE-R3). A transform with no input line cannot be balanced and is `unknown` with
 * `unknownReason: 'no input lots recorded'` (BFC-R12). When any line has no pounds the
 * check cannot be run: the row is not flagged and carries `status: 'unknown'` with the
 * TLCs that lack pounds (BFA-R3). Otherwise the row has exactly the computed fields.
 */
export function massBalanceRow(e: CanonicalEvent, tolerance = DEFAULT_TOLERANCE): MassBalanceRow {
  let inputLb = 0;
  let outputLb = 0;
  const unknown = new Set<string>();
  for (const l of e.lots) {
    if (l.quantityLb === undefined) unknown.add(l.tlc);
    if (l.role === 'input') inputLb += l.quantityLb ?? 0;
    else if (l.role === 'output') outputLb += l.quantityLb ?? 0;
  }
  const row = {
    eventId: e.id,
    eventTime: e.eventTime,
    locationId: e.locationId,
    inputLb: roundLb(inputLb),
    outputLb: roundLb(outputLb),
  };
  // no input line at all (e.g. a fax batch card): there is nothing to balance against, so the row is not a gain (BFC-R12 · TE-R3.2)
  if (!e.lots.some((l) => l.role === 'input'))
    return { ...row, flagged: false, status: 'unknown', unknownLbTlcs: [...unknown].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), unknownReason: 'no input lots recorded' };
  if (unknown.size === 0) return { ...row, flagged: outputLb > inputLb * (1 + tolerance) };
  const unknownLbTlcs = [...unknown].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { ...row, flagged: false, status: 'unknown', unknownLbTlcs };
}

/** One row per transform event that involves any of the given lots, in event-time order. */
export function massBalance(g: LotGraph, tlcs: Iterable<string>, tolerance = DEFAULT_TOLERANCE): MassBalanceRow[] {
  const events = new Map<string, CanonicalEvent>();
  for (const t of new Set(tlcs)) for (const e of g.eventsByTlc.get(t) ?? []) if (e.cteType === 'transform') events.set(e.id, e);
  return [...events.values()].sort(byTime).map((e) => massBalanceRow(e, tolerance));
}

const isAffected = (s: TraceSide | undefined) => s === 'root' || s === 'forward';
const formatOrder = (a: SourceFormat, b: SourceFormat) => SOURCE_FORMATS.indexOf(a) - SOURCE_FORMATS.indexOf(b);
const moveKey = (tlc: string, from: string, to: string) => `${tlc}\u0000${from}\u0000${to}`;

/** Whole network; with a trace, nodes/edges carry affected flags (TE-R2, UI map). */
export function toMapGraph(g: LotGraph, t?: TraceCore): MapGraph {
  const sideOf = new Map((t?.lots ?? []).map((l) => [l.tlc, l.side]));
  const traced = new Map((t?.locations ?? []).map((l) => [l.locationId, l]));
  const nodes: MapNode[] = g.dataset.locations.map((l) => {
    const tl = traced.get(l.id);
    return {
      id: l.id,
      name: l.name,
      type: l.type,
      tier: TIER[l.type],
      ...(l.parentId === undefined ? {} : { parentId: l.parentId }),
      ...(l.city === undefined ? {} : { city: l.city }),
      affected: tl !== undefined && tl.side !== 'back',
      ...(tl ? { side: tl.side } : {}),
      quantityLb: tl?.quantityLb ?? 0,
      ...(tl?.inputLb === undefined ? {} : { inputLb: tl.inputLb }),
      ...(tl?.outputLb === undefined ? {} : { outputLb: tl.outputLb }),
      tlcs: tl?.tlcs ?? [],
    };
  });
  const known = new Set(nodes.map((n) => n.id));
  const shipped = new Set<string>();
  const pairs = new Map<string, { from: string; to: string; events: CanonicalEvent[] }>();
  for (const e of g.dataset.events) {
    if ((e.cteType !== 'ship' && e.cteType !== 'receive') || !e.fromLocationId || !e.toLocationId) continue;
    if (!known.has(e.fromLocationId) || !known.has(e.toLocationId)) continue;
    const id = `${e.fromLocationId}->${e.toLocationId}`;
    const p = pairs.get(id);
    if (p) p.events.push(e);
    else pairs.set(id, { from: e.fromLocationId, to: e.toLocationId, events: [e] });
    if (e.cteType === 'ship') for (const l of e.lots) shipped.add(moveKey(l.tlc, e.fromLocationId, e.toLocationId));
  }
  const edges: MapEdge[] = [];
  for (const [id, p] of pairs) {
    const formats = new Set<SourceFormat>();
    const tlcs = new Set<string>();
    const affected = new Set<string>();
    let lb = 0;
    let hasRoot = false;
    let hasBack = false;
    const prov: { p: EdgeProvenance; hit: boolean; time: number }[] = [];
    for (const e of p.events) {
      formats.add(e.sourceFormat);
      const hit = e.lots.find((l) => isAffected(sideOf.get(l.tlc)));
      const shown = hit ?? e.lots[0];
      if (shown) {
        const refType = e.kdes.ref_doc_type;
        const refNumber = e.kdes.ref_doc_number;
        prov.push({
          hit: hit !== undefined,
          time: Date.parse(e.eventTime),
          p: {
            eventId: e.id,
            tlc: shown.tlc,
            cteType: e.cteType === 'ship' ? 'ship' : 'receive',
            sourceFormat: e.sourceFormat,
            confidence: e.confidence,
            ...(refType ? { refDocType: refType } : {}),
            ...(refNumber ? { refDocNumber: refNumber } : {}),
            ...(e.rawRef ? { rawRef: e.rawRef } : {}),
          },
        });
      }
      for (const l of e.lots) {
        tlcs.add(l.tlc);
        // each physical movement once: ships, plus receives with no matching ship of that TLC on this pair
        if (e.cteType === 'ship' || !shipped.has(moveKey(l.tlc, p.from, p.to))) lb += l.quantityLb ?? 0;
        const s = sideOf.get(l.tlc);
        if (isAffected(s)) affected.add(l.tlc);
        if (s === 'root') hasRoot = true;
        if (s === 'back') hasBack = true;
      }
    }
    // affected lots first, then lowest confidence, then newest
    prov.sort((a, b) => Number(b.hit) - Number(a.hit) || a.p.confidence - b.p.confidence || b.time - a.time || a.p.eventId.localeCompare(b.p.eventId));
    const side: TraceSide | undefined = affected.size ? (hasRoot ? 'root' : 'forward') : hasBack ? 'back' : undefined;
    edges.push({
      id,
      from: p.from,
      to: p.to,
      affected: affected.size > 0,
      ...(side ? { side } : {}),
      tlcCount: tlcs.size,
      affectedTlcs: [...affected].sort(),
      sourceFormats: [...formats].sort(formatOrder),
      eventCount: p.events.length,
      quantityLb: roundLb(lb),
      provenance: prov.slice(0, 5).map((x) => x.p),
    });
  }
  edges.sort((a, b) => a.id.localeCompare(b.id));
  return { nodes, edges };
}

/** Every lot in the graph (orphans included) for the lot picker, sorted by TLC (GET /api/lots). */
export function listLots(g: LotGraph): LotSummary[] {
  return [...g.lots.values()]
    .map((l) => {
      const evs = g.eventsByTlc.get(l.tlc) ?? [];
      const first = evs.reduce<CanonicalEvent | undefined>((m, e) => (!m || Date.parse(e.eventTime) < Date.parse(m.eventTime) ? e : m), undefined);
      return {
        tlc: l.tlc,
        productName: l.productName,
        ...(l.sku === undefined ? {} : { sku: l.sku }),
        isOrphan: l.isOrphan,
        ...(l.sourceLocationId === undefined ? {} : { sourceLocationId: l.sourceLocationId }),
        ...(first ? { firstSeen: first.eventTime } : {}),
        eventCount: evs.length,
      };
    })
    .sort((a, b) => (a.tlc < b.tlc ? -1 : a.tlc > b.tlc ? 1 : 0));
}
