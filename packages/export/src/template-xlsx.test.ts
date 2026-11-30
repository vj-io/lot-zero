import ExcelJS from 'exceljs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateSeed, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';
import {
  buildTemplateSheets,
  DATE_COLUMNS,
  DISCLAIMER,
  TEMPLATE_COLUMN_IDS,
  TEMPLATE_SHEET_NAMES,
  TEMPLATE_WORKBOOK_NOTE,
  toTemplateXlsx,
  type TemplateMeta,
  type TemplateSheet,
} from './index';
import { sixCteDataset, sixCteTrace } from './test-fixtures';

async function open(bytes: Uint8Array<ArrayBuffer>) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer);
  return wb;
}
async function write(sheets: TemplateSheet[], m: TemplateMeta): Promise<Uint8Array<ArrayBuffer>> {
  const r = await toTemplateXlsx(sheets, m);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}
const values = (ws: ExcelJS.Worksheet, n: number): unknown[] => (ws.getRow(n).values as unknown[]).slice(1);
const colLetter = (n: number): string => (n <= 26 ? String.fromCharCode(64 + n) : colLetter(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26)));
const meta: TemplateMeta = { tlc: 'RAW-1', direction: 'both', lotCount: 3, scope: 'Full back-and-forward trace of RAW-1: 3 lots', generatedAt: '2026-11-30T12:00:00.000Z' };

afterEach(() => vi.restoreAllMocks());

describe('toTemplateXlsx (FXT-R1, FXT-R5, FXT-R6)', () => {
  const sheets = buildTemplateSheets(sixCteTrace, sixCteDataset());

  it('FXT-R1.1, FXT-R1.4, FXT-R1.5: Introduction then six CTE sheets; header frozen; autofilter over header and rows, also on an empty sheet', async () => {
    const empty = sheets.map((s) => (s.name === 'Cooling' ? { ...s, rows: [] } : s));
    const wb = await open(await write(empty, meta));
    expect(wb.worksheets.map((w) => w.name)).toEqual([...TEMPLATE_SHEET_NAMES]);
    for (const s of empty) {
      const ws = wb.getWorksheet(s.name);
      if (!ws) throw new Error(`missing ${s.name}`);
      expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
      expect(values(ws, 1)).toEqual([...s.headers]);
      expect(ws.autoFilter).toEqual(`A1:${colLetter(s.headers.length)}${s.rows.length + 1}`);
      expect(ws.rowCount).toBe(s.rows.length + 1);
    }
  });

  it('FXT-R3.12: every written cell is text', async () => {
    const wb = await open(await write(sheets, meta));
    for (const ws of wb.worksheets) ws.eachRow((r) => r.eachCell((c) => expect(c.type).toBe(ExcelJS.ValueType.String)));
  });

  it('FXT-R5.2, FXT-R10.4 / FX-R3.2: a formula-looking value is written with a leading quote', async () => {
    const ds = sixCteDataset();
    const e1 = ds.events.find((e) => e.id === 'e1');
    if (e1) e1.kdes.field_name = '=1+1';
    const s = buildTemplateSheets(sixCteTrace, ds);
    const ws = (await open(await write(s, meta))).getWorksheet('Harvesting');
    const col = TEMPLATE_COLUMN_IDS.Harvesting.indexOf('field') + 1;
    expect(ws?.getRow(2).getCell(col).value).toBe("'=1+1");
  });

  it('FXT-R6.1, FXT-R6.2, FXT-R6.3 / FX-R7.1: Introduction lists scope, generation time, row counts from the sheets, the 179617 note and the disclaimer', async () => {
    const intro = (await open(await write(sheets, meta))).getWorksheet('Introduction');
    if (!intro) throw new Error('missing Introduction');
    const kv = new Map<unknown, unknown>();
    intro.eachRow((r) => kv.set(r.getCell(1).value, r.getCell(2).value));
    expect(kv.get('Root TLC')).toBe('RAW-1');
    expect(kv.get('Trace direction')).toBe('both');
    expect(kv.get('Lots in scope')).toBe('3');
    expect(kv.get('Scope')).toBe(meta.scope);
    expect(kv.get('Generated at')).toBe(meta.generatedAt);
    expect(kv.get('Total row count')).toBe(String(sheets.reduce((n, s) => n + s.rows.length, 0)));
    for (const s of sheets) expect(kv.get(`Rows on ${s.name}`)).toBe(String(s.rows.length));
    expect(kv.get('Template source')).toBe(TEMPLATE_WORKBOOK_NOTE);
    expect(TEMPLATE_WORKBOOK_NOTE).toContain('fda.gov/media/179617');
    expect(kv.get('Disclaimer')).toBe(DISCLAIMER);
    expect(DISCLAIMER).toBe('Demonstration software with synthetic data. Not legal or regulatory advice.');
  });

  it('FXT-R10.3: seed scenario 0412 has rows, no "N/A" anywhere and FDA dates in every filled date column', async () => {
    const g = buildGraph(generateSeed(412));
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error(t.error.message);
    const s = buildTemplateSheets(t.value, g.dataset);
    expect(s.reduce((n, x) => n + x.rows.length, 0)).toBeGreaterThan(0);
    const wb = await open(await write(s, { ...meta, tlc: SCENARIO_TLC }));
    for (const ws of wb.worksheets) ws.eachRow((r) => r.eachCell((c) => expect(String(c.value)).not.toContain('N/A')));
    for (const x of s) {
      const ws = wb.getWorksheet(x.name);
      for (const id of DATE_COLUMNS[x.name]) {
        const col = TEMPLATE_COLUMN_IDS[x.name].indexOf(id) + 1;
        for (let i = 2; i <= x.rows.length + 1; i++) {
          const v = String(ws?.getRow(i).getCell(col).value ?? '');
          if (v !== '') expect(v).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
        }
      }
    }
  });

  it('FXT-R1 error path: a failing write returns XLSX_WRITE instead of throwing', async () => {
    const xlsxProto = Object.getPrototypeOf(new ExcelJS.Workbook().xlsx) as { writeBuffer: () => Promise<unknown> };
    vi.spyOn(xlsxProto, 'writeBuffer').mockRejectedValue(new Error('disk full'));
    const r = await toTemplateXlsx(sheets, meta);
    expect(r).toEqual({ ok: false, error: { code: 'XLSX_WRITE', message: 'disk full' } });
  });
});
