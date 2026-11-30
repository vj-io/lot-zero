import { describe, expect, it } from 'vitest';
import { MapGraph, TraceResult } from '@lotzero/core';
import type { CanonicalEvent, Dataset, EventLot, Location, LocationType, Lot, SourceFormat, TradingPartner } from '@lotzero/core';
import { back, buildGraph, dataGaps, forward, listLots, locationsFor, massBalance, ORPHAN_PRODUCT_NAME, toMapGraph, trace } from './index';
// relative import: @lotzero/seed depends on @lotzero/trace (same as sql-parity.test.ts)
import { generateSeed, LOC, SCENARIO_TLC } from '../../seed/src/index';

// Small hand-built graphs (design.md "Testing"): linear, fan-in, fan-out, diamond, cycle, orphan.

const T = '2026-11-01T10:00:00-08:00';
let seq = 0;
const loc = (id: string, type: LocationType = 'processor'): Location => ({ id, tenantId: 'demo', name: `Name ${id}`, type });
const lot = (tlc: string, extra: Partial<Lot> = {}): Lot => ({ tenantId: 'demo', tlc, productName: `Product ${tlc}`, isOrphan: false, ...extra });
const el = (tlc: string, role: EventLot['role'], lb?: number): EventLot => ({ tlc, role, quantity: lb ?? 1, uom: 'LB', ...(lb === undefined ? {} : { quantityLb: lb }) });
const tf = (ins: string[], outs: string[], inLb = 100, outLb = 90, at = 'P', kdes: Record<string, string> = {}): CanonicalEvent => ({
  id: `t${++seq}`,
  tenantId: 'demo',
  cteType: 'transform',
  epcisType: 'TransformationEvent',
  eventTime: T,
  locationId: at,
  lots: [...ins.map((t) => el(t, 'input', inLb)), ...outs.map((t) => el(t, 'output', outLb))],
  kdes: { tlc_source: at, ref_doc_type: 'Batch Record', ref_doc_number: `B${seq}`, ...kdes },
  sourceFormat: 'csv',
  confidence: 1,
});
const mv = (cte: 'ship' | 'receive', tlc: string, from: string, to: string, lb: number, fmt: SourceFormat = 'x12', kdes?: Record<string, string>): CanonicalEvent => ({
  id: `m${++seq}`,
  tenantId: 'demo',
  cteType: cte,
  epcisType: 'ObjectEvent',
  eventTime: T,
  locationId: cte === 'ship' ? from : to,
  fromLocationId: from,
  toLocationId: to,
  lots: [el(tlc, 'subject', lb)],
  kdes: kdes ?? { tlc_source: from, ref_doc_type: 'BOL', ref_doc_number: `BOL${seq}` },
  sourceFormat: fmt,
  confidence: 1,
});
const ds = (events: CanonicalEvent[], lots: Lot[] = [], locations: Location[] = [loc('P')], partners: TradingPartner[] = []): Dataset => ({ locations, lots, events, products: [], partners });
const lotsOf = (tlcs: string[]) => tlcs.map((t) => lot(t));
const depths = (r: ReturnType<typeof back>) => {
  if (!r.ok) throw new Error(r.error.message);
  return Object.fromEntries(r.value.lots);
};

