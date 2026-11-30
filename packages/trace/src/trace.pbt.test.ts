import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Dataset } from '@lotzero/core';
import { roundLb } from '@lotzero/core';
import { back, buildGraph, dataGaps, forward, massBalance, trace } from './index';
import { arbSupplyDag, arbSupplyGraphWithRework } from './testing/arbitraries';

// docs/PBT_PLAN.md properties 3, 4, 5, 9.

/** Independent oracle: fixed-point reachability straight from the transform events (no LotGraph). */
function reach(ds: Dataset, tlc: string, dir: 'back' | 'forward'): Set<string> {
  const edges: [string, string][] = [];
  for (const e of ds.events) {
    if (e.cteType !== 'transform') continue;
    for (const i of e.lots) if (i.role === 'input') for (const o of e.lots) if (o.role === 'output') edges.push(dir === 'forward' ? [i.tlc, o.tlc] : [o.tlc, i.tlc]);
  }
  const r = new Set([tlc]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const [from, to] of edges) {
      if (r.has(from) && !r.has(to)) {
        r.add(to);
        changed = true;
      }
    }
  }
  return r;
}

const walkSet = (r: ReturnType<typeof back>) => {
  if (!r.ok) throw new Error(r.error.message);
  return new Set(r.value.lots.keys());
};
const tlcsOf = (ds: Dataset) => ds.lots.map((l) => l.tlc);

describe.each([
  ['arbSupplyDag', arbSupplyDag],
  ['arbSupplyGraphWithRework', arbSupplyGraphWithRework],
])('trace properties on %s', (_name, arb) => {
  it('PBT 3 TE-R1 TE-R2: duality — a ∈ back(b) ⇔ b ∈ forward(a)', () => {
    fc.assert(
      fc.property(arb, (ds) => {
        const g = buildGraph(ds);
        const tlcs = tlcsOf(ds);
        const backs = new Map(tlcs.map((t) => [t, walkSet(back(g, t))]));
        const fwds = new Map(tlcs.map((t) => [t, walkSet(forward(g, t))]));
        for (const a of tlcs) for (const b of tlcs) expect(backs.get(b)?.has(a)).toBe(fwds.get(a)?.has(b));
      }),
    );
  });

  it('PBT 4 TE-R1: closure and idempotence, and equal to the reachability oracle', () => {
    fc.assert(
      fc.property(arb, (ds) => {
        const g = buildGraph(ds);
        for (const t of tlcsOf(ds)) {
          for (const [walkFn, dir] of [[back, 'back'], [forward, 'forward']] as const) {
            const s = walkSet(walkFn(g, t));
            for (const x of s) for (const y of walkSet(walkFn(g, x))) expect(s.has(y)).toBe(true);
            expect(walkSet(walkFn(buildGraph(ds), t))).toEqual(s);
            expect(s).toEqual(reach(ds, t, dir));
          }
        }
      }),
    );
  });
});

describe('PBT 5 TE-R3: mass balance', () => {
  it('no transform is flagged on a mass-conserving DAG', () => {
    fc.assert(
      fc.property(arbSupplyDag, (ds) => {
        const g = buildGraph(ds);
        expect(massBalance(g, tlcsOf(ds)).filter((r) => r.flagged)).toEqual([]);
      }),
    );
  });

  it('inflating one output beyond tolerance flags exactly that transform', () => {
    fc.assert(
      fc.property(arbSupplyDag, fc.nat(), fc.integer({ min: 3, max: 50 }), (ds, pick, pct) => {
        const transforms = ds.events.filter((e) => e.cteType === 'transform');
        fc.pre(transforms.length > 0);
        const bad = structuredClone(ds);
        const target = bad.events.filter((e) => e.cteType === 'transform')[pick % transforms.length];
        const out = target?.lots.find((l) => l.role === 'output');
        if (!target || !out) throw new Error('generator made a transform without an output');
        const inLb = target.lots.filter((l) => l.role === 'input').reduce((s, l) => s + (l.quantityLb ?? 0), 0);
        const outLb = target.lots.filter((l) => l.role === 'output').reduce((s, l) => s + (l.quantityLb ?? 0), 0);
        // push total output to (100 + pct)% of input, i.e. at least 3% over: beyond the 2% tolerance
        const add = inLb * (1 + pct / 100) - outLb;
        out.quantity += add;
        out.quantityLb = (out.quantityLb ?? 0) + add;
        const flagged = massBalance(buildGraph(bad), tlcsOf(bad)).filter((r) => r.flagged).map((r) => r.eventId);
        expect(flagged).toEqual([target.id]);
      }),
    );
  });
});

