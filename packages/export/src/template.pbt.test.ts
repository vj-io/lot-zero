import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildGraph, trace } from '@lotzero/trace';
import { arbSupplyDag, arbSupplyGraphWithRework } from '@lotzero/trace/testing';
import type { CteType, Dataset, LotRole } from '@lotzero/core';
import {
  buildRows,
  buildTemplateSheets,
  CTE_SHEET,
  DATE_COLUMNS,
  EMPTY_COLUMNS,
  EXTENSION_COLUMNS,
  FDA_COLUMNS,
  parseFdaDate,
  eventDay,
  ROW_KEY_COLUMNS,
  TEMPLATE_COLUMN_IDS,
  TEMPLATE_SHEET_NAMES,
  toFdaDate,
  type ColumnId,
  type TemplateSheet,
} from './index';
import { sixCteDataset, sixCteTrace } from './test-fixtures';

const DAYS = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];
const arbCase = fc.record({
  ds: fc.oneof(arbSupplyDag, arbSupplyGraphWithRework),
  pick: fc.nat(),
  from: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
  to: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
});
type Case = { ds: Dataset; pick: number; from: string | undefined; to: string | undefined };

/** A generated case resolved to its trace, rows and template sheets (the runCase pattern of rows.pbt.test.ts). */
function runCase({ ds, pick, from, to }: Case) {
  const g = buildGraph(ds);
  const tlcs = [...g.lots.keys()];
  const root = tlcs[pick % tlcs.length] ?? '';
  const t = trace(g, root, 'both');
  if (!t.ok) throw new Error(t.error.message);
  const range = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const eventOfRef = new Map(g.dataset.events.map((e) => [e.kdes.ref_doc_number ?? '', e]));
  const product = new Map<string, string>();
  for (const l of g.dataset.lots) if (!product.has(l.tlc)) product.set(l.tlc, l.productName);
  for (const l of t.value.lots) product.set(l.tlc, l.productName);
  return { rows: buildRows(t.value, g.dataset, range), sheets: buildTemplateSheets(t.value, g.dataset, range), eventOfRef, product };
}

const get = (s: TemplateSheet, r: readonly string[], id: ColumnId): string => r[TEMPLATE_COLUMN_IDS[s.name].indexOf(id)] ?? '';
const roleOf = (s: TemplateSheet, r: readonly string[]): LotRole => get(s, r, 'x.role') as LotRole;
const CTES: CteType[] = ['harvest', 'cool', 'initial_pack', 'ship', 'receive', 'transform'];