describe('buildGraph + back/forward (TE-1, TE-2)', () => {
  it('TE-R1 TE-R2: linear a → b → c', () => {
    const g = buildGraph(ds([tf(['a'], ['b']), tf(['b'], ['c'])], lotsOf(['a', 'b', 'c'])));
    expect(depths(back(g, 'c'))).toEqual({ c: 0, b: 1, a: 2 });
    expect(depths(forward(g, 'a'))).toEqual({ a: 0, b: 1, c: 2 });
    expect(depths(forward(g, 'c'))).toEqual({ c: 0 });
  });

  it('TE-R1: fan-in a + b → c', () => {
    const g = buildGraph(ds([tf(['a', 'b'], ['c'])], lotsOf(['a', 'b', 'c'])));
    expect(depths(back(g, 'c'))).toEqual({ c: 0, a: 1, b: 1 });
    expect(depths(forward(g, 'a'))).toEqual({ a: 0, c: 1 });
  });

  it('TE-R2: fan-out a → b + c', () => {
    const g = buildGraph(ds([tf(['a'], ['b', 'c'])], lotsOf(['a', 'b', 'c'])));
    expect(depths(forward(g, 'a'))).toEqual({ a: 0, b: 1, c: 1 });
    expect(depths(back(g, 'b'))).toEqual({ b: 0, a: 1 });
  });

  it('TE-R1 TE-R2: diamond reaches d once, at its shortest depth', () => {
    const g = buildGraph(ds([tf(['a'], ['b']), tf(['a'], ['c']), tf(['b', 'c'], ['d']), tf(['d'], ['e'])], lotsOf(['a', 'b', 'c', 'd', 'e'])));
    expect(depths(forward(g, 'a'))).toEqual({ a: 0, b: 1, c: 1, d: 2, e: 3 });
    expect(depths(back(g, 'e'))).toEqual({ e: 0, d: 1, b: 2, c: 2, a: 3 });
  });

  it('TE-R5.1: terminates on a rework cycle and a self-loop, each lot once', () => {
    const g = buildGraph(ds([tf(['a'], ['b']), tf(['b'], ['c']), tf(['c'], ['a']), tf(['c'], ['c'])], lotsOf(['a', 'b', 'c'])));
    expect(depths(forward(g, 'a'))).toEqual({ a: 0, b: 1, c: 2 });
    expect(depths(back(g, 'a'))).toEqual({ a: 0, c: 1, b: 2 });
    const r = trace(g, 'a', 'both');
    expect(r.ok && r.value.lots.map((l) => l.tlc).sort()).toEqual(['a', 'b', 'c']);
    // on both sides of a cycle a lot counts as forward (affected)
    expect(r.ok && r.value.lots.find((l) => l.tlc === 'b')?.side).toBe('forward');
  });

  it('TE-R5.2: stops at depth 64 and reports truncation', () => {
    const chain = (n: number) => Array.from({ length: n }, (_, i) => tf([`l${i}`], [`l${i + 1}`]));
    const long = buildGraph(ds(chain(70)));
    const r = forward(long, 'l0');
    expect(r.ok && r.value.lots.size).toBe(65);
    expect(r.ok && r.value.lots.get('l64')).toBe(64);
    expect(r.ok && r.value.truncated).toBe(true);
    const exact = forward(buildGraph(ds(chain(64))), 'l0');
    expect(exact.ok && exact.value.lots.size).toBe(65);
    expect(exact.ok && exact.value.truncated).toBe(false);
    const capped = back(long, 'l70', 2);
    expect(capped.ok && [...capped.value.lots.keys()]).toEqual(['l70', 'l69', 'l68']);
    expect(capped.ok && capped.value.truncated).toBe(true);
    const t = trace(long, 'l0', 'forward');
    expect(t.ok && t.value.truncated).toBe(true);
  });

  it('TE-R4.1: an event referencing an unknown TLC creates an orphan lot carried into results', () => {
    const input = ds([tf(['x'], ['y'])], [lot('y')]);
    const g = buildGraph(input);
    expect(g.lots.get('x')).toEqual({ tenantId: 'demo', tlc: 'x', productName: ORPHAN_PRODUCT_NAME, isOrphan: true });
    expect(g.dataset.lots.map((l) => l.tlc)).toEqual(['y', 'x']);
    expect(input.lots).toHaveLength(1); // input not mutated
    const r = trace(g, 'y', 'back');
    expect(r.ok && r.value.lots.find((l) => l.tlc === 'x')).toMatchObject({ isOrphan: true, side: 'back', depth: 1, productName: ORPHAN_PRODUCT_NAME });
    expect(r.ok && r.value.lots.find((l) => l.tlc === 'y')?.isOrphan).toBe(false);
  });

  it('TE-R4.2: unknown root is NOT_FOUND, not an empty success', () => {
    const g = buildGraph(ds([tf(['a'], ['b'])], lotsOf(['a', 'b'])));
    for (const r of [back(g, 'nope'), forward(g, 'nope'), trace(g, 'nope', 'both')]) expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    // a lot record with no events is known
    expect(depths(back(buildGraph(ds([], [lot('solo')])), 'solo'))).toEqual({ solo: 0 });
  });
});

