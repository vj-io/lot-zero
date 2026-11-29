// XLSX sortable spreadsheet (FX-R3.1, FX-R7): same rows and COLUMNS as the CSV, header frozen, autofilter
// on, every cell text (ISO dates keep their offset), plus a README sheet with scope and the disclaimer.
import ExcelJS from 'exceljs';
import type { TraceDirection } from '@lotzero/core';
import { COLUMNS, type FdaRow } from './rows';
import { neutralise } from './sanitize';

export interface XlsxMeta {
  /** root TLC of the trace */
  tlc: string;
  generatedAt: string;
  rowCount: number;
  /** what was traced, in words */
  scope: string;
  direction?: TraceDirection;
  lotCount?: number;
}

export const SHEET_NAME = 'FDA Sortable Spreadsheet';
export const DISCLAIMER = 'Demonstration software with synthetic data. Not legal or regulatory advice.';
export const TEMPLATE_NOTE =
  'Columns follow docs/FDA_EXPORT_COLUMNS.md (LOT ZERO working set): one row per (event, TLC), sorted by event time, then CTE, then TLC. ' +
  'Lot Role, Record Source Format and Extraction Confidence are LOT ZERO extensions. ' +
  "FDA's illustrative template (FSMA Food Traceability Rule electronic sortable spreadsheet, fda.gov/media/179617, June 2024) uses one tab per CTE and splits location and product descriptions into several columns; this single sheet is not that layout.";

export async function toXlsx(rows: FdaRow[], meta: XlsxMeta): Promise<Uint8Array<ArrayBuffer>> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(SHEET_NAME, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(COLUMNS.map(neutralise)).font = { bold: true };
  for (const r of rows) ws.addRow(COLUMNS.map((c) => neutralise(r[c])));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: COLUMNS.length } };
  COLUMNS.forEach((c, i) => (ws.getColumn(i + 1).width = Math.max(14, c.length + 2)));

  const readme = wb.addWorksheet('README');
  const info: [string, string][] = [
    ['Root TLC', meta.tlc],
    ...(meta.direction ? [['Trace direction', meta.direction] as [string, string]] : []),
    ...(meta.lotCount === undefined ? [] : [['Lots in scope', String(meta.lotCount)] as [string, string]]),
    ['Scope', meta.scope],
    ['Generated at', meta.generatedAt],
    ['Row count', String(meta.rowCount)],
    ['Column template', TEMPLATE_NOTE],
    ['Disclaimer', DISCLAIMER],
  ];
  for (const [k, v] of info) readme.addRow([k, neutralise(v)]);
  readme.getColumn(1).width = 18;
  readme.getColumn(2).width = 100;
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