describe('FDA template sheets on generated supply chains', () => {
  // Feature: fda-template-export, Property 1: Row conservation and order
  it('FXT-R2.2, FXT-R2.3, FXT-R10.1 / FX-R2.1, FX-R2.2: every sortable row appears exactly once, on its CTE sheet, in the same order', () => {
    let nonEmpty = 0;
    let transformRows = 0;
    fc.assert(
      fc.property(arbCase, (c) => {
        const { rows, sheets } = runCase(c);
        for (const cte of CTES) {
          const s = sheets.find((x) => x.name === CTE_SHEET[cte]);
          if (!s) throw new Error(`missing sheet for ${cte}`);
          const want = rows.filter((r) => r.CTE === cte).map((r) => [r['Traceability Lot Code'], r['Lot Role'], r.Quantity, r['Unit of Measure'], r['Event Date/Time'], r['Reference Document Number'], r['Record Source Format'], r['Extraction Confidence']]);
          const got = s.rows.map((r) => {
            const k = ROW_KEY_COLUMNS(s.name, roleOf(s, r));
            return [get(s, r, 'x.tlc'), get(s, r, 'x.role'), get(s, r, k.qty), get(s, r, k.uom), get(s, r, 'x.time'), get(s, r, k.ref), get(s, r, 'x.format'), get(s, r, 'x.confidence')];
          });
          expect(got).toEqual(want);
          if (cte === 'transform') transformRows += got.length;
        }
        expect(sheets.reduce((n, s) => n + s.rows.length, 0)).toBe(rows.length);
        if (rows.length > 0) nonEmpty++;
      }),
      { numRuns: 100 },
    );
    expect(nonEmpty).toBeGreaterThan(0);
    expect(transformRows).toBeGreaterThan(0);
  });

  // Feature: fda-template-export, Property 2: Sheet list and header rows (pure half)
  it('FXT-R1.1, FXT-R1.2, FXT-R1.3: six CTE sheets in order with FDA headings then the extension columns; every row full width', () => {
    fc.assert(
      fc.property(arbCase, (c) => {
        const { sheets } = runCase(c);
        expect(sheets.map((s) => s.name)).toEqual(TEMPLATE_SHEET_NAMES.slice(1));
        for (const s of sheets) {
          expect(s.headers).toEqual([...FDA_COLUMNS[s.name].map(([, h]) => h), ...EXTENSION_COLUMNS]);
          for (const r of s.rows) expect(r.length).toBe(s.headers.length);
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: fda-template-export, Property 3: No made-up values
  it('FXT-R3.2, FXT-R3.6, FXT-R3.11, FXT-R10.3: no "N/A"; columns LOT ZERO holds no data for are empty; product names come from the lot', () => {
    const NAME_COLS: ColumnId[] = ['pd.name', 'in.name', 'out.name', 'commodity', 'in.commodity'];
    fc.assert(
      fc.property(arbCase, (c) => {
        const { sheets, product } = runCase(c);
        for (const s of sheets) {
          for (const r of s.rows) {
            for (const cell of r) expect(cell).not.toContain('N/A');
            for (const id of EMPTY_COLUMNS[s.name]) expect(get(s, r, id)).toBe('');
            for (const id of NAME_COLS) {
              const v = get(s, r, id);
              if (v !== '') expect(v).toBe(product.get(get(s, r, 'x.tlc')) ?? '');
            }
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: fda-template-export, Property 4: Transformation rows split by role
  it('FXT-R3.8: Transformation input rows fill the incoming-food columns and the new TLCs; output rows fill the produced-food columns', () => {
    const IN: ColumnId[] = ['in.tlc', 'in.name', 'in.qty', 'in.uom'];
    let inputs = 0;
    fc.assert(
      fc.property(arbCase, (c) => {
        const { sheets, eventOfRef } = runCase(c);
        const s = sheets.find((x) => x.name === 'Transformation');
        if (!s) throw new Error('missing Transformation');
        for (const r of s.rows) {
          const tlc = get(s, r, 'x.tlc');
          if (roleOf(s, r) === 'input') {
            inputs++;
            const e = eventOfRef.get(get(s, r, 'ref.number'));
            const outs = [...new Set((e?.lots ?? []).filter((l) => l.role === 'output').map((l) => l.tlc))].join('; ');
            expect(get(s, r, 'in.tlc')).toBe(tlc);
            expect(get(s, r, 'in.qty')).not.toBe('');
            expect(get(s, r, 'in.uom')).not.toBe('');
            expect(get(s, r, 'out.tlc')).toBe(outs);
            for (const id of ['out.name', 'out.qty', 'out.uom'] as const) expect(get(s, r, id)).toBe('');
          } else {
            expect(get(s, r, 'out.tlc')).toBe(tlc);
            expect(get(s, r, 'out.qty')).not.toBe('');
            expect(get(s, r, 'out.uom')).not.toBe('');
            for (const id of IN) expect(get(s, r, id)).toBe('');
          }
        }
      }),
      { numRuns: 100 },
    );
    expect(inputs).toBeGreaterThan(0);
  });

  // Feature: fda-template-export, Property 5: Date columns are FDA Dates from the right source
  it('FXT-R4.1, FXT-R10.3: every filled date column is mm/dd/yyyy of the CTE date KDE, else of the event day', () => {
    const KDE: Partial<Record<string, string>> = { Harvesting: 'harvest_date', Cooling: 'cooling_date', 'Initial Packing': 'pack_date' };
    fc.assert(
      fc.property(arbCase, (c) => {
        const { sheets, eventOfRef } = runCase(c);
        for (const s of sheets) {
          for (const r of s.rows) {
            for (const id of DATE_COLUMNS[s.name]) {
              const v = get(s, r, id);
              if (v === '') continue;
              expect(v).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
              const kde = KDE[s.name];
              const e = eventOfRef.get(get(s, r, 'ref.number'));
              const source = (kde ? e?.kdes[kde] : undefined) ?? eventDay(get(s, r, 'x.time'));
              expect(parseFdaDate(v)).toEqual({ ok: true, value: source });
            }
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('BFR-R3: template date cells (FXT-R4.1, FXT-R4.2, FXT-R4.3)', () => {
  it('BFR-R3 / FXT-R4.1: the date cell is the KDE when non-blank, else the event day', () => {
    // Feature: bugfix-reaudit-2026-11-30, Property 3 and 7: blank date KDEs agree with dataGaps; other dates unchanged
    const arbKde = fc.oneof(
      fc.constant(undefined),
      fc.constantFrom('', ' ', '\t', '   '),
      fc.constantFrom(...DAYS),
      fc.constantFrom(' 2026-11-01', 'next Tuesday', '11/02/2026'),
    );
    const arbTime = fc.constantFrom(...DAYS).map((d) => `${d}T06:10:00-08:00`);
    let blanks = 0;
    fc.assert(
      fc.property(fc.tuple(arbKde, arbKde, arbKde), fc.tuple(arbTime, arbTime, arbTime), (kdes, times) => {
        const ds = sixCteDataset();
        const plan = [
          ['e1', 'harvest_date', 'Harvesting'],
          ['e2', 'cooling_date', 'Cooling'],
          ['e3', 'pack_date', 'Initial Packing'],
        ] as const;
        plan.forEach(([id, k], i) => {
          const e = ds.events.find((x) => x.id === id);
          if (!e) throw new Error(id);
          e.eventTime = times[i] ?? e.eventTime;
          const v = kdes[i];
          if (v === undefined) delete e.kdes[k];
          else e.kdes[k] = v;
        });
        const sheets = buildTemplateSheets(sixCteTrace, ds);
        plan.forEach(([id, k, name]) => {
          const e = ds.events.find((x) => x.id === id);
          const kde = e?.kdes[k];
          if (kde !== undefined && kde.trim() === '') blanks++;
          const want = toFdaDate(kde?.trim() ? kde : eventDay(e?.eventTime ?? ''));
          const col = TEMPLATE_COLUMN_IDS[name].indexOf('date');
          for (const r of sheets.find((s) => s.name === name)?.rows ?? []) expect(r[col]).toBe(want);
        });
        // other CTE dates are the event day (FXT-R4.3)
        for (const name of ['Shipping', 'Receiving', 'Transformation'] as const) {
          const col = TEMPLATE_COLUMN_IDS[name].indexOf('date');
          for (const r of sheets.find((s) => s.name === name)?.rows ?? []) expect(r[col]).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
        }
      }),
    );
    expect(blanks).toBeGreaterThan(0); // positive control
  });
});
