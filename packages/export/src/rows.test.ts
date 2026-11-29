import { describe, expect, it } from 'vitest';
import { buildRows, COLUMNS, scopeEvents, type FdaRow } from './index';
import { ev, lb, sixCteDataset, sixCteTrace } from './test-fixtures';

const EMPTY = Object.fromEntries(COLUMNS.map((c) => [c, ''])) as FdaRow;
const R = (o: Partial<FdaRow>): FdaRow => ({ ...EMPTY, 'Record Source Format': 'csv', 'Extraction Confidence': '1', ...o });
const FARM = 'Quillon Farm (GLN 0999900000111)';
const COOLER = 'Bramblecold (GLN 0999900000222)';
const PACKER = 'Thistle Packhouse';
const PLANT = 'Mirefield Plant (GLN 0999900000333)';
const RAW = { 'Traceability Lot Code': 'RAW-1', 'Product Description': 'Romaine, whole head' };
const PK = { 'Traceability Lot Code': 'PK-1', 'Product Description': 'Romaine hearts, packed' };

describe('COLUMNS (FX-1)', () => {
  it('FX-R1.2: the 17 columns of docs/FDA_EXPORT_COLUMNS.md, in order', () => {
    expect(COLUMNS).toHaveLength(17);
    expect(COLUMNS[0]).toBe('CTE');
    expect(COLUMNS[1]).toBe('Traceability Lot Code');
    expect(COLUMNS[6]).toBe('Event Date/Time');
    expect(COLUMNS[16]).toBe('Extraction Confidence');
  });
});

