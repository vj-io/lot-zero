import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EXTENSION_COLUMNS, FDA_COLUMNS, TEMPLATE_HEADERS, TEMPLATE_SHEET_NAMES, type CteSheetName } from './template-headers';

const REF = fileURLToPath(new URL('../../../docs/reference/fda-sortable-spreadsheet-template.txt', import.meta.url));
const EXCLUDED = ['Initial Packing Sprouts', 'Initial Packing from Exempt', 'Receiving From Exempt'];
const MARKER = /Enter your KDEs Here/gi;

/** The reference text of one tab: its pages, tab name removed, markers and backslashes stripped, whitespace collapsed. */
function tabText(sheet: CteSheetName): { text: string; markers: number } {
  const body = readFileSync(REF, 'utf8').split('50 of 50')[0] ?? ''; // the rest repeats the pages reversed
  const pages = body
    .split(/\[\d+ of 50\]/)
    .map((p) => p.replace(/\\/g, '').replace(/\s+/g, ' ').trim())
    .filter((p) => p.startsWith(`${sheet} `) && !EXCLUDED.some((x) => p.startsWith(x)));
  const markers = pages.reduce((n, p) => n + (p.match(MARKER)?.length ?? 0), 0);
  const text = pages
    .map((p) => p.slice(sheet.length + 1).replace(MARKER, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, markers };
}

const SHEETS = TEMPLATE_SHEET_NAMES.filter((s): s is CteSheetName => s !== 'Introduction');
const COUNTS: Record<CteSheetName, number> = { Harvesting: 25, Cooling: 30, 'Initial Packing': 47, Shipping: 36, Receiving: 36, Transformation: 31 };

describe('FDA template headers (FXT-R1.2, FXT-R10.2)', () => {
  it('FXT-R1.1: sheet order is Introduction then the six CTE tabs', () => {
    expect(TEMPLATE_SHEET_NAMES).toEqual(['Introduction', 'Harvesting', 'Cooling', 'Initial Packing', 'Shipping', 'Receiving', 'Transformation']);
  });
  for (const sheet of SHEETS) {
    it(`FXT-R1.2 / FXT-R10.2: ${sheet} headings equal FDA's text, in FDA's order, one per "Enter your KDEs Here"`, () => {
      const { text, markers } = tabText(sheet);
      const fda = FDA_COLUMNS[sheet].map(([, h]) => h);
      expect(fda.join(' ')).toBe(text);
      expect(fda.length).toBe(markers);
      expect(fda.length).toBe(COUNTS[sheet]);
      expect(new Set(FDA_COLUMNS[sheet].map(([id]) => id)).size).toBe(fda.length);
      expect(TEMPLATE_HEADERS[sheet]).toEqual([...fda, ...EXTENSION_COLUMNS]);
    });
  }
});
