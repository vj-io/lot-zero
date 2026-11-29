import { describe, expect, it } from 'vitest';
import { toPounds } from './units';
import { mergeDataset } from './session';

describe('toPounds (TE-R2, TE-R3)', () => {
  it('converts LB, KG and OZ directly', () => {
    expect(toPounds(10, 'lb')).toEqual({ ok: true, value: 10 });
    expect(toPounds(1, 'KG').ok && toPounds(1, 'KG')).toMatchObject({ value: expect.closeTo(2.2046, 3) });
    expect(toPounds(32, 'OZ')).toEqual({ ok: true, value: 2 });
  });
  it('needs the product master for CA and EA', () => {
    expect(toPounds(2, 'CA', { caseWeightLb: 9 })).toEqual({ ok: true, value: 18 });
    expect(toPounds(2, 'CA')).toMatchObject({ ok: false, error: { code: 'MISSING_PRODUCT_WEIGHT' } });
    expect(toPounds(4, 'EA', { eachWeightLb: 0.75 })).toEqual({ ok: true, value: 3 });
  });
  it('rejects unknown units', () => {
    expect(toPounds(1, 'BUSHEL')).toMatchObject({ ok: false, error: { code: 'UNKNOWN_UOM' } });
  });
});

describe('mergeDataset (TE-R8)', () => {
  const seed = {
    locations: [{ id: 'loc-1', tenantId: 'demo', name: 'A', type: 'farm' as const }],
    lots: [{ tenantId: 'demo', tlc: 'TLC-1', productName: 'P', isOrphan: false }],
    events: [],
    products: [],
    partners: [],
  };
  const sid = 'sess_00000000-0000-4000-8000-000000000000';
  it('adds session rows but never replaces seed rows or accepts other tenants', () => {
    const merged = mergeDataset(seed, {
      id: sid,
      createdAt: '2026-11-28T00:00:00Z',
      locations: [
        { id: 'loc-1', tenantId: sid, name: 'HIJACK', type: 'farm' },
        { id: 'loc-2', tenantId: sid, name: 'B', type: 'dc' },
        { id: 'loc-3', tenantId: 'demo', name: 'FORGED', type: 'dc' },
      ],
      lots: [],
      events: [],
    });
    expect(merged.locations.map((l) => l.name)).toEqual(['A', 'B']);
  });
});

describe('Tlc schema (FX-R4.2)', () => {
  it('rejects control characters and unpaired surrogates, accepts ordinary codes', async () => {
    const { Tlc } = await import('./model');
    expect(Tlc.safeParse('TLC-ROM-0412').success).toBe(true);
    expect(Tlc.safeParse('TLC-ÄÖ-01').success).toBe(true);
    expect(Tlc.safeParse('y\udc00').success).toBe(false);
    expect(Tlc.safeParse('a\u0007b').success).toBe(false);
  });
});
