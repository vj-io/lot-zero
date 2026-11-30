import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildGraph, trace } from '@lotzero/trace';
import { arbSupplyDag, arbSupplyGraphWithRework } from '@lotzero/trace/testing';
import type { Dataset } from '@lotzero/core';
import { buildRows, cmp, parseCsv, toCsv, type FdaRow } from './index';

// PBT 6 (docs/PBT_PLAN.md): export completeness on generated supply chains.
const DAYS = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];
const arbCase = fc.record({
  ds: fc.oneof(arbSupplyDag, arbSupplyGraphWithRework),
  pick: fc.nat(),
  from: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
  to: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
});

/** A generated case resolved to its graph, trace, range and rows. */
function runCase({ ds, pick, from, to }: { ds: Dataset; pick: number; from: string | undefined; to: string | undefined }) {
  const g = buildGraph(ds);
  const tlcs = [...g.lots.keys()];
  const root = tlcs[pick % tlcs.length] ?? '';
  const t = trace(g, root, 'both');
  if (!t.ok) throw new Error(t.error.message);
  const range = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const rows = buildRows(t.value, g.dataset, range);
  const inTrace = new Set(t.value.lots.map((l) => l.tlc));
  const inRangeEvents = g.dataset.events.filter((e) => {
    const day = e.eventTime.slice(0, 10);
    return !((from && day < from) || (to && day > to));
  });
  // rows carry no event id; the generator gives every event a unique reference document number (`D-<seq>`)
  const eventOfRef = new Map<string, string>();
  for (const e of g.dataset.events) {
    const ref = e.kdes.ref_doc_number ?? '';
    if (eventOfRef.has(ref)) throw new Error(`generator reused reference document ${ref}`);
    eventOfRef.set(ref, e.id);
  }
  const eventIdOf = (r: FdaRow): string => eventOfRef.get(r['Reference Document Number']) ?? '';
  return { g, rows, inTrace, inRangeEvents, eventIdOf };
}

/** Oracle line selection: a line of an in-trace TLC, or an input line of a transform that touches the trace. */
const listed = (e: Dataset['events'][number], l: Dataset['events'][number]['lots'][number], inTrace: ReadonlySet<string>, touches: boolean): boolean =>
  inTrace.has(l.tlc) || (touches && e.cteType === 'transform' && l.role === 'input');

describe('PBT 6 export completeness (FX-5)', () => {
  it('BFA-R7 / FX-R1.1, FX-R2.1, FX-R2.2, FX-R3.3: rows equal, by (event, TLC, role, unit), the in-range traced lines plus the input lines of in-range transforms touching the trace; every (event, traced TLC) pair covered; no duplicates; sorted by six keys', () => {
    let nonEmpty = 0;
    let outOfTraceSeen = 0;
    fc.assert(
      fc.property(arbCase, (c) => {
        const { rows, inTrace, inRangeEvents, eventIdOf } = runCase(c);

        // independent oracle (superset of today's): walk every in-range event and collect row keys
        const keys = new Set<string>();
        const pairs = new Set<string>(); // today's oracle: distinct in-range (event id, in-trace TLC)
        for (const e of inRangeEvents) {
          const touches = e.lots.some((l) => inTrace.has(l.tlc));
          for (const l of e.lots) {
            if (inTrace.has(l.tlc)) pairs.add(`${e.id}\u0000${l.tlc}`);
            if (listed(e, l, inTrace, touches)) keys.add(`${e.id}\u0000${l.tlc}\u0000${l.role}\u0000${l.uom}`);
          }
        }
        const rowKeys = rows.map((r) => `${eventIdOf(r)}\u0000${r['Traceability Lot Code']}\u0000${r['Lot Role']}\u0000${r['Unit of Measure']}`);
        // rows by key equal the oracle (each key once, so no duplicate keys either)
        expect([...rowKeys].sort()).toEqual([...keys].sort());
        // every (event, in-trace TLC) pair the old oracle required is still covered by at least one row
        const covered = new Set(rows.map((r) => `${eventIdOf(r)}\u0000${r['Traceability Lot Code']}`));
        for (const p of pairs) expect(covered.has(p)).toBe(true);
        // no duplicate rows
        expect(new Set(rows.map((r) => JSON.stringify(r))).size).toBe(rows.length);
        // sorted by event time, CTE, TLC, event id, Lot Role, Unit of Measure (code-unit comparison)
        for (let i = 1; i < rows.length; i++) {
          const a = rows[i - 1];
          const b = rows[i];
          if (!a || !b) continue;
          const order =
            Date.parse(a['Event Date/Time']) - Date.parse(b['Event Date/Time']) ||
            cmp(a.CTE, b.CTE) ||
            cmp(a['Traceability Lot Code'], b['Traceability Lot Code']) ||
            cmp(eventIdOf(a), eventIdOf(b)) ||
            cmp(a['Lot Role'], b['Lot Role']) ||
            cmp(a['Unit of Measure'], b['Unit of Measure']);
          expect(order).toBeLessThan(0);
        }
        // the CSV carries exactly these rows
        expect(parseCsv(toCsv(rows))).toHaveLength(rows.length + 1);
        if (rows.length > 0) nonEmpty++;
        if (rows.some((r) => !inTrace.has(r['Traceability Lot Code']))) outOfTraceSeen++;
      }),
    );
    expect(nonEmpty).toBeGreaterThan(0); // positive control: the property saw real rows
    expect(outOfTraceSeen).toBeGreaterThan(0); // positive control: out-of-trace transform inputs were exercised
  });

  it('BFA-R2 / FX-R2.2: for each (event, TLC, unit), the rows\' Quantity sums to the listed lines\' quantity', () => {
    let splitSeen = 0;
    fc.assert(
      fc.property(arbCase, (c) => {
        const { rows, inTrace, inRangeEvents, eventIdOf } = runCase(c);
        const expected = new Map<string, number>();
        for (const e of inRangeEvents) {
          const touches = e.lots.some((l) => inTrace.has(l.tlc));
          for (const l of e.lots) {
            if (!listed(e, l, inTrace, touches)) continue;
            const k = `${e.id}\u0000${l.tlc}\u0000${l.uom}`;
            expected.set(k, (expected.get(k) ?? 0) + l.quantity);
          }
        }
        const actual = new Map<string, number>();
        const rowsPerKey = new Map<string, number>();
        for (const r of rows) {
          const k = `${eventIdOf(r)}\u0000${r['Traceability Lot Code']}\u0000${r['Unit of Measure']}`;
          actual.set(k, (actual.get(k) ?? 0) + Number(r.Quantity));
          rowsPerKey.set(k, (rowsPerKey.get(k) ?? 0) + 1);
        }
        expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
        // lines and rows are summed in different groupings, so allow float rounding only
        for (const [k, q] of expected) expect(Math.abs((actual.get(k) ?? Number.NaN) - q)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(q)));
        if ([...rowsPerKey.values()].some((n) => n > 1)) splitSeen++;
      }),
    );
    expect(splitSeen).toBeGreaterThan(0); // positive control: a TLC listed in two roles of one event was exercised
  });
});