describe('PBT 9 TE-R5: cycle safety', () => {
  it('trace terminates on rework graphs and lists each lot at most once', () => {
    fc.assert(
      fc.property(arbSupplyGraphWithRework, (ds) => {
        const g = buildGraph(ds);
        for (const t of tlcsOf(ds)) {
          const r = trace(g, t, 'both');
          if (!r.ok) throw new Error(r.error.message);
          const listed = r.value.lots.map((l) => l.tlc);
          expect(new Set(listed).size).toBe(listed.length);
          expect(new Set(listed)).toEqual(new Set([...reach(ds, t, 'back'), ...reach(ds, t, 'forward')]));
          expect(r.value.truncated).toBe(false);
        }
      }),
    );
  });
});

// Preservation properties (.kiro/specs/bugfix-auditor-2026-11-30, task 2, Properties 7 and 8). Written
// BEFORE the fix; they encode today's behavior on inputs outside the BFA bug conditions and must pass before
// and after it. PBT 3–5 and 9 above are unchanged.
const scaleOutputs = (ds: Dataset, pct: number): Dataset => ({
  ...ds,
  events: ds.events.map((e) =>
    e.cteType !== 'transform' ? e : { ...e, lots: e.lots.map((l) => (l.role === 'output' && l.quantityLb !== undefined ? { ...l, quantityLb: (l.quantityLb * pct) / 100 } : l)) },
  ),
});
const MASS_BALANCE_KEYS = ['eventId', 'eventTime', 'flagged', 'inputLb', 'locationId', 'outputLb'];
const LOCATION_KEYS = ['locationId', 'name', 'quantityLb', 'side', 'tlcs', 'type'];

describe('BFA preservation: mass balance with pounds on every line (TE-R3.2)', () => {
  it('BFA-R3 / TE-R3.1, TE-R3.2: rows keep exactly today\'s keys and flag output > input × 1.02', () => {
    let flaggedSeen = 0;
    fc.assert(
      fc.property(arbSupplyDag, fc.integer({ min: 50, max: 150 }), (base, pct) => {
        const ds = scaleOutputs(base, pct);
        // outside isBugCondition_R3: every transform line has pounds
        fc.pre(ds.events.every((e) => e.cteType !== 'transform' || e.lots.every((l) => l.quantityLb !== undefined)));
        const byId = new Map(ds.events.map((e) => [e.id, e]));
        for (const row of massBalance(buildGraph(ds), tlcsOf(ds))) {
          const e = byId.get(row.eventId);
          if (!e) throw new Error(`unknown event ${row.eventId}`);
          const inLb = e.lots.reduce((s, l) => (l.role === 'input' ? s + (l.quantityLb ?? 0) : s), 0);
          const outLb = e.lots.reduce((s, l) => (l.role === 'output' ? s + (l.quantityLb ?? 0) : s), 0);
          expect(Object.keys(row).sort()).toEqual(MASS_BALANCE_KEYS);
          expect(row).toEqual({ eventId: e.id, eventTime: e.eventTime, locationId: e.locationId, inputLb: roundLb(inLb), outputLb: roundLb(outLb), flagged: outLb > inLb * 1.02 });
          if (row.flagged) flaggedSeen++;
        }
      }),
    );
    expect(flaggedSeen).toBeGreaterThan(0); // positive control: both branches of the flag were exercised
  });
});