// a small chain: farm F → plant P (a, g + a → k), k ships to DC D and on to stores S1 (paired) and S2 (receive only)
const network = () => {
  const locations = [loc('F', 'farm'), loc('P'), loc('D', 'dc'), { ...loc('S1', 'store'), parentId: 'D' }, loc('S2', 'store'), loc('X', 'store')];
  const events = [
    mv('ship', 'a', 'F', 'P', 100, 'csv'),
    mv('receive', 'a', 'F', 'P', 100, 'fax'),
    mv('ship', 'g', 'F', 'P', 50, 'csv'),
    tf(['a', 'g'], ['k'], 75, 120), // in 150, out 120
    mv('ship', 'k', 'P', 'D', 120),
    mv('receive', 'k', 'P', 'D', 120),
    mv('ship', 'k', 'D', 'S1', 40),
    mv('receive', 'k', 'D', 'S1', 40, 'csv'),
    mv('receive', 'k', 'D', 'S2', 30, 'whatsapp'),
  ];
  return ds(events, lotsOf(['a', 'g', 'k']), locations);
};

describe('trace, locationsFor, massBalance (TE-4, TE-5)', () => {
  it('TE-R2.2: locations touched by traced lots, pounds from events at each location, side by strongest lot', () => {
    const g = buildGraph(network());
    const r = trace(g, 'a', 'both');
    if (!r.ok) throw new Error('trace failed');
    expect(TraceResult.omit({ durationMs: true }).parse(r.value)).toBeTruthy();
    expect(r.value.lots.map((l) => [l.tlc, l.side, l.depth])).toEqual([['a', 'root', 0], ['k', 'forward', 1]]);
    const byId = Object.fromEntries(r.value.locations.map((l) => [l.locationId, l]));
    expect(Object.keys(byId).sort()).toEqual(['D', 'F', 'P', 'S1', 'S2']);
    expect(byId.F).toMatchObject({ side: 'root', quantityLb: 100, tlcs: ['a'] }); // the ship at F
    expect(byId.P).toMatchObject({ side: 'root', quantityLb: 100 + 120, tlcs: ['a', 'k'] }); // a: max(receive 100, input 75); k: max(output 120, ship 120)
    expect(byId.D).toMatchObject({ side: 'forward', quantityLb: 120, tlcs: ['k'] }); // max(receive 120, ship to S1 40)
    expect(byId.S1).toMatchObject({ side: 'forward', quantityLb: 40 });
    expect(byId.S2).toMatchObject({ side: 'forward', quantityLb: 30 });
    // BFA-R5: only the transform location carries split pounds (a's 75 lb in, k's 120 lb out)
    expect(byId.P).toMatchObject({ inputLb: 75, outputLb: 120, quantityLb: 220 });
    expect(r.value.nodes.find((n) => n.id === 'P')).toMatchObject({ inputLb: 75, outputLb: 120, quantityLb: 220 });
    for (const id of ['D', 'F', 'S1', 'S2']) {
      const l = byId[id];
      expect(l && ('inputLb' in l || 'outputLb' in l)).toBe(false);
    }
    // tracing k backwards: a and g are ancestors, F only touched by back lots
    const b = trace(g, 'k', 'back');
    expect(b.ok && b.value.locations.find((l) => l.locationId === 'F')?.side).toBe('back');
    expect(b.ok && b.value.locations.find((l) => l.locationId === 'P')?.side).toBe('root');
    expect(locationsFor(g, ['g']).map((l) => [l.locationId, l.side, l.quantityLb])).toEqual([['F', 'forward', 50], ['P', 'forward', 75]]);
    // a location takes the strongest side whatever order the lots arrive in
    const mixed = locationsFor(g, ['g', 'a'], new Map([['g', 'back'], ['a', 'root']] as const));
    expect(mixed.map((l) => [l.locationId, l.side])).toEqual([['F', 'root'], ['P', 'root']]);
  });

  it('TE-R2.2: a lot counts once per location — harvest and ship of the same pounds at a farm is not doubled', () => {
    const harvest: CanonicalEvent = { ...mv('ship', 'h', 'F', 'P', 4200), cteType: 'harvest', locationId: 'F', fromLocationId: undefined, toLocationId: undefined };
    const g = buildGraph(ds([harvest, mv('ship', 'h', 'F', 'P', 4200), mv('ship', 'h2', 'F', 'P', 300)], lotsOf(['h', 'h2']), [loc('F', 'farm'), loc('P')]));
    expect(locationsFor(g, ['h', 'h2']).find((l) => l.locationId === 'F')?.quantityLb).toBe(4500);
    const r = trace(g, 'h', 'forward');
    expect(r.ok && r.value.nodes.find((n) => n.id === 'F')?.quantityLb).toBe(4200);
  });

  it('TE-R3: flags output beyond input × (1 + tolerance), not at the boundary, not without pounds', () => {
    const at = (inLb: number, outLb: number) => massBalance(buildGraph(ds([tf(['a'], ['b'], inLb, outLb)])), ['a'])[0]?.flagged;
    expect(at(100, 102)).toBe(false);
    expect(at(100, 102.01)).toBe(true);
    expect(at(100, 90)).toBe(false);
    const noLb = ds([{ ...tf(['a'], ['b']), lots: [el('a', 'input', 100), el('b', 'output')] }]);
    expect(massBalance(buildGraph(noLb), ['a'])[0]).toMatchObject({ inputLb: 100, outputLb: 0, flagged: false });
    expect(massBalance(buildGraph(ds([tf(['a'], ['b'], 100, 110)])), ['b'], 0.15)[0]?.flagged).toBe(false);
    expect(massBalance(buildGraph(network()), ['k'])).toEqual([{ eventId: expect.any(String), eventTime: T, locationId: 'P', inputLb: 150, outputLb: 120, flagged: false }]);
  });
});