// Preservation property (.kiro/specs/bugfix-auditor-2026-11-30, task 2, Property 7). Restricted to graphs
// outside every BFA row bug condition: no transform (R1), no TLC on lines of different role or unit in one
// event (R2), and the generator makes no cool or initial_pack event (R6). The oracle encodes today's rule:
// one row per in-range (event, traced TLC), quantities of its lines summed, sorted by event time, CTE, TLC,
// event id. Must pass before and after the fix.
const outsideRowBugConditions = (ds: Dataset): boolean =>
  ds.events.every((e) => {
    if (e.cteType === 'transform' || e.cteType === 'cool' || e.cteType === 'initial_pack') return false;
    const kinds = new Map<string, string>();
    for (const l of e.lots) {
      const k = `${l.role}\u0000${l.uom}`;
      if ((kinds.get(l.tlc) ?? k) !== k) return false;
      kinds.set(l.tlc, k);
    }
    return true;
  });

describe('BFA preservation: FDA rows outside the bug conditions (FX-5)', () => {
  it('BFA-R1, BFA-R2 / FX-R1.1, FX-R2.1, FX-R2.2: rows equal today\'s one-row-per-(event, traced TLC) oracle, in today\'s order', () => {
    let nonEmpty = 0;
    const arb = fc.record({
      ds: arbSupplyDag.filter(outsideRowBugConditions),
      pick: fc.nat(),
      from: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
      to: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
    });
    fc.assert(
      fc.property(arb, ({ ds, pick, from, to }) => {
        const g = buildGraph(ds);
        const tlcs = [...g.lots.keys()];
        const root = tlcs[pick % tlcs.length] ?? '';
        const t = trace(g, root, 'both');
        if (!t.ok) throw new Error(t.error.message);
        const range = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
        const inTrace = new Set(t.value.lots.map((l) => l.tlc));

        const expected: { at: number; cte: string; tlc: string; id: string; cells: string[] }[] = [];
        for (const e of g.dataset.events) {
          const day = e.eventTime.slice(0, 10);
          if ((from && day < from) || (to && day > to)) continue;
          const byTlc = new Map<string, { role: string; uom: string; quantity: number }>();
          for (const l of e.lots) {
            if (!inTrace.has(l.tlc)) continue;
            const cur = byTlc.get(l.tlc);
            if (cur) cur.quantity += l.quantity;
            else byTlc.set(l.tlc, { role: l.role, uom: l.uom, quantity: l.quantity });
          }
          for (const [tlc, x] of byTlc) {
            expected.push({ at: Date.parse(e.eventTime), cte: e.cteType, tlc, id: e.id, cells: [e.cteType, tlc, x.role, String(x.quantity), x.uom, e.eventTime, e.kdes.ref_doc_number ?? ''] });
          }
        }
        expected.sort((a, b) => a.at - b.at || cmp(a.cte, b.cte) || cmp(a.tlc, b.tlc) || cmp(a.id, b.id));

        const rows = buildRows(t.value, g.dataset, range);
        const project = (r: FdaRow) => [r.CTE, r['Traceability Lot Code'], r['Lot Role'], r.Quantity, r['Unit of Measure'], r['Event Date/Time'], r['Reference Document Number']];
        expect(rows.map(project)).toEqual(expected.map((x) => x.cells));
        if (rows.length > 0) nonEmpty++;
      }),
    );
    expect(nonEmpty).toBeGreaterThan(0); // positive control: the property saw real rows
  });
});