describe('BFA preservation: trace lots and location pounds (TE-R2.2)', () => {
  it('BFA-R5 / TE-R2, TE-R2.2: lots and every location\'s quantityLb equal today\'s formula; non-transform locations carry no split pounds', () => {
    fc.assert(
      fc.property(arbSupplyDag, fc.nat(), (ds, pick) => {
        const g = buildGraph(ds);
        const tlcs = tlcsOf(ds);
        const root = tlcs[pick % tlcs.length] ?? '';
        const r = trace(g, root, 'both');
        if (!r.ok) throw new Error(r.error.message);
        const traced = new Set([...reach(ds, root, 'back'), ...reach(ds, root, 'forward')]);
        expect(new Set(r.value.lots.map((l) => l.tlc))).toEqual(traced);

        // oracle: each lot once per location — the largest, over CTE types, of the sum of its pounds in that CTE type's
        // events at the location (BFC-R8; was: the largest single event) — summed over lots; a location is touched by
        // locationId, fromLocationId or toLocationId
        const lbByLoc = new Map<string, Map<string, Map<string, number>>>();
        const tlcsByLoc = new Map<string, Set<string>>();
        for (const e of ds.events) {
          for (const tlc of new Set(e.lots.map((l) => l.tlc))) {
            if (!traced.has(tlc)) continue;
            for (const loc of new Set([e.locationId, e.fromLocationId, e.toLocationId])) {
              if (!loc) continue;
              const ts = tlcsByLoc.get(loc) ?? new Set<string>();
              ts.add(tlc);
              tlcsByLoc.set(loc, ts);
              const m = lbByLoc.get(loc) ?? new Map<string, Map<string, number>>();
              lbByLoc.set(loc, m);
              if (loc !== e.locationId) continue;
              const lb = e.lots.reduce((s, l) => (l.tlc === tlc ? s + (l.quantityLb ?? 0) : s), 0);
              const perCte = m.get(tlc) ?? new Map<string, number>();
              m.set(tlc, perCte);
              perCte.set(e.cteType, (perCte.get(e.cteType) ?? 0) + lb);
            }
          }
        }
        const expected = [...tlcsByLoc.keys()].sort().map((id) => ({ locationId: id, quantityLb: roundLb([...(lbByLoc.get(id)?.values() ?? [])].reduce((s, perCte) => s + Math.max(0, ...perCte.values()), 0)), tlcs: [...(tlcsByLoc.get(id) ?? [])].sort() }));
        const actual = [...r.value.locations].sort((a, b) => (a.locationId < b.locationId ? -1 : 1));
        expect(actual.map((l) => ({ locationId: l.locationId, tlcs: l.tlcs }))).toEqual(expected.map((x) => ({ locationId: x.locationId, tlcs: x.tlcs })));
        // the oracle adds lots in dataset order, the engine in trace order: float sums may land either side of
        // a rounding boundary, so pounds agree to within one rounding step (0.01 lb)
        actual.forEach((l, i) => expect(Math.abs(l.quantityLb - (expected[i]?.quantityLb ?? Number.NaN))).toBeLessThanOrEqual(0.01 + 1e-9));

        const transformAt = new Set(ds.events.filter((e) => e.cteType === 'transform' && e.lots.some((l) => traced.has(l.tlc))).map((e) => e.locationId));
        const nodes = new Map(r.value.nodes.map((n) => [n.id, n]));
        for (const l of r.value.locations) {
          const n = nodes.get(l.locationId);
          expect(n?.quantityLb).toBe(l.quantityLb);
          if (transformAt.has(l.locationId)) continue;
          // outside isBugCondition_R5: exactly today's keys, no inputLb / outputLb
          expect(Object.keys(l).sort()).toEqual(LOCATION_KEYS);
          expect(n && ('inputLb' in n || 'outputLb' in n)).toBe(false);
        }
      }),
    );
  });
});

