// RFC 4180 CSV (FX-R3.1): UTF-8, CRLF line ends, header row from COLUMNS, every cell neutralised.
import { COLUMNS, type FdaRow } from './rows';
import { neutralise } from './sanitize';

const quote = (s: string): string => (/[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
/** One CSV record: quote, neutralise, CRLF. Shared with the Hold Lists CSV (RA-R3.4, RA-R3.5). Not in index.ts. */
export const csvLine = (cells: readonly string[]): string => `${cells.map((c) => quote(neutralise(c))).join(',')}\r\n`;

export function toCsv(rows: FdaRow[]): string {
  return csvLine(COLUMNS) + rows.map((r) => csvLine(COLUMNS.map((c) => r[c]))).join('');
}

/** Inverse of toCsv's framing (quotes, doubled quotes, CRLF records). Never throws. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text.charAt(i + 1) === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\r' && text.charAt(i + 1) === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell]);
  return rows;
}
