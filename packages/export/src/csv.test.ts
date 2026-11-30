import { describe, expect, it } from 'vitest';
import { buildRows, COLUMNS, neutralise, parseCsv, toCsv, type FdaRow } from './index';
import { csvLine } from './csv';
import { sixCteDataset, sixCteTrace } from './test-fixtures';

const row = (o: Partial<FdaRow>): FdaRow => ({ ...(Object.fromEntries(COLUMNS.map((c) => [c, ''])) as FdaRow), ...o });

describe('neutralise (FX-2)', () => {
  it('FX-R3.2: prefixes a single quote to cells starting with = + - @ tab or CR', () => {
    expect(neutralise('=SUM(1)')).toBe("'=SUM(1)");
    expect(neutralise('+1')).toBe("'+1");
    expect(neutralise('-2')).toBe("'-2");
    expect(neutralise('@x')).toBe("'@x");
    expect(neutralise('\t=1')).toBe("'\t=1");
    expect(neutralise('\r=1')).toBe("'\r=1");
  });
  it('leaves other cells alone, including ones with those characters later on', () => {
    for (const s of ['', 'TLC-ROM-0412', 'a=b', '1+1', "'quoted", ' =1', '2026-11-23T07:30:00-08:00']) expect(neutralise(s)).toBe(s);
  });
});

describe('toCsv (FX-2)', () => {
  it('FX-R3.1: header row from COLUMNS, CRLF line ends, one line per row', () => {
    const rows = buildRows(sixCteTrace, sixCteDataset());
    const csv = toCsv(rows);
    expect(csv.startsWith(`${COLUMNS.join(',')}\r\n`)).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(csv.replaceAll('\r\n', '')).not.toMatch(/\n/);
    const parsed = parseCsv(csv);
    expect(parsed).toHaveLength(rows.length + 1);
    expect(parsed.slice(1)).toEqual(rows.map((r) => COLUMNS.map((c) => r[c])));
  });

  it('FX-R3.1: RFC 4180 quoting for comma, double quote and newline', () => {
    const csv = toCsv([row({ 'Product Description': 'Romaine, whole head', 'Farm / Field Name': 'Block "7"', 'Reference Document Number': 'A\nB', 'Unit of Measure': 'LB' })]);
    const line = csv.split('\r\n')[1];
    expect(line).toContain(',"Romaine, whole head",');
    expect(line).toContain(',"Block ""7""",');
    expect(csv).toContain(',"A\nB",');
    expect(line).toContain(',LB,');
    expect(parseCsv(csv)[1]).toEqual(COLUMNS.map((c) => (c === 'Product Description' ? 'Romaine, whole head' : c === 'Farm / Field Name' ? 'Block "7"' : c === 'Reference Document Number' ? 'A\nB' : c === 'Unit of Measure' ? 'LB' : '')));
  });

  it('FX-R3.2: injection payloads are neutralised in the file', () => {
    const csv = toCsv([row({ 'Traceability Lot Code': '=SUM(1)', 'Farm / Field Name': '+1', 'Reference Document Number': '-2', 'Reference Document Type': '@x' })]);
    const cells = parseCsv(csv)[1] ?? [];
    expect(cells[1]).toBe("'=SUM(1)");
    expect(cells[14]).toBe("'+1");
    expect(cells[12]).toBe("'-2");
    expect(cells[11]).toBe("'@x");
    for (const c of cells) expect(c).not.toMatch(/^[=+\-@]/);
  });

  it('a row of only empty cells still has 17 fields', () => {
    expect(parseCsv(toCsv([row({})]))[1]).toHaveLength(17);
  });
});

describe('csvLine (RA-R3.4, RA-R3.5, FX-R3.2)', () => {
  it('RA-R3.4: quotes cells with comma, double quote, CR or LF and doubles inner quotes', () => {
    expect(csvLine(['a,b', 'say "hi"', 'x\ry', 'x\ny', 'plain'])).toBe('"a,b","say ""hi""","x\ry","x\ny",plain\r\n');
  });
  it('RA-R3.4: ends with CRLF, empty cells stay empty', () => {
    expect(csvLine(['', 'a', ''])).toBe(',a,\r\n');
  });
  it('RA-R3.5 / FX-R3.2: neutralises formula prefixes', () => {
    expect(csvLine(['=1+1', '+1', '-2', '@x'])).toBe("'=1+1,'+1,'-2,'@x\r\n");
  });
});