describe('toMapGraph (TE-8)', () => {
  it('TE-R2: nodes are all locations; edges aggregate ship/receive per pair, each movement counted once', () => {
    const g = buildGraph(network());
    const m = MapGraph.parse(toMapGraph(g));
    expect(m.nodes.map((n) => n.id)).toEqual(['F', 'P', 'D', 'S1', 'S2', 'X']);
    expect(m.nodes.find((n) => n.id === 'S1')).toMatchObject({ tier: 4, parentId: 'D', affected: false, quantityLb: 0, tlcs: [] });
    const e = Object.fromEntries(m.edges.map((x) => [x.id, x]));
    expect(Object.keys(e)).toEqual(['D->S1', 'D->S2', 'F->P', 'P->D']);
    expect(e['F->P']).toMatchObject({ from: 'F', to: 'P', eventCount: 3, tlcCount: 2, quantityLb: 150, sourceFormats: ['csv', 'fax'], affected: false });
    expect(e['D->S2']).toMatchObject({ eventCount: 1, quantityLb: 30, sourceFormats: ['whatsapp'] }); // receive with no ship
    expect(e['D->S1']).toMatchObject({ eventCount: 2, quantityLb: 40, sourceFormats: ['x12', 'csv'] });
  });

  it('TE-R2: with a trace, affected nodes and edges carry sides', () => {
    const g = buildGraph(network());
    const r = trace(g, 'k', 'both');
    if (!r.ok) throw new Error('trace failed');
    const e = Object.fromEntries(r.value.edges.map((x) => [x.id, x]));
    expect(e['F->P']).toMatchObject({ affected: false, side: 'back', affectedTlcs: [] });
    expect(e['P->D']).toMatchObject({ affected: true, side: 'root', affectedTlcs: ['k'] });
    const n = Object.fromEntries(r.value.nodes.map((x) => [x.id, x]));
    expect(n.F).toMatchObject({ affected: false, side: 'back' });
    expect(n.S2).toMatchObject({ affected: true, side: 'root', quantityLb: 30, tlcs: ['k'] });
    expect(n.X).toMatchObject({ affected: false, quantityLb: 0 });
    expect(n.X?.side).toBeUndefined();
    const f = trace(g, 'a', 'forward');
    expect(f.ok && f.value.edges.find((x) => x.id === 'P->D')).toMatchObject({ affected: true, side: 'forward', affectedTlcs: ['k'] });
  });
});

