import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Dataset } from '@lotzero/core';
import { back, buildGraph, forward, massBalance, trace } from './index';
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
