import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { roundLb } from '@lotzero/core';
import { holdLists, NO_RECEIPT_NOTE } from './holds';
import { arbHoldDataset, caseOf, refHolds } from './holds.testing';

const NUM_RUNS = 100;
const lt = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

describe('Hold Lists properties (RA-R9.1)', () => {
  it('RA-R1.3 / RA-R1.4: scope is exactly the affected DCs and stores, once each', () => {
    // Feature: recall-action-pack, Property 1: Hold List scope is exactly the affected DCs and stores, once each
    fc.assert(
      fc.property(arbHoldDataset, (c) => {
        const { ds, trace } = caseOf(c);
        const lists = holdLists(trace, ds);
        const expected = [...new Set(trace.locations.filter((t) => (t.side === 'root' || t.side === 'forward') && (t.type === 'dc' || t.type === 'store')).map((t) => t.locationId))];
        const ids = lists.map((l) => l.locationId);
        expect(new Set(ids).size).toBe(ids.length);
        expect([...ids].sort(lt)).toEqual([...expected].sort(lt));
        for (const l of lists) {
          expect(['dc', 'store']).toContain(l.type);
          const t = trace.locations.find((x) => x.locationId === l.locationId);
          expect(t).toBeDefined();
          expect(t?.side).not.toBe('back');
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('RA-R1.5 / RA-R1.6 / RA-R2.3: lines cover exactly the listable lots with a counted event', () => {
    // Feature: recall-action-pack, Property 2: Lines cover exactly the listable lots with a counted event
    let lineCases = 0;
    let emptyCases = 0;
    fc.assert(
      fc.property(arbHoldDataset, (c) => {
        const { ds, trace } = caseOf(c);
        const listable = new Set(trace.lots.filter((l) => l.side !== 'back').map((l) => l.tlc));
        const lists = holdLists(trace, ds);
        const pairs = lists.flatMap((l) => l.lines.map((x) => `${l.locationId}|${x.tlc}`));
        for (const l of lists) for (const x of l.lines) expect(listable.has(x.tlc)).toBe(true);
        const expected = refHolds(trace, ds).flatMap((l) => [...new Set(l.lines.map((x) => x.tlc))].map((t) => `${l.locationId}|${t}`));
        expect([...new Set(pairs)].sort(lt)).toEqual([...new Set(expected)].sort(lt));
        for (const l of lists) {
          expect(l.lines.length === 0).toBe(l.note === NO_RECEIPT_NOTE);
          if (l.lines.length === 0) emptyCases++;
          else lineCases++;
        }
      }),
      { numRuns: NUM_RUNS },
    );
    expect(lineCases).toBeGreaterThan(0);
    expect(emptyCases).toBeGreaterThan(0);
  });

  it('RA-R2.1 / RA-R2.2 / RA-R2.4: line content matches the naive model', () => {
    // Feature: recall-action-pack, Property 3: Line content matches the naive model
    let nullLb = 0;
    let shipCounted = 0;
    let multiUnit = 0;
    fc.assert(
      fc.property(arbHoldDataset, (c) => {
        const { ds, trace } = caseOf(c);
        const lists = holdLists(trace, ds);
        const ref = refHolds(trace, ds);
        expect(lists.map((l) => ({ id: l.locationId, name: l.name, type: l.type, lines: l.lines }))).toEqual(
          ref.map((l) => ({ id: l.locationId, name: l.name, type: l.type, lines: l.lines })),
        );
        for (const l of lists) {
          for (const x of l.lines) {
            if (x.lb === null) nullLb++;
            if (x.via === 'ship') shipCounted++;
          }
          if (new Set(l.lines.map((x) => x.uom)).size > 1) multiUnit++;
        }
      }),
      { numRuns: NUM_RUNS },
    );
    expect(nullLb).toBeGreaterThan(0);
    expect(shipCounted).toBeGreaterThan(0);
    expect(multiUnit).toBeGreaterThan(0);
  });

  it('RA-R1.7 / RA-R2.7: deterministic ordering', () => {
    // Feature: recall-action-pack, Property 4: Deterministic ordering
    fc.assert(
      fc.property(arbHoldDataset, (c) => {
        const { ds, trace } = caseOf(c);
        const lists = holdLists(trace, ds);
        const rank = { dc: 0, store: 1 } as const;
        for (let i = 1; i < lists.length; i++) {
          const a = lists[i - 1];
          const b = lists[i];
          if (a === undefined || b === undefined) continue;
          expect(rank[a.type] - rank[b.type] || lt(a.name, b.name) || lt(a.locationId, b.locationId)).toBeLessThanOrEqual(0);
        }
        for (const l of lists) {
          for (let i = 1; i < l.lines.length; i++) {
            const a = l.lines[i - 1];
            const b = l.lines[i];
            if (a === undefined || b === undefined) continue;
            expect(Date.parse(a.receivedAt) - Date.parse(b.receivedAt) || lt(a.tlc, b.tlc) || lt(a.uom, b.uom)).toBeLessThanOrEqual(0);
          }
        }
        expect(holdLists(trace, ds)).toEqual(lists);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('RA-R2.6: totals are the fold of the list\'s own lines', () => {
    // Feature: recall-action-pack, Property 5: Totals are the fold of the list's own lines
    fc.assert(
      fc.property(arbHoldDataset, (c) => {
        const { ds, trace } = caseOf(c);
        for (const l of holdLists(trace, ds)) {
          expect(l.totals.lots).toBe(new Set(l.lines.map((x) => x.tlc)).size);
          const uoms = [...new Set(l.lines.map((x) => x.uom))].sort(lt);
          expect(l.totals.quantityByUom.map((q) => q.uom)).toEqual(uoms);
          for (const q of l.totals.quantityByUom) {
            expect(q.quantity).toBe(l.lines.filter((x) => x.uom === q.uom).reduce((s, x) => s + x.quantity, 0));
          }
          expect(l.totals.lb).toBe(roundLb(l.lines.reduce((s, x) => s + (x.lb ?? 0), 0)));
          expect(l.totals.lbComplete).toBe(l.lines.every((x) => x.lb !== null));
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