describe('toMapGraph provenance (UI-R2.5)', () => {
  it('up to 5 events per edge: affected lots first, then lowest confidence, then newest; schema-valid', () => {
    const at = (h: number) => `2026-11-01T${String(h).padStart(2, '0')}:00:00-08:00`;
    const z = [0.9, 0.5, 0.7, 0.5, 1, 0.95].map((confidence, i) => ({ ...mv('ship', `z${i}`, 'A', 'B', 10, 'fax'), confidence, eventTime: at(10 + i) }));
    const root = { ...mv('receive', 'r', 'A', 'B', 10, 'x12'), eventTime: at(1), rawRef: 'asn.edi#seg12' };
    const g = buildGraph(ds([...z, root], lotsOf(['r', ...z.map((_, i) => `z${i}`)]), [loc('A'), loc('B')]));
    const r = trace(g, 'r', 'both');
    if (!r.ok) throw new Error('trace failed');
    const edge = MapGraph.parse({ nodes: r.value.nodes, edges: r.value.edges }).edges[0];
    expect(edge?.affected).toBe(true);
    const prov = edge?.provenance ?? [];
    expect(prov).toHaveLength(5);
    expect(prov[0]).toEqual({ eventId: root.id, tlc: 'r', cteType: 'receive', sourceFormat: 'x12', confidence: 1, refDocType: 'BOL', refDocNumber: root.kdes.ref_doc_number, rawRef: 'asn.edi#seg12' });
    // the two 0.5s: newest (z3, 13:00) before z1 (11:00); then 0.7, 0.9
    expect(prov.slice(1).map((x) => x.tlc)).toEqual(['z3', 'z1', 'z2', 'z0']);
    // without a trace nothing is affected: lowest confidence first
    expect(toMapGraph(g).edges[0]?.provenance?.map((x) => x.confidence)).toEqual([0.5, 0.5, 0.7, 0.9, 0.95]);
  });
});

describe('listLots (GET /api/lots)', () => {
  it('lists every lot, orphans included, with first event time and event count, sorted by TLC', () => {
    const late = { ...tf(['b'], ['c']), eventTime: '2026-11-03T10:00:00-08:00' };
    const early = { ...tf(['a'], ['b']), eventTime: '2026-11-02T10:00:00-08:00' };
    const g = buildGraph(ds([late, early], [lot('c', { sku: 'K', sourceLocationId: 'P' }), lot('b'), lot('solo')]));
    expect(listLots(g)).toEqual([
      { tlc: 'a', productName: ORPHAN_PRODUCT_NAME, isOrphan: true, firstSeen: early.eventTime, eventCount: 1 },
      { tlc: 'b', productName: 'Product b', isOrphan: false, firstSeen: early.eventTime, eventCount: 2 },
      { tlc: 'c', productName: 'Product c', sku: 'K', isOrphan: false, sourceLocationId: 'P', firstSeen: late.eventTime, eventCount: 1 },
      { tlc: 'solo', productName: 'Product solo', isOrphan: false, eventCount: 0 },
    ]);
  });
});

