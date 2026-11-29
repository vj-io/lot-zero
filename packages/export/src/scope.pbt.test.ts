import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ScopeResult } from '@lotzero/core';
import { buildGraph } from '@lotzero/trace';
import { arbSupplyDag, arbSupplyGraphWithRework } from '@lotzero/trace/testing';
import { scopeShrink } from './index';

// PBT 8 (docs/PBT_PLAN.md): scope monotonicity on generated supply chains, with and without rework cycles.
const subset = (a: string[], b: string[]) => a.every((x) => b.includes(x));

describe('PBT 8 scope monotonicity (FX-7)', () => {
  it('FX-R6.2: lot-level stores ⊆ SKU-level stores, lot-level lots ⊆ SKU-level lots, lot lbs ≤ SKU lbs', () => {
    let wider = 0;
    fc.assert(
      fc.property(fc.oneof(arbSupplyDag, arbSupplyGraphWithRework), fc.nat(), fc.integer({ min: 0, max: 30 }), (ds, pick, windowDays) => {
        const g = buildGraph(ds);
        const tlcs = [...g.lots.keys()];
        const r = scopeShrink(g, tlcs[pick % tlcs.length] ?? '', windowDays);
        if (!r.ok) throw new Error(r.error.message);
        const s = ScopeResult.parse(r.value);
        expect(subset(s.lotLevel.storeIds, s.skuLevel.storeIds)).toBe(true);
        expect(subset(s.lotLevel.lots, s.skuLevel.lots)).toBe(true);
        expect(s.lotLevel.lbs).toBeLessThanOrEqual(s.skuLevel.lbs);
        expect(s.shrinkPct).toBeGreaterThanOrEqual(0);
        expect(s.shrinkPct).toBeLessThanOrEqual(100);
        expect(s.lotLevel.stores).toBe(s.lotLevel.storeIds.length);
        if (s.lotLevel.stores > 0 && s.skuLevel.lots.length > s.lotLevel.lots.length) wider++;
      }),
    );
    expect(wider).toBeGreaterThan(0); // positive control: some cases had a real SKU-level superset
  });
});
