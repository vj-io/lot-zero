// fast-check generators for supply-chain datasets (docs/PBT_PLAN.md "Generators"). Imported as
// `@lotzero/trace/testing` by the trace and export property tests — keep the exported shapes stable.
import fc from 'fast-check';
import { DEMO_TENANT, EPCIS_TYPE_FOR_CTE } from '@lotzero/core';
import type { CanonicalEvent, CteType, Dataset, EventLot, Location, LocationType, Lot, Product, SourceFormat } from '@lotzero/core';

const FORMATS: SourceFormat[] = ['x12', 'csv', 'fax', 'whatsapp'];

const arbTransform = fc.record({
  /** indices into the lots made by earlier tiers (taken modulo their count, then de-duplicated) */
  inputs: fc.array(fc.nat(), { minLength: 1, maxLength: 3 }),
  inputLb: fc.array(fc.integer({ min: 1, max: 2000 }), { minLength: 3, maxLength: 3 }),
  outputs: fc.integer({ min: 1, max: 3 }),
  /** output pounds = input pounds × yield; ≤ 100% so mass is conserved within any tolerance ≥ 0 */
  yieldPct: fc.integer({ min: 50, max: 100 }),
  weights: fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 3, maxLength: 3 }),
  loc: fc.nat(),
  format: fc.constantFrom(...FORMATS),
});

export const arbDagSpec = fc.record({
  raw: fc.array(fc.record({ lb: fc.integer({ min: 1, max: 5000 }), loc: fc.nat(), format: fc.constantFrom(...FORMATS) }), { minLength: 1, maxLength: 4 }),
  /** transform tiers after the raw tier: 0–4, so 1–5 tiers in all */
  tiers: fc.array(fc.array(arbTransform, { minLength: 1, maxLength: 3 }), { minLength: 0, maxLength: 4 }),
  /** locations per tier (index 0 farms … 4 stores) */
  locs: fc.array(fc.integer({ min: 1, max: 3 }), { minLength: 5, maxLength: 5 }),
});
export type DagSpec = typeof arbDagSpec extends fc.Arbitrary<infer T> ? T : never;

const arbRework = fc.record({ lot: fc.nat(), ancestor: fc.nat(), lb: fc.integer({ min: 1, max: 500 }) });
export type ReworkSpec = typeof arbRework extends fc.Arbitrary<infer T> ? T : never;

const TIER_TYPE: LocationType[] = ['farm', 'cooler', 'processor', 'processor', 'processor'];
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Deterministic dataset from a spec: harvested raw lots, tiers of transforms (fan-in up to 3 inputs, fan-out
 * up to 3 outputs) with a ship + receive moving each input to the transform's location, and a final
 * ship + receive of every leaf lot to a store. All quantities in LB. Reworks add a transform from a lot back
 * into one of its own ancestors (or itself), which closes a cycle in the genealogy.
 */
