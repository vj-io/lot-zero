import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, Dataset } from '@lotzero/core';
import { buildGraph, dataGaps, massBalance, trace } from './index';
// relative import: @lotzero/seed depends on @lotzero/trace (same as trace.test.ts)
import { generateSeed, SCENARIO_TLC } from '../../seed/src/index';

// Preservation tests (Property 12): the seed 412 outputs outside the bug conditions. Passing on the unfixed code, and still after the fix.
// The digests below were taken from the unfixed code.

const digest = (x: unknown): string => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const ds = generateSeed(412);
const g = buildGraph(ds);

describe('BFC-R8 preservation: seed location pounds (TE-R2.2)', () => {
  it('BFC-R8: the scenario trace pounds and stores equal the unfixed values (TE-R2.2)', () => {
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error(t.error.message);
    expect(digest(t.value.locations)).toBe('b31265f23ea4fba9');
    expect(t.value.locations.filter((l) => l.type === 'store').length).toBe(25); // scopeShrink: 25 stores for TLC-ROM-0412
  });
  it('BFC-R8: every lot of the seed traces to the same locations and pounds (TE-R2.2)', () => {
    const all = ds.lots.map((l) => {
      const t = trace(g, l.tlc, 'both');
      return t.ok ? t.value.locations : [];
    });
    expect(digest(all)).toBe('a9c351357f4f1229');
  });
});

describe('BFC-R12 preservation: seed mass balance and data gaps (TE-R3.2)', () => {
  it('BFC-R12: ev-04266 stays flagged at 1,640 lb in and 1,734 lb out, the other rows unflagged (TE-R3.2)', () => {
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error(t.error.message);
    const row = t.value.massBalance.find((r) => r.eventId === 'ev-04266');
    expect(row).toMatchObject({ inputLb: 1640, outputLb: 1734, flagged: true });
    expect(t.value.massBalance.filter((r) => r.flagged).map((r) => r.eventId)).toEqual(['ev-04266']);
    expect(digest(t.value.massBalance)).toBe('f2a33b05897ea2ce');
    expect(digest(massBalance(g, ds.lots.map((l) => l.tlc)))).toBe('19bb5f77bffe089e');
  });
  it('BFC-R12: the seed data gaps equal the unfixed values (TE-R3.2)', () => {
    // BFS-R6 rewrote the gap sentences (no record ids, separators); every other field is pinned as on the unfixed code
    // (structural digest computed on HEAD's engine; its full digest there was d5a4236644563085)
    expect(digest(dataGaps(ds).map(({ message: _m, ...rest }) => rest))).toBe('2aeb21583a84f5e6');
    expect(dataGaps(ds)).toHaveLength(54);
  });
  it('BFC-R12: a transform with inputs flags exactly when output exceeds input by more than the tolerance (TE-R3.2)', () => {
    const tf = (inLb: number, outLb: number): Dataset => ({
      ...ds,
      events: [
        {
          id: 'tf-x',
          tenantId: 'demo',
          cteType: 'transform',
          epcisType: 'TransformationEvent',
          eventTime: '2026-11-01T10:00:00-08:00',
          locationId: ds.locations[0]?.id ?? 'x',
          lots: [
            { tlc: 'in', role: 'input', quantity: inLb, uom: 'LB', quantityLb: inLb },
            { tlc: 'out', role: 'output', quantity: outLb, uom: 'LB', quantityLb: outLb },
          ],
          kdes: {},
          sourceFormat: 'csv',
          confidence: 1,
        } satisfies CanonicalEvent,
      ],
    });
    expect(massBalance(buildGraph(tf(100, 102)), ['in'])[0]?.flagged).toBe(false);
    expect(massBalance(buildGraph(tf(100, 103)), ['in'])[0]?.flagged).toBe(true);
    expect(massBalance(buildGraph(tf(100, 90)), ['in'])[0]?.flagged).toBe(false);
  });
});

describe('BFC-R7 preservation: gaps for existing partners and unknown TLCs (GC-R2.1, TE-R4.2)', () => {
  it('BFC-R7: each seed partner keeps its gaps, a clean partner none (GC-R2.1)', () => {
    const per = ds.partners.map((p) => {
      const r = dataGaps(ds, p.id) as unknown;
      const list = (Array.isArray(r) ? r : (r as { ok: boolean; value: unknown }).value) as { message: string }[];
      // BFS-R6: messages reworded; every other field pinned (structural digest computed on HEAD's engine)
      return [p.id, list.map(({ message: _m, ...rest }) => rest)];
    });
    expect(per.length).toBeGreaterThan(0);
    expect(digest(per)).toBe('ab92b81869e1e5fe');
  });
  it('BFC-R7: trace on an unknown TLC stays NOT_FOUND (TE-R4.2)', () => {
    expect(trace(g, 'TLC-NOPE-0000', 'both')).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});
