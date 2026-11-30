import { describe, expect, it } from 'vitest';
import type { Dataset } from '@lotzero/core';
import { buildTemplateSheets, TEMPLATE_COLUMN_IDS, type ColumnId, type CteSheetName, type TemplateSheet } from './index';
import { sixCteDataset, sixCteTrace } from './test-fixtures';

/** sixCteDataset with coordinates and a city on the farm, an unknown ship-to id, and an unresolved TLC Source on receive. */
function dataset(): Dataset {
  const ds = sixCteDataset();
  const farm = ds.locations.find((l) => l.id === 'farm');
  if (farm) Object.assign(farm, { lat: 36.7, lng: -121.6, city: 'Salinas Flats' });
  for (const e of ds.events) {
    if (e.id === 'e1') e.toLocationId = 'cooler';
    if (e.id === 'e4') e.toLocationId = 'ghost-dc';
    if (e.id === 'e5') e.kdes.tlc_source = 'FFRN-0042';
    if (e.id === 'e3') delete e.kdes.tlc_source;
  }
  return ds;
}

const sheets = buildTemplateSheets(sixCteTrace, dataset());
const sheet = (name: CteSheetName): TemplateSheet => {
  const s = sheets.find((x) => x.name === name);
  if (!s) throw new Error(`missing ${name}`);
  return s;
};
/** Cells of row i of a sheet, by column id; only non-empty cells, so the expectations list every value written. */
function row(name: CteSheetName, i: number): Partial<Record<ColumnId, string>> {
  const r = sheet(name).rows[i] ?? [];
  return Object.fromEntries(TEMPLATE_COLUMN_IDS[name].map((id, k) => [id, r[k] ?? '']).filter(([, v]) => v !== ''));
}
const x = (tlc: string, role: string, time: string, format = 'csv', confidence = '1') => ({ 'x.tlc': tlc, 'x.role': role, 'x.time': time, 'x.format': format, 'x.confidence': confidence });

