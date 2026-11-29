import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildRows, COLUMNS, DISCLAIMER, SHEET_NAME, toXlsx, type FdaRow } from './index';
import { sixCteDataset, sixCteTrace } from './test-fixtures';

async function open(bytes: Uint8Array<ArrayBuffer>) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer);
  return wb;
}
const values = (ws: ExcelJS.Worksheet, n: number): unknown[] => (ws.getRow(n).values as unknown[]).slice(1);

describe('toXlsx (FX-3)', () => {
  const rows = buildRows(sixCteTrace, sixCteDataset());
  const meta = { tlc: 'RAW-1', generatedAt: '2026-11-30T12:00:00.000Z', rowCount: rows.length, scope: 'Full trace (back and forward) of RAW-1', direction: 'both' as const, lotCount: 3 };

  it('FX-R3.1: opens with exceljs; sortable sheet with frozen header row and autofilter, then README', async () => {
    const bytes = await toXlsx(rows, meta);
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]); // PK zip
    const wb = await open(bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual([SHEET_NAME, 'README']);
    const ws = wb.getWorksheet(SHEET_NAME);
    if (!ws) throw new Error('missing sheet');
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();
    expect(values(ws, 1)).toEqual([...COLUMNS]);
    expect(ws.rowCount).toBe(rows.length + 1);
    expect(values(ws, 2)).toEqual(COLUMNS.map((c) => rows[0]?.[c]));
  });

  it('FX-R3.1: dates stay ISO text with their offset (not Excel dates)', async () => {
    const ws = (await open(await toXlsx(rows, meta))).getWorksheet(SHEET_NAME);
    const cell = ws?.getRow(2).getCell(COLUMNS.indexOf('Event Date/Time') + 1).value;
    expect(cell).toBe('2026-11-20T07:00:00-08:00');
  });

  it('FX-R3.1/FX-R7: README has scope, generation time, row count, template note and the disclaimer', async () => {
    const readme = (await open(await toXlsx(rows, meta))).getWorksheet('README');
    if (!readme) throw new Error('missing README');
    const kv = new Map<unknown, unknown>();
    readme.eachRow((r) => kv.set(r.getCell(1).value, r.getCell(2).value));
    expect(kv.get('Root TLC')).toBe('RAW-1');
    expect(kv.get('Trace direction')).toBe('both');
    expect(kv.get('Lots in scope')).toBe('3');
    expect(kv.get('Scope')).toBe(meta.scope);
    expect(kv.get('Generated at')).toBe(meta.generatedAt);
    expect(kv.get('Row count')).toBe(String(rows.length));
    expect(String(kv.get('Column template'))).toContain('docs/FDA_EXPORT_COLUMNS.md');
    expect(kv.get('Disclaimer')).toBe(DISCLAIMER);
    expect(DISCLAIMER).toBe('Demonstration software with synthetic data. Not legal or regulatory advice.');
  });

  it('FX-R3.2: every string cell is neutralised in the workbook too', async () => {
    const evil = { ...(rows[0] as FdaRow), 'Reference Document Number': '=HYPERLINK("x")', 'Farm / Field Name': '@cmd' };
    const ws = (await open(await toXlsx([evil], { ...meta, tlc: '+TLC', rowCount: 1 }))).getWorksheet(SHEET_NAME);
    expect(ws?.getRow(2).getCell(13).value).toBe('\'=HYPERLINK("x")');
    expect(ws?.getRow(2).getCell(15).value).toBe("'@cmd");
  });
});