// Bug-condition properties (.kiro/specs/bugfix-auditor-2026-11-30, task 3.6, Properties 3 and 5).
describe('BFA-R3: mass balance that cannot be computed (TE-R3.1)', () => {
  it('BFA-R3 / TE-R3.1, GC-8: dropping one line\'s pounds makes exactly that transform unknown and adds exactly one mass_balance_unknown gap', () => {
    fc.assert(
      fc.property(arbSupplyDag, fc.nat(), fc.nat(), (ds, pickEvent, pickLine) => {
        const transforms = ds.events.filter((e) => e.cteType === 'transform');
        fc.pre(transforms.length > 0);
        const bad = structuredClone(ds);
        const target = bad.events.filter((e) => e.cteType === 'transform')[pickEvent % transforms.length];
        const line = target?.lots[pickLine % (target?.lots.length ?? 1)];
        if (!target || !line) throw new Error('generator made an empty transform');
        delete line.quantityLb;

        const before = new Map(massBalance(buildGraph(ds), tlcsOf(ds)).map((r) => [r.eventId, r]));
        const after = massBalance(buildGraph(bad), tlcsOf(bad));
        expect(after.map((r) => r.eventId)).toEqual([...before.keys()]);
        for (const row of after) {
          if (row.eventId !== target.id) {
            expect(row).toEqual(before.get(row.eventId));
            continue;
          }
          expect(row.status).toBe('unknown');
          expect(row.flagged).toBe(false);
          expect(row.unknownLbTlcs).toEqual([line.tlc]);
        }

        const gapsBefore = dataGaps(ds);
        const gapsAfter = dataGaps(bad);
        const unknown = gapsAfter.filter((x) => x.kind === 'mass_balance_unknown');
        expect(gapsBefore.filter((x) => x.kind === 'mass_balance_unknown')).toEqual([]);
        expect(unknown).toHaveLength(1);
        expect(unknown[0]).toMatchObject({ eventId: target.id, locationId: target.locationId, tlc: line.tlc });
        expect(gapsAfter.filter((x) => x.kind !== 'mass_balance_unknown')).toEqual(gapsBefore);
      }),
    );
  });
});

describe('BFA-R5: traced input and output pounds at transform locations (TE-R2.2)', () => {
  it('BFA-R5 / TE-R2.2: inputLb / outputLb are present iff a transform of a traced lot happens at the location, and equal the traced lines\' pounds', () => {
    let splitSeen = 0;
    fc.assert(
      fc.property(arbSupplyDag, fc.nat(), (ds, pick) => {
        const g = buildGraph(ds);
        const tlcs = tlcsOf(ds);
        const root = tlcs[pick % tlcs.length] ?? '';
        const r = trace(g, root, 'both');
        if (!r.ok) throw new Error(r.error.message);
        const traced = new Set(r.value.lots.map((l) => l.tlc));

        // oracle: per location, the traced lines' pounds of transform events there, by role
        const split = new Map<string, { inLb: number; outLb: number }>();
        for (const e of ds.events) {
          if (e.cteType !== 'transform' || !e.lots.some((l) => traced.has(l.tlc))) continue;
          const s = split.get(e.locationId) ?? { inLb: 0, outLb: 0 };
          split.set(e.locationId, s);
          for (const l of e.lots) {
            if (!traced.has(l.tlc)) continue;
            if (l.role === 'input') s.inLb += l.quantityLb ?? 0;
            else if (l.role === 'output') s.outLb += l.quantityLb ?? 0;
          }
        }
        const nodes = new Map(r.value.nodes.map((n) => [n.id, n]));
        for (const l of r.value.locations) {
          const s = split.get(l.locationId);
          const n = nodes.get(l.locationId);
          expect('inputLb' in l).toBe(s !== undefined);
          expect('outputLb' in l).toBe(s !== undefined);
          expect(n?.inputLb).toBe(l.inputLb);
          expect(n?.outputLb).toBe(l.outputLb);
          if (!s) continue;
          splitSeen++;
          // summation order differs from the engine's: agree within one rounding step (0.01 lb)
          expect(Math.abs((l.inputLb ?? Number.NaN) - roundLb(s.inLb))).toBeLessThanOrEqual(0.01 + 1e-9);
          expect(Math.abs((l.outputLb ?? Number.NaN) - roundLb(s.outLb))).toBeLessThanOrEqual(0.01 + 1e-9);
        }
      }),
    );
    expect(splitSeen).toBeGreaterThan(0); // positive control: transform locations were exercised
  });
});