describe('buildTemplateSheets on six CTEs (FXT-R3)', () => {
  it('FXT-R1.1 / FXT-R2.3: six CTE sheets in order; seven rows, one per sortable row', () => {
    expect(sheets.map((s) => [s.name, s.rows.length])).toEqual([
      ['Harvesting', 1],
      ['Cooling', 1],
      ['Initial Packing', 2],
      ['Shipping', 1],
      ['Receiving', 1],
      ['Transformation', 2],
    ]);
  });

  it('FXT-R3.1, FXT-R3.7, FXT-R4.1: Harvesting splits the farm location (coordinates, city) and writes the field and FDA date', () => {
    expect(row('Harvesting', 0)).toEqual({
      'isr.name': 'Bramblecold',
      commodity: 'Romaine, whole head',
      qty: '1000',
      uom: 'LB',
      'farm.name': 'Quillon Farm',
      'farm.street': '36.7, -121.6',
      'farm.city': 'Salinas Flats',
      field: 'Block 3',
      date: '11/20/2026',
      'ref.type': 'Harvest Log',
      'ref.number': 'HL-1',
      ...x('RAW-1', 'subject', '2026-11-20T07:00:00-08:00', 'whatsapp', '0.9'),
    });
  });

  it('FXT-R3.9: Cooling takes the farm from harvest_location by GLN', () => {
    expect(row('Cooling', 0)).toEqual({
      commodity: 'Romaine, whole head',
      qty: '1000',
      uom: 'LB',
      'cooled.name': 'Bramblecold',
      date: '11/20/2026',
      'farm.name': 'Quillon Farm',
      'farm.street': '36.7, -121.6',
      'farm.city': 'Salinas Flats',
      'ref.type': 'Cooling Record',
      'ref.number': 'CR-1',
      ...x('RAW-1', 'subject', '2026-11-20T12:00:00-08:00', 'fax', '0.87'),
    });
  });

  it('FXT-R3.5, FXT-R3.8: Initial Packing input fills the received-food columns, output the packed-food columns; TLC Source falls back to the event location', () => {
    expect(row('Initial Packing', 1)).toEqual({
      'in.commodity': 'Romaine, whole head',
      'in.qty': '1000',
      'in.uom': 'LB',
      'src.name': 'Thistle Packhouse',
      date: '11/21/2026',
      ...x('RAW-1', 'input', '2026-11-21T08:00:00-08:00'),
    });
    expect(row('Initial Packing', 0)).toEqual({
      tlc: 'PK-1',
      'out.name': 'Romaine hearts, packed',
      'out.qty': '950',
      'out.uom': 'LB',
      'src.name': 'Thistle Packhouse',
      date: '11/21/2026',
      ...x('PK-1', 'output', '2026-11-21T08:00:00-08:00'),
    });
  });

  it('FXT-R3.3, FXT-R3.4: Shipping writes an unknown ship-to id as the Business Name and resolves the TLC Source by id', () => {
    expect(row('Shipping', 0)).toEqual({
      tlc: 'PK-1',
      qty: '950',
      uom: 'LB',
      'pd.name': 'Romaine hearts, packed',
      'isr.name': 'ghost-dc',
      'from.name': 'Thistle Packhouse',
      date: '11/21/2026',
      'src.name': 'Thistle Packhouse',
      'ref.type': 'BOL',
      'ref.number': 'BOL-7',
      ...x('PK-1', 'subject', '2026-11-21T15:00:00-08:00', 'x12'),
    });
  });

  it('FXT-R3.4: Receiving puts an unresolved TLC Source in the reference column only', () => {
    expect(row('Receiving', 0)).toEqual({
      tlc: 'PK-1',
      qty: '950',
      uom: 'LB',
      'pd.name': 'Romaine hearts, packed',
      'ips.name': 'Thistle Packhouse',
      'recv.name': 'Mirefield Plant',
      date: '11/21/2026',
      'src.ref': 'FFRN-0042',
      'ref.type': 'BOL',
      'ref.number': 'BOL-7',
      ...x('PK-1', 'subject', '2026-11-21T18:00:00-08:00'),
    });
  });

  it('FXT-R3.4, FXT-R3.8: Transformation splits input and output rows; a GLN TLC Source gives "GLN <gln>"', () => {
    const src = { 'src.name': 'Mirefield Plant', 'src.ref': 'GLN 0999900000333', date: '11/22/2026', 'ref.type': 'Batch Record', 'ref.number': 'BR-1' };
    expect(row('Transformation', 0)).toEqual({
      'out.tlc': 'FIN-1',
      'out.name': 'Caesar Kit 12 oz',
      'out.qty': '100',
      'out.uom': 'CA',
      ...src,
      ...x('FIN-1', 'output', '2026-11-22T10:00:00-08:00'),
    });
    expect(row('Transformation', 1)).toEqual({
      'in.tlc': 'PK-1',
      'in.name': 'Romaine hearts, packed',
      'in.qty': '950',
      'in.uom': 'LB',
      'out.tlc': 'FIN-1',
      ...src,
      ...x('PK-1', 'input', '2026-11-22T10:00:00-08:00'),
    });
  });

  it('FXT-R3.11: no cell is "N/A"', () => {
    for (const s of sheets) for (const r of s.rows) for (const c of r) expect(c).not.toContain('N/A');
  });
});

describe('BFR-R3: a blank date KDE falls back to the event day (FXT-R4.1, TE-R4)', () => {
  const at = '2026-11-03T06:10:00-08:00';
  const cases = [
    ['Harvesting', 'e1', 'harvest_date'],
    ['Cooling', 'e2', 'cooling_date'],
    ['Initial Packing', 'e3', 'pack_date'],
  ] as const;
  for (const blank of ['', '  ']) {
    for (const [name, id, kde] of cases) {
      it(`BFR-R3 / FXT-R4.1: ${name} with ${kde} = ${JSON.stringify(blank)} writes the event day 11/03/2026`, () => {
        const ds = dataset();
        for (const e of ds.events) {
          if (e.id !== id) continue;
          e.eventTime = at;
          e.kdes[kde] = blank;
        }
        const s = buildTemplateSheets(sixCteTrace, ds).find((x) => x.name === name);
        const col = TEMPLATE_COLUMN_IDS[name].indexOf('date');
        expect(col).toBeGreaterThanOrEqual(0);
        expect(s?.rows.length).toBeGreaterThan(0);
        for (const r of s?.rows ?? []) expect(r[col]).toBe('11/03/2026');
      });
    }
  }

  it('BFR-R3 preservation / FXT-R4.2: a non-blank KDE is still used as given', () => {
    const ds = dataset();
    for (const e of ds.events) if (e.id === 'e1') e.eventTime = at;
    const s = buildTemplateSheets(sixCteTrace, ds).find((x) => x.name === 'Harvesting');
    expect(s?.rows[0]?.[TEMPLATE_COLUMN_IDS.Harvesting.indexOf('date')]).toBe('11/20/2026');
  });
});
