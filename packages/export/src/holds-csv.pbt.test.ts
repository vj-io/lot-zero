import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Dataset } from '@lotzero/core';
import { parseCsv } from './csv';
import { holdLists } from './holds';
import { HOLD_COLUMNS, holdRows, toHoldListsCsv } from './holds-csv';
import { arbHoldDataset, caseOf } from './holds.testing';
import { neutralise } from './sanitize';

const PREFIXES = ['=', '+', '-', '@', '\t', '\r', ''] as const;
const arbPrefixes = fc.array(fc.nat(PREFIXES.length - 1), { minLength: 1, maxLength: 8 });

/** Prefix location names, product names and ref_doc_type values with formula characters (or nothing). */
function hostile(ds: Dataset, picks: number[]): Dataset {
  let i = 0;
  const p = (s: string): string => `${PREFIXES[picks[i++ % picks.length] ?? 0] ?? ''}${s}`;
  return {
    ...ds,
    locations: ds.locations.map((l) => ({ ...l, name: p(l.name) })),
    lots: ds.lots.map((l) => ({ ...l, productName: p(l.productName) })),
    events: ds.events.map((e) => ({ ...e, kdes: { ...e.kdes, ref_doc_type: p(e.kdes.ref_doc_type ?? 'ASN') } })),
  };
}

describe('Hold Lists CSV properties (RA-R9.2)', () => {
  it('RA-R3.6: CSV round-trips to the neutralised rows', () => {
    // Feature: recall-action-pack, Property 6: CSV round-trips to the neutralised rows
    let neutralised = 0;
    fc.assert(
      fc.property(arbHoldDataset, arbPrefixes, (c, picks) => {
        const { ds, root, trace } = caseOf({ ...c, ds: hostile(c.ds, picks) });
        const lists = holdLists(trace, ds);
        const rows = holdRows(lists, root);
        const parsed = parseCsv(toHoldListsCsv(lists, root));
        expect(parsed[0]).toEqual([...HOLD_COLUMNS]);
        expect(parsed.slice(1)).toEqual(rows.map((r) => HOLD_COLUMNS.map((col) => neutralise(r[col]))));
        expect(rows).toHaveLength(lists.reduce((n, l) => n + Math.max(1, l.lines.length), 0));
        const lines = lists.flatMap((l) => l.lines);
        expect(rows.filter((r) => r['Traceability Lot Code'] !== '').map((r) => r.Pounds === '')).toEqual(lines.map((l) => l.lb === null));
        for (const cells of parsed.slice(1)) {
          for (const cell of cells) {
            expect(cell).not.toMatch(/^[=+\-@\t\r]/);
            expect(cell).not.toContain('N/A');
          }
        }
        for (const r of rows) for (const col of HOLD_COLUMNS) if (neutralise(r[col]) !== r[col]) neutralised++;
      }),
      { numRuns: 100 },
    );
    expect(neutralised).toBeGreaterThan(0);
  });
});