describe('dataGaps (GC-8)', () => {
  const partners: TradingPartner[] = [
    { id: 'tp-f', tenantId: 'demo', name: 'Farm F', locationId: 'F' },
    { id: 'tp-root', tenantId: 'demo', name: 'Root Supplier' },
  ];
  const gapsDs = () => {
    const base = network();
    return {
      ...base,
      lots: [...base.lots, lot('car')],
      partners,
      events: [
        ...base.events,
        tf(['car'], ['k2'], 10, 9, 'P', { 'supplier:car': 'tp-root' }),
        mv('receive', 'ghost', 'D', 'S1', 5),
        tf(['a'], ['k3'], 10, 20),
        { ...mv('ship', 'a', 'F', 'P', 1), kdes: { tlc_source: 'F' } },
      ],
    };
  };

  it('lists orphan lots, missing KDEs, receives with no ship, lots with no upstream events, mass-balance flags', () => {
    const gaps = dataGaps(gapsDs());
    const kinds = gaps.map((x) => [x.kind, x.tlc ?? x.eventId]);
    expect(kinds).toContainEqual(['orphan_lot', 'ghost']);
    expect(gaps.filter((x) => x.kind === 'missing_kde')).toHaveLength(1);
    expect(gaps.find((x) => x.kind === 'missing_kde')?.message).toContain('ref_doc_type, ref_doc_number');
    // g (ship, no receive) is fine; k at S2 and ghost at S1 have no ship; a from F is matched
    expect(gaps.filter((x) => x.kind === 'missing_ship').map((x) => x.tlc).sort()).toEqual(['ghost', 'k']);
    const noHistory = gaps.filter((x) => x.kind === 'no_upstream_events');
    expect(noHistory.map((x) => [x.tlc, x.partnerId])).toEqual([['car', 'tp-root']]);
    expect(gaps.filter((x) => x.kind === 'mass_balance').map((x) => x.locationId)).toEqual(['P']);
  });

  it('filters to one partner: its location or its lots', () => {
    const forRoot = dataGaps(gapsDs(), 'tp-root');
    expect(forRoot.map((x) => [x.kind, x.tlc])).toEqual([['no_upstream_events', 'car']]);
    const forFarm = dataGaps(gapsDs(), 'tp-f');
    expect(forFarm.length).toBeGreaterThan(0);
    expect(forFarm.every((x) => x.partnerId === 'tp-f' || x.locationId === 'F')).toBe(true);
    expect(dataGaps(gapsDs(), 'tp-unknown')).toEqual([]);
  });

  it('a ship or receive without ship-from / ship-to is a missing KDE', () => {
    const { fromLocationId: _drop, ...noFrom } = mv('ship', 'a', 'F', 'P', 1);
    const gaps = dataGaps(ds([noFrom], [lot('a')], [loc('F', 'farm'), loc('P')]));
    expect(gaps.map((x) => [x.kind, x.message])).toEqual([['missing_kde', expect.stringContaining('ship_from')]]);
  });

  // Preservation (.kiro/specs/bugfix-auditor-2026-11-30, task 2): today's full gap lists, observed on the
  // unfixed code. gapsDs has no cooler and no transform line without pounds, so it is outside
  // isBugCondition_R3 and isBugCondition_R4 and its lists must stay the same after the fix. Event ids come
  // from a module counter, so they are compared as their index in the dataset.
  it('BFA-R3, BFA-R4 / GC-8: existing gap kinds and the partner filter give today\'s lists (3.5)', () => {
    const d = gapsDs();
    const idx = (id: string | undefined) => (id === undefined ? undefined : `#${d.events.findIndex((e) => e.id === id)}`);
    const norm = (gs: ReturnType<typeof dataGaps>) =>
      gs.map((x) => {
        const i = idx(x.eventId);
        return { ...x, ...(i ? { eventId: i } : {}), message: x.eventId && i ? x.message.replaceAll(x.eventId, i) : x.message };
      });
    // BFS-R6 / 2.14: the record is named in words; its id (#12) stays in eventId
    const shipKde = { kind: 'missing_kde', eventId: '#12', locationId: 'F', tlc: 'a', partnerId: 'tp-f', message: 'Shipping of Product a (a) at Name F on 1 Nov 2026 is missing ref_doc_type, ref_doc_number' };
    const noUpstream = { kind: 'no_upstream_events', tlc: 'car', partnerId: 'tp-root', message: 'car (Product car) has no harvest, cooling, packing, shipping or receiving records from supplier Root Supplier' };
    expect(norm(dataGaps(d))).toEqual([
      { kind: 'orphan_lot', tlc: 'k2', eventId: '#9', locationId: 'P', message: 'k2 is an orphan lot: referenced by 1 event(s) (first at Name P) with no known origin' },
      { kind: 'orphan_lot', tlc: 'ghost', eventId: '#10', locationId: 'S1', message: 'ghost is an orphan lot: referenced by 1 event(s) (first at Name S1) with no known origin' },
      { kind: 'orphan_lot', tlc: 'k3', eventId: '#11', locationId: 'P', message: 'k3 is an orphan lot: referenced by 1 event(s) (first at Name P) with no known origin' },
      shipKde,
      { kind: 'missing_ship', tlc: 'k', eventId: '#8', locationId: 'D', message: 'Name S2 received k from Name D, but no ship record from Name D exists' },
      { kind: 'missing_ship', tlc: 'ghost', eventId: '#10', locationId: 'D', message: 'Name S1 received ghost from Name D, but no ship record from Name D exists' },
      noUpstream,
      { kind: 'mass_balance', eventId: '#11', locationId: 'P', message: 'The transformation at Name P on 1 Nov 2026 produced 20 lb from 10 lb of inputs (over the 2% tolerance)' },
    ]);
    expect(norm(dataGaps(d, 'tp-f'))).toEqual([shipKde]);
    expect(norm(dataGaps(d, 'tp-root'))).toEqual([noUpstream]);
  });

  // Observed on the unfixed code: a cooler receive followed by a cool record there, and a receive at a DC,
  // are outside isBugCondition_R4, so no missing_cte gap may appear for them before or after the fix.
  it('BFA-R4 / TE-R4, GC-8: a cooler receive with a cool record, and a receive at a DC, give today\'s gaps only (3.5)', () => {
    const at = (cte: CanonicalEvent['cteType'], tlc: string, where: string, kdes: Record<string, string>, from?: string, to?: string): CanonicalEvent => ({
      id: `g${++seq}`,
      tenantId: 'demo',
      cteType: cte,
      epcisType: 'ObjectEvent',
      eventTime: T,
      locationId: where,
      ...(from ? { fromLocationId: from } : {}),
      ...(to ? { toLocationId: to } : {}),
      lots: [el(tlc, 'subject', 100)],
      kdes,
      sourceFormat: 'csv',
      confidence: 1,
    });
    const bol = (n: string) => ({ tlc_source: 'F', ref_doc_type: 'BOL', ref_doc_number: n });
    const events = [
      at('harvest', 'a', 'F', { harvest_date: '2026-11-01', field_name: 'Block 1' }),
      at('ship', 'a', 'F', bol('B1'), 'F', 'C'),
      at('receive', 'a', 'C', bol('B1'), 'F', 'C'),
      at('cool', 'a', 'C', { cooling_date: '2026-11-01', harvest_location: 'F' }),
      at('ship', 'a', 'C', bol('B2'), 'C', 'D'),
      at('receive', 'a', 'D', bol('B2'), 'C', 'D'),
      at('receive', 'q', 'D', bol('B3'), 'C', 'D'),
    ];
    const d = ds(events, [lot('a', { sourceLocationId: 'F' })], [loc('F', 'farm'), loc('C', 'cooler'), loc('D', 'dc')], [{ id: 'tp-c', tenantId: 'demo', name: 'Cooler C', locationId: 'C' }]);
    const q = events[6]?.id ?? '';
    const missingShip = { kind: 'missing_ship', tlc: 'q', eventId: q, locationId: 'C', partnerId: 'tp-c', message: 'Name D received q from Name C, but no ship record from Name C exists' };
    expect(dataGaps(d)).toEqual([{ kind: 'orphan_lot', tlc: 'q', eventId: q, locationId: 'D', message: 'q is an orphan lot: referenced by 1 event(s) (first at Name D) with no known origin' }, missingShip]);
    expect(dataGaps(d, 'tp-c')).toEqual([missingShip]);
  });
});

