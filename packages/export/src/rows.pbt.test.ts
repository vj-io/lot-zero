import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildGraph, trace } from '@lotzero/trace';
import { arbSupplyDag, arbSupplyGraphWithRework } from '@lotzero/trace/testing';
import { buildRows, parseCsv, toCsv } from './index';

// PBT 6 (docs/PBT_PLAN.md): export completeness on generated supply chains.
const DAYS = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];
const arbCase = fc.record({
  ds: fc.oneof(arbSupplyDag, arbSupplyGraphWithRework),
  pick: fc.nat(),
  from: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
  to: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
});

describe('PBT 6 export completeness (FX-5)', () => {
  it('FX-R1.1/FX-R2.1/FX-R2.2/FX-R3.3: one row per distinct in-range (event, TLC) pair, no duplicates, sorted', () => {
    let nonEmpty = 0;
    fc.assert(
      fc.property(arbCase, ({ ds, pick, from, to }) => {
        const g = buildGraph(ds);
        const tlcs = [...g.lots.keys()];
        const root = tlcs[pick % tlcs.length] ?? '';
        const t = trace(g, root, 'both');
        if (!t.ok) throw new Error(t.error.message);
        const range = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
        const rows = buildRows(t.value, g.dataset, range);

        // independent oracle: walk every event, keep distinct (event id, TLC) pairs in scope and range
        const inTrace = new Set(t.value.lots.map((l) => l.tlc));
        const pairs = new Map<string, string>();
        for (const e of g.dataset.events) {
          const day = e.eventTime.slice(0, 10);
          if ((from && day < from) || (to && day > to)) continue;
          for (const l of e.lots) if (inTrace.has(l.tlc)) pairs.set(`${e.id}\u0000${l.tlc}`, `${l.tlc}|${e.eventTime}|${e.cteType}`);
        }
        expect(rows).toHaveLength(pairs.size);
        expect(rows.map((r) => `${r['Traceability Lot Code']}|${r['Event Date/Time']}|${r.CTE}`).sort()).toEqual([...pairs.values()].sort());
        expect(new Set(rows.map((r) => JSON.stringify(r))).size).toBe(rows.length);
        for (let i = 1; i < rows.length; i++) {
          const a = rows[i - 1];
          const b = rows[i];
          if (!a || !b) continue;
          const key = (r: typeof a) => [Date.parse(r['Event Date/Time']), r.CTE, r['Traceability Lot Code']] as const;
          const [ta, ca, la] = key(a);
          const [tb, cb, lb] = key(b);
          expect(ta < tb || (ta === tb && (ca < cb || (ca === cb && la <= lb)))).toBe(true);
        }
        // the CSV carries exactly these rows
        expect(parseCsv(toCsv(rows))).toHaveLength(rows.length + 1);
        if (rows.length > 0) nonEmpty++;
      }),
    );
    expect(nonEmpty).toBeGreaterThan(0); // positive control: the property saw real rows
  });
});
