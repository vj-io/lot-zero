import { describe, expect, it } from 'vitest';
import { ScopeResult, type Dataset, type Location } from '@lotzero/core';
import { buildGraph } from '@lotzero/trace';
import { scopeShrink } from './index';
import { ev, lb, T } from './test-fixtures';

// Hand-computed oracle. KIT lots made from raw lots; K1 is the only lot downstream of the root R1.
//   K1 (11-10): ship D→S1 100 lb + receive S1 90 lb (the receipt counts) · ship D→S2 50 lb, no receipt (the ship counts)
//   K2 (11-12 at 23:30 −08:00, local date 11-12): receive S3 30 lb
//   K3 (11-20): receive S4 1000 lb · B1 (BAG, 11-11): receive S4 500 lb · RAW lots also reach a store (raw, never counted)
//   K9: an orphan KIT lot with no transform, received at S2 4 lb
const store = (id: string): Location => ({ id, tenantId: T, name: id, type: 'store' });
function dataset(): Dataset {
  const t = (d: string, h = '09') => `2026-11-${d}T${h}:00:00-08:00`;
  const xf = (id: string, d: string, input: string, output: string, h?: string) => ev(id, 'transform', t(d, h), 'X', [lb(input, 100, 'input'), lb(output, 100, 'output')], {});
  const move = (id: string, cte: 'ship' | 'receive', tlc: string, to: string, qty: number) =>
    ev(id, cte, t('25'), cte === 'ship' ? 'D' : to, [lb(tlc, qty)], {}, { fromLocationId: 'D', toLocationId: to });
  return {
    locations: [{ id: 'X', tenantId: T, name: 'Plant', type: 'processor' }, { id: 'D', tenantId: T, name: 'DC', type: 'dc' }, ...['S1', 'S2', 'S3', 'S4'].map(store)],
    lots: [
      ...['R1', 'R2'].map((tlc) => ({ tenantId: T, tlc, productName: 'Raw', sku: 'RAW', isOrphan: false })),
      ...['K1', 'K2', 'K3'].map((tlc) => ({ tenantId: T, tlc, productName: 'Kit', sku: 'KIT', isOrphan: false })),
      { tenantId: T, tlc: 'B1', productName: 'Bag', sku: 'BAG', isOrphan: false },
      { tenantId: T, tlc: 'K9', productName: 'Kit', sku: 'KIT', isOrphan: true },
    ],
    events: [
      xf('x1', '10', 'R1', 'K1'),
      xf('x2', '12', 'R2', 'K2', '23'),
      xf('x3', '20', 'R2', 'K3'),
      xf('x4', '11', 'R2', 'B1'),
      move('m1', 'ship', 'K1', 'S1', 100),
      move('m2', 'receive', 'K1', 'S1', 90),
      move('m3', 'ship', 'K1', 'S2', 50),
      move('m4', 'receive', 'K2', 'S3', 30),
      move('m5', 'receive', 'K3', 'S4', 1000),
      move('m6', 'receive', 'B1', 'S4', 500),
      move('m7', 'receive', 'R1', 'S4', 7),
      move('m8', 'receive', 'K9', 'S2', 4),
    ],
    products: [
      { sku: 'RAW', name: 'Raw', kind: 'raw' },
      { sku: 'KIT', name: 'Kit', kind: 'finished' },
      { sku: 'BAG', name: 'Bag', kind: 'finished' },
    ],
    partners: [],
  };
}
const g = buildGraph(dataset());
const scope = (tlc: string, w?: number) => {
  const r = scopeShrink(g, tlc, w);
  if (!r.ok) throw new Error(r.error.message);
  return ScopeResult.parse(r.value);
};

describe('scopeShrink (FX-7)', () => {
  it('FX-R6.1: lot level = finished lots downstream; pounds from receipts, or ships with no receipt', () => {
    const r = scope('R1');
    expect(r.lotLevel).toEqual({ lbs: 140, stores: 2, lots: ['K1'], storeIds: ['S1', 'S2'] });
    expect(r.skus).toEqual(['KIT']);
    expect(r.windowDays).toBe(3);
  });

  it('FX-R6.1: SKU level = same-SKU lots made within ±3 days (local dates), other SKUs and dates excluded', () => {
    const r = scope('R1');
    expect(r.skuLevel).toEqual({ lbs: 170, stores: 3, lots: ['K1', 'K2'], storeIds: ['S1', 'S2', 'S3'] });
  });

  it('FX-R6.3: shrinkPct = (1 − lot lbs / SKU lbs) × 100', () => {
    expect(scope('R1').shrinkPct).toBeCloseTo((1 - 140 / 170) * 100, 10);
  });

  it('FX-R6.1: the window is honoured at its edges (0, 2, 10 days)', () => {
    expect(scope('R1', 0).skuLevel.lots).toEqual(['K1']);
    expect(scope('R1', 0).shrinkPct).toBe(0);
    expect(scope('R1', 2).skuLevel.lots).toEqual(['K1', 'K2']); // 11-12 local, not 11-13 UTC
    expect(scope('R1', 10).skuLevel).toEqual({ lbs: 1170, stores: 4, lots: ['K1', 'K2', 'K3'], storeIds: ['S1', 'S2', 'S3', 'S4'] });
  });

  it('a finished root is its own lot-level set', () => {
    expect(scope('K1').lotLevel.lots).toEqual(['K1']);
    expect(scope('K2').lotLevel).toEqual({ lbs: 30, stores: 1, lots: ['K2'], storeIds: ['S3'] });
  });

  it('FX-R6.2: a finished lot with no production date (a received orphan) is still in its own SKU-level set', () => {
    const r = scope('K9');
    expect(r.lotLevel).toEqual({ lbs: 4, stores: 1, lots: ['K9'], storeIds: ['S2'] });
    expect(r.skuLevel).toEqual(r.lotLevel);
  });

  it('a lot with nothing finished downstream has zero scope and shrinkPct 0', () => {
    const r = scope('B1');
    expect(r.lotLevel.lots).toEqual(['B1']);
    const raw = scopeShrink(buildGraph({ ...dataset(), events: [] }), 'R1');
    expect(raw.ok && raw.value).toMatchObject({ lotLevel: { lbs: 0, stores: 0, lots: [] }, skuLevel: { lbs: 0, stores: 0 }, shrinkPct: 0, skus: [] });
  });

  it('TE-R4.2: unknown TLC → err NOT_FOUND', () => {
    expect(scopeShrink(g, 'NOPE')).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });

  it('review L2: production dates are collected in linear time (many transforms of one lot)', () => {
    // one finished lot made by 30,000 transforms: the old spread-per-event copy was quadratic (~4.5e8 element copies)
    const n = 30_000;
    const ds = dataset();
    const big: Dataset = {
      ...ds,
      events: [...ds.events, ...Array.from({ length: n }, (_, i) => ev(`bx${i}`, 'transform', `2026-11-${String(10 + (i % 3)).padStart(2, '0')}T09:00:00-08:00`, 'X', [lb('R1', 1, 'input'), lb('K1', 1, 'output')], {}))],
    };
    const bg = buildGraph(big);
    const t0 = performance.now();
    const r = scopeShrink(bg, 'R1');
    const ms = performance.now() - t0;
    expect(r.ok && r.value.skuLevel.lots).toEqual(['K1', 'K2']); // same answer as the small dataset (dates 11-10..11-12)
    // ponytail: a wall-clock bound; linear takes tens of ms here, the quadratic copy took seconds
    expect(ms).toBeLessThan(1500);
  });
});