export function buildSupplyDataset(spec: DagSpec, reworks: ReworkSpec[] = []): Dataset {
  const locations: Location[] = [];
  const locIds: string[][] = [];
  for (let t = 0; t < 5; t++) {
    const n = spec.locs[t] ?? 1;
    locIds.push([]);
    for (let j = 0; j < n; j++) {
      const type: LocationType = t === 4 ? 'store' : (TIER_TYPE[t] ?? 'processor');
      const id = `L${t}-${j}`;
      locIds[t]?.push(id);
      locations.push({ id, tenantId: DEMO_TENANT, name: `Site ${t}.${j}`, type });
    }
  }
  const locAt = (t: number, k: number) => {
    const ids = locIds[Math.min(t, 3)] ?? [];
    return ids[k % ids.length] ?? 'L0-0';
  };
  const lots: Lot[] = [];
  const events: CanonicalEvent[] = [];
  const madeAt = new Map<string, string>();
  const parents = new Map<string, Set<string>>();
  const products: Product[] = [];
  let seq = 0;
  let minute = 0;
  const time = (tier: number) => {
    minute++;
    return `2026-11-${pad(1 + tier)}T${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}:00-08:00`;
  };
  const el = (tlc: string, role: EventLot['role'], lb: number): EventLot => ({ tlc, role, quantity: lb, uom: 'LB', quantityLb: lb });
  const ev = (cteType: CteType, tier: number, locationId: string, evLots: EventLot[], format: SourceFormat, kdes: Record<string, string>, from?: string, to?: string): CanonicalEvent => ({
    id: `e${++seq}`,
    tenantId: DEMO_TENANT,
    cteType,
    epcisType: EPCIS_TYPE_FOR_CTE[cteType],
    eventTime: time(tier),
    locationId,
    ...(from ? { fromLocationId: from } : {}),
    ...(to ? { toLocationId: to } : {}),
    lots: evLots,
    kdes: { ...kdes, ref_doc_number: `D-${seq}` },
    sourceFormat: format,
    confidence: 1,
  });
  const move = (tier: number, tlc: string, from: string, to: string, lb: number, format: SourceFormat) => {
    if (from === to) return;
    const kdes = { tlc_source: madeAt.get(tlc) ?? from, ref_doc_type: 'BOL' };
    events.push(ev('ship', tier, from, [el(tlc, 'subject', lb)], format, kdes, from, to));
    events.push(ev('receive', tier, to, [el(tlc, 'subject', lb)], format, kdes, from, to));
  };
  const addProduct = (tier: number) => {
    const sku = tier === 0 ? 'RAW' : `P${tier}`;
    if (!products.some((p) => p.sku === sku)) products.push({ sku, name: `Product ${sku}`, kind: tier === 0 ? 'raw' : 'finished' });
    return sku;
  };
  const addLot = (tlc: string, tier: number, at: string) => {
    lots.push({ tenantId: DEMO_TENANT, tlc, productName: `Product tier ${tier}`, sku: addProduct(tier), sourceLocationId: at, isOrphan: false });
    madeAt.set(tlc, at);
  };

  spec.raw.forEach((r, k) => {
    const tlc = `T0-${k}`;
    const at = locAt(0, r.loc);
    addLot(tlc, 0, at);
    events.push(ev('harvest', 0, at, [el(tlc, 'subject', r.lb)], r.format, { harvest_date: '2026-11-01', field_name: `F${k}`, ref_doc_type: 'Harvest Log' }));
  });
  spec.tiers.forEach((tier, ti) => {
    const t = ti + 1;
    const available = lots.map((l) => l.tlc); // only lots from earlier tiers
    tier.forEach((tr, k) => {
      const at = locAt(t, tr.loc);
      const inputs = [...new Set(tr.inputs.map((i) => available[i % available.length] ?? 'T0-0'))];
      const inLots = inputs.map((tlc, j) => el(tlc, 'input', tr.inputLb[j] ?? 1));
      for (const l of inLots) move(t, l.tlc, madeAt.get(l.tlc) ?? at, at, l.quantity, tr.format);
      const total = (inLots.reduce((s, l) => s + l.quantity, 0) * tr.yieldPct) / 100;
      const w = tr.weights.slice(0, tr.outputs);
      const wSum = w.reduce((a, b) => a + b, 0);
      const outLots = w.map((wi, o) => {
        const tlc = `T${t}-${k}-${o}`;
        addLot(tlc, t, at);
        parents.set(tlc, new Set(inputs));
        return el(tlc, 'output', (total * wi) / wSum);
      });
      events.push(ev('transform', t, at, [...inLots, ...outLots], tr.format, { tlc_source: at, ref_doc_type: 'Batch Record' }));
    });
  });
  const tiers = spec.tiers.length;
  const hasChild = new Set([...parents.values()].flatMap((s) => [...s]));
  lots.forEach((l, k) => {
    if (!hasChild.has(l.tlc)) move(tiers + 1, l.tlc, madeAt.get(l.tlc) ?? 'L0-0', locIds[4]?.[k % (locIds[4]?.length ?? 1)] ?? 'L4-0', 10, 'x12');
  });

  const ancestors = (tlc: string): string[] => {
    const seen = new Set<string>();
    const stack = [tlc];
    while (stack.length > 0) {
      const x = stack.pop() as string;
      for (const p of parents.get(x) ?? []) {
        if (seen.has(p)) continue;
        seen.add(p);
        stack.push(p);
      }
    }
    return [...seen].sort();
  };
  reworks.forEach((r) => {
    const a = lots[r.lot % lots.length];
    if (!a) return;
    const targets = [a.tlc, ...ancestors(a.tlc)];
    const b = targets[r.ancestor % targets.length] ?? a.tlc;
    const at = madeAt.get(a.tlc) ?? 'L0-0';
    events.push(ev('transform', tiers + 2, at, [el(a.tlc, 'input', r.lb), el(b, 'output', r.lb * 0.9)], 'csv', { tlc_source: at, ref_doc_type: 'Rework Record' }));
  });
  return { locations, lots, events, products, partners: [] };
}

/** Layered supply chains: 1–5 tiers, fan-in and fan-out at transforms, mass conserved (yield ≤ 100%). */
export const arbSupplyDag: fc.Arbitrary<Dataset> = arbDagSpec.map((s) => buildSupplyDataset(s));

/** As arbSupplyDag, plus 1–3 rework transforms that feed a lot back into an ancestor (cycles). */
export const arbSupplyGraphWithRework: fc.Arbitrary<Dataset> = fc
  .tuple(arbDagSpec, fc.array(arbRework, { minLength: 1, maxLength: 3 }))
  .map(([s, r]) => buildSupplyDataset(s, r));
