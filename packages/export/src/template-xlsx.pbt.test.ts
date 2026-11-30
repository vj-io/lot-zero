import ExcelJS from 'exceljs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildGraph, trace } from '@lotzero/trace';
import { arbSupplyDag, arbSupplyGraphWithRework } from '@lotzero/trace/testing';
import type { Dataset } from '@lotzero/core';
import { buildTemplateSheets, introductionRows, neutralise, TEMPLATE_SHEET_NAMES, toTemplateXlsx, type TemplateMeta } from './index';

const META: TemplateMeta = { tlc: 'X', direction: 'both', lotCount: 1, scope: 'generated', generatedAt: '2026-11-30T12:00:00.000Z' };
const FORMULA = /^[=+\-@\t\r]/;

async function workbookOf(ds: Dataset, pick: number) {
  const g = buildGraph(ds);
  const tlcs = [...g.lots.keys()];
  const t = trace(g, tlcs[pick % tlcs.length] ?? '', 'both');
  if (!t.ok) throw new Error(t.error.message);
  const sheets = buildTemplateSheets(t.value, g.dataset);
  const meta = { ...META, tlc: tlcs[pick % tlcs.length] ?? '' };
  const r = await toTemplateXlsx(sheets, meta);
  if (!r.ok) throw new Error(r.error.message);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(r.value.buffer);
  return { wb, sheets, intro: introductionRows(sheets, meta) };
}
const cells = (ws: ExcelJS.Worksheet | undefined, width: number, height: number): string[][] =>
  Array.from({ length: height }, (_, i) => Array.from({ length: width }, (_, j) => String(ws?.getRow(i + 1).getCell(j + 1).value ?? '')));

describe('FDA template workbook on generated supply chains', () => {
  // Feature: fda-template-export, Property 2: Sheet list and header rows (workbook half)
  it('FXT-R1.1, FXT-R1.2, FXT-R1.3: sheet names are the template list; row 1 of each CTE sheet is its headers, also when empty', async () => {
    await fc.assert(
      fc.asyncProperty(fc.oneof(arbSupplyDag, arbSupplyGraphWithRework), fc.nat(), async (ds, pick) => {
        const { wb, sheets } = await workbookOf(ds, pick);
        expect(wb.worksheets.map((w) => w.name)).toEqual([...TEMPLATE_SHEET_NAMES]);
        for (const s of sheets) expect(cells(wb.getWorksheet(s.name), s.headers.length, 1)[0]).toEqual(s.headers.map(neutralise));
      }),
      { numRuns: 100 },
    );
  });

  // Feature: fda-template-export, Property 7: Every written cell is neutralised
  it('FXT-R5.1, FXT-R5.2 / FX-R3.2: every cell read back equals neutralise of its value; none starts with a formula prefix', async () => {
    const prefix = fc.constantFrom('=', '+', '-', '@', '\t', '\r', '');
    const hostile = fc
      .record({ ds: fc.oneof(arbSupplyDag, arbSupplyGraphWithRework), p: fc.array(prefix, { minLength: 4, maxLength: 4 }) })
      .map(({ ds, p }): Dataset => ({
        ...ds,
        locations: ds.locations.map((l) => ({ ...l, name: `${p[0]}${l.name}` })),
        events: ds.events.map((e) => ({
          ...e,
          kdes: {
            ...e.kdes,
            field_name: `${p[1]}Field ${e.id}`,
            ref_doc_type: `${p[2]}${e.kdes.ref_doc_type ?? 'BOL'}`,
            ...(e.kdes.ref_doc_number ? { ref_doc_number: `${p[3]}${e.kdes.ref_doc_number}` } : {}),
          },
        })),
      }));
    let quoted = 0;
    await fc.assert(
      fc.asyncProperty(hostile, fc.nat(), async (ds, pick) => {
        const { wb, sheets, intro } = await workbookOf(ds, pick);
        const check = (got: string[][], want: readonly (readonly string[])[]) => {
          got.forEach((row, i) =>
            row.forEach((cell, j) => {
              const src = want[i]?.[j] ?? '';
              // XML normalises a written CR to LF on read-back; the quote that neutralise added is still there
              expect(cell).toBe(neutralise(src).replace(/\r\n?/g, '\n'));
              expect(cell).not.toMatch(FORMULA);
              if (cell !== src) quoted++;
            }),
          );
        };
        check(cells(wb.getWorksheet('Introduction'), 2, intro.length), intro);
        for (const s of sheets) check(cells(wb.getWorksheet(s.name), s.headers.length, s.rows.length + 1), [s.headers, ...s.rows]);
      }),
      { numRuns: 100 },
    );
    expect(quoted).toBeGreaterThan(0);
  });
});
