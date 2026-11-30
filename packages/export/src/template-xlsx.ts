// FDA template workbook (FXT-R1, FXT-R5, FXT-R6): Introduction sheet, then one sheet per CTE with FDA's headings,
// header frozen, autofilter on, every cell text and neutralised against formula injection (FX-R3.2).
import ExcelJS from 'exceljs';
import { err, ok, type Result, type TraceDirection } from '@lotzero/core';
import { neutralise } from './sanitize';
import type { TemplateSheet } from './template';
import { DISCLAIMER } from './xlsx';

export interface TemplateMeta {
  /** root TLC of the trace */
  tlc: string;
  direction: TraceDirection;
  lotCount: number;
  /** what was traced, in words */
  scope: string;
  /** ISO 8601 with offset */
  generatedAt: string;
}
export type TemplateError = { code: 'XLSX_WRITE'; message: string };

export const TEMPLATE_WORKBOOK_NOTE =
  "Layout follows FDA's illustrative electronic sortable spreadsheet template for the Food Traceability Rule (fda.gov/media/179617, June 2024). " +
  'FDA does not require this template. Only the six CTEs LOT ZERO records have tabs. ' +
  'The five columns starting "LOT ZERO" are LOT ZERO additions. ' +
  'Each row is one (event, TLC, Lot Role, Unit of Measure) line, as in the sortable export; on Transformation, input lots are their own rows. ' +
  'Empty cells are data LOT ZERO does not hold.';

/** Introduction rows: label, value. Counts come from the rows written (FXT-R6.2). */
export function introductionRows(sheets: readonly TemplateSheet[], meta: TemplateMeta): [string, string][] {
  const total = sheets.reduce((n, s) => n + s.rows.length, 0);
  return [
    ['Root TLC', meta.tlc],
    ['Trace direction', meta.direction],
    ['Lots in scope', String(meta.lotCount)],
    ['Scope', meta.scope],
    ['Generated at', meta.generatedAt],
    ['Total row count', String(total)],
    ...sheets.map((s): [string, string] => [`Rows on ${s.name}`, String(s.rows.length)]),
    ['Template source', TEMPLATE_WORKBOOK_NOTE],
    ['Disclaimer', DISCLAIMER],
  ];
}

/** Pass the sheets buildTemplateSheets returns, in its order. */
export async function toTemplateXlsx(sheets: readonly TemplateSheet[], meta: TemplateMeta): Promise<Result<Uint8Array<ArrayBuffer>, TemplateError>> {
  const wb = new ExcelJS.Workbook();
  const intro = wb.addWorksheet('Introduction');
  for (const [k, v] of introductionRows(sheets, meta)) intro.addRow([neutralise(k), neutralise(v)]);
  intro.getColumn(1).width = 22;
  intro.getColumn(2).width = 100;
  intro.getColumn(2).alignment = { wrapText: true, vertical: 'top' };

  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1 }] });
    const head = ws.addRow(s.headers.map(neutralise));
    head.font = { bold: true };
    head.alignment = { wrapText: true, vertical: 'top' };
    for (const r of s.rows) ws.addRow(r.map(neutralise));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: s.rows.length + 1, column: s.headers.length } };
    for (let i = 1; i <= s.headers.length; i++) ws.getColumn(i).width = 24;
  }
  try {
    return ok(new Uint8Array(await wb.xlsx.writeBuffer()));
  } catch (e) {
    return err({ code: 'XLSX_WRITE', message: e instanceof Error ? e.message : String(e) });
  }
}