describe('BFA preservation: seed 412 mass balance (TE-R3.2)', () => {
  it('BFA-R3 / TE-R3.2, TE-R7: seed 412 flags only ev-04266 (1,640 → 1,734 lb), every row with today\'s keys (3.4)', () => {
    const g = buildGraph(generateSeed(412));
    const rows = massBalance(g, [...g.lots.keys()]);
    expect(rows.filter((r) => r.flagged)).toEqual([{ eventId: 'ev-04266', eventTime: '2026-11-24T10:20:00-08:00', locationId: LOC.plant, inputLb: 1640, outputLb: 1734, flagged: true }]);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(['eventId', 'eventTime', 'flagged', 'inputLb', 'locationId', 'outputLb']);
    const t = trace(g, SCENARIO_TLC, 'both');
    expect(t.ok && t.value.massBalance.filter((r) => r.flagged).map((r) => r.eventId)).toEqual(['ev-04266']);
  });
});

// Bug condition exploration tests (.kiro/specs/bugfix-auditor-2026-11-30, task 1). Written BEFORE the fix:
// each one encodes the expected behavior and fails on the unfixed engine. Observed failures are recorded
// in .kiro/specs/bugfix-auditor-2026-11-30/exploration-results.md. Kinds and fields not yet in the core
// schema are compared through String(...) and toMatchObject so the file type-checks before and after the fix.
describe('BFA exploration: trace and gap bug conditions', () => {
  it('BFA-R3 / TE-R3.1, TE-R3.2, GC-8: a transform line without pounds gives an unknown mass balance and one gap', () => {
    const e: CanonicalEvent = { ...tf(['a'], ['b']), lots: [el('a', 'input', 100), { tlc: 'b', role: 'output', quantity: 5, uom: 'CA' }] };
    const d = ds([e], lotsOf(['a', 'b']));
    expect(massBalance(buildGraph(d), ['a'])[0]).toMatchObject({ eventId: e.id, flagged: false, status: 'unknown', unknownLbTlcs: ['b'] });
    const unknown = dataGaps(d).filter((x) => String(x.kind) === 'mass_balance_unknown');
    expect(unknown).toHaveLength(1);
    expect(unknown[0]).toMatchObject({ eventId: e.id, locationId: 'P', tlc: 'b' });
    // BFS-R6 / 2.14: the record id is the gap's eventId, not part of its sentence
    expect(unknown[0]?.message).not.toContain(e.id);
    expect(unknown[0]?.message).toContain('Name P');
    expect(unknown[0]?.message).toContain('b');
  });

  it('BFA-R4 / TE-R4, GC-8: seed 412 reports the missing cool record of TLC-ROM-0412 at Coldharbour Cooling', () => {
    const missing = dataGaps(generateSeed(412)).filter((x) => String(x.kind) === 'missing_cte');
    expect(missing).toHaveLength(1);
    expect(missing[0]).toMatchObject({ tlc: SCENARIO_TLC, eventId: 'ev-04243', locationId: LOC.coldharbour, partnerId: 'tp-coldharbour-cooling' });
    expect(missing[0]?.message).toContain('cool');
    expect(missing[0]?.message).toContain('Coldharbour Cooling');
  });

  it('BFA-R5 / TE-R2.2: Hollow Creek Plant 1 reports 4,200 lb traced in and 4,824 lb out beside quantityLb 9,024', () => {
    const r = trace(buildGraph(generateSeed(412)), SCENARIO_TLC, 'both');
    if (!r.ok) throw new Error('trace failed');
    expect(r.value.locations.find((l) => l.locationId === LOC.plant)).toMatchObject({ quantityLb: 9024, inputLb: 4200, outputLb: 4824 });
    expect(r.value.nodes.find((n) => n.id === LOC.plant)).toMatchObject({ quantityLb: 9024, inputLb: 4200, outputLb: 4824 });
  });
});