describe('buildRows row shape per CTE (FX-1)', () => {
  const rows = buildRows(sixCteTrace, sixCteDataset());
  const T1 = '2026-11-21T08:00:00-08:00';
  const T6 = '2026-11-22T10:00:00-08:00';

  it('FX-R1.1/FX-R2.1: one row per (event, TLC) in the trace, sorted by time, CTE, TLC; OTHER excluded', () => {
    expect(rows.map((r) => `${r.CTE}:${r['Traceability Lot Code']}`)).toEqual([
      'harvest:RAW-1',
      'cool:RAW-1',
      'initial_pack:PK-1',
      'initial_pack:RAW-1',
      'ship:PK-1',
      'receive:PK-1',
      'transform:FIN-1',
      'transform:PK-1',
    ]);
  });

  it('FX-R1.2 harvest: harvest date and field name; no ship-from/to or TLC source', () => {
    expect(rows[0]).toEqual(
      R({ CTE: 'harvest', ...RAW, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-20T07:00:00-08:00', 'Event Location Description': FARM, 'Reference Document Type': 'Harvest Log', 'Reference Document Number': 'HL-1', 'Harvest / Cooling / Packing Date': '2026-11-20', 'Farm / Field Name': 'Block 3', 'Record Source Format': 'whatsapp', 'Extraction Confidence': '0.9' }),
    );
  });

  it('FX-R1.2 cool: cooling date; field name empty', () => {
    expect(rows[1]).toEqual(
      R({ CTE: 'cool', ...RAW, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-20T12:00:00-08:00', 'Event Location Description': COOLER, 'Reference Document Type': 'Cooling Record', 'Reference Document Number': 'CR-1', 'Harvest / Cooling / Packing Date': '2026-11-20', 'Record Source Format': 'fax', 'Extraction Confidence': '0.87' }),
    );
  });

  it('FX-R1.2 initial_pack: packing date on both rows; location without a GLN is the name alone', () => {
    expect(rows[2]).toEqual(R({ CTE: 'initial_pack', ...PK, 'Lot Role': 'output', Quantity: '950', 'Unit of Measure': 'LB', 'Event Date/Time': T1, 'Event Location Description': PACKER, 'Harvest / Cooling / Packing Date': '2026-11-21' }));
    expect(rows[3]).toEqual(R({ CTE: 'initial_pack', ...RAW, 'Lot Role': 'input', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': T1, 'Event Location Description': PACKER, 'Harvest / Cooling / Packing Date': '2026-11-21' }));
  });

  it('FX-R1.2 ship: ship-from, ship-to, TLC source (a location id resolved to its description), reference document', () => {
    expect(rows[4]).toEqual(
      R({ CTE: 'ship', ...PK, 'Lot Role': 'subject', Quantity: '950', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-21T15:00:00-08:00', 'Event Location Description': PACKER, 'Ship-From Location Description': PACKER, 'Ship-To Location Description': PLANT, 'TLC Source Location Description / Reference': PACKER, 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-7', 'Record Source Format': 'x12' }),
    );
  });

  it('FX-R1.2 receive: same KDEs as ship, at the receiving location', () => {
    expect(rows[5]).toEqual(
      R({ CTE: 'receive', ...PK, 'Lot Role': 'subject', Quantity: '950', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-21T18:00:00-08:00', 'Event Location Description': PLANT, 'Ship-From Location Description': PACKER, 'Ship-To Location Description': PLANT, 'TLC Source Location Description / Reference': PACKER, 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-7' }),
    );
  });

  it('FX-R1.2 transform: TLC source (a GLN resolved) on the output row only; no packing date', () => {
    expect(rows[6]).toEqual(
      R({ CTE: 'transform', 'Traceability Lot Code': 'FIN-1', 'Product Description': 'Caesar Kit 12 oz', 'Lot Role': 'output', Quantity: '100', 'Unit of Measure': 'CA', 'Event Date/Time': T6, 'Event Location Description': PLANT, 'TLC Source Location Description / Reference': PLANT, 'Reference Document Type': 'Batch Record', 'Reference Document Number': 'BR-1' }),
    );
    expect(rows[7]).toEqual(R({ CTE: 'transform', ...PK, 'Lot Role': 'input', Quantity: '950', 'Unit of Measure': 'LB', 'Event Date/Time': T6, 'Event Location Description': PLANT, 'Reference Document Type': 'Batch Record', 'Reference Document Number': 'BR-1' }));
  });

  it('FX-R1.2: non-applicable cells are empty, never "N/A"', () => {
    for (const r of rows) for (const c of COLUMNS) expect(r[c]).not.toMatch(/^n\/?a$/i);
  });
});

describe('buildRows edge cases', () => {
  const ds = sixCteDataset();
  it('FX-R2.2: a TLC on two lines of one event is one row (roles joined, same-role quantities summed)', () => {
    const e = ev('m1', 'ship', '2026-11-23T09:00:00-08:00', 'nowhere', [lb('RAW-1', 10), lb('RAW-1', 15), lb('RAW-1', 3, 'input')], { tlc_source: 'Farm ref #9' });
    const rows = buildRows(sixCteTrace, { ...ds, events: [e] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ 'Lot Role': 'subject/input', Quantity: '25', 'Event Location Description': 'nowhere', 'TLC Source Location Description / Reference': 'Farm ref #9' });
  });

  it('FX-R2.1: equal times sort by CTE then TLC', () => {
    const t = '2026-11-23T09:00:00-08:00';
    // TLC order alone would give FIN-1, PK-1, RAW-1; CTE must win first (receive < ship)
    const events = [ev('a', 'ship', t, 'farm', [lb('PK-1', 1), lb('FIN-1', 1)], {}), ev('b', 'receive', '2026-11-23T17:00:00Z', 'farm', [lb('RAW-1', 1)], {})];
    expect(buildRows(sixCteTrace, { ...ds, events }).map((r) => `${r.CTE}:${r['Traceability Lot Code']}`)).toEqual(['receive:RAW-1', 'ship:FIN-1', 'ship:PK-1']);
  });
});

describe('date-range filter (FX-4)', () => {
  const ds = sixCteDataset();
  it('FX-R3.3: keeps events whose own local date is within [from, to], inclusive', () => {
    const days = (range: { from?: string; to?: string }) => [...new Set(buildRows(sixCteTrace, ds, range).map((r) => r['Event Date/Time'].slice(0, 10)))];
    expect(days({})).toEqual(['2026-11-20', '2026-11-21', '2026-11-22']);
    expect(days({ from: '2026-11-21' })).toEqual(['2026-11-21', '2026-11-22']);
    expect(days({ to: '2026-11-21' })).toEqual(['2026-11-20', '2026-11-21']);
    expect(days({ from: '2026-11-21', to: '2026-11-21' })).toEqual(['2026-11-21']);
    expect(days({ from: '2026-11-23' })).toEqual([]);
  });

  it('FX-R3.3: the local date decides, not UTC (23:30 at -08:00 is still that day)', () => {
    const late = ev('late', 'receive', '2026-11-24T23:30:00-08:00', 'plant', [lb('PK-1', 1)], {});
    expect(buildRows(sixCteTrace, { ...ds, events: [late] }, { to: '2026-11-24' })).toHaveLength(1);
    expect(buildRows(sixCteTrace, { ...ds, events: [late] }, { from: '2026-11-25' })).toHaveLength(0);
  });

  it('scopeEvents: events touching a traced lot, by time', () => {
    expect(scopeEvents(sixCteTrace, ds).map((e) => e.id)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6']);
  });
});
