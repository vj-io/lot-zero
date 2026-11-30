import { describe, expect, it } from 'vitest';
import type { Dataset, EventLot } from '@lotzero/core';
import { generateSeed, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';
import { buildRows, COLUMNS, scopeEvents, toCsv, type FdaRow } from './index';
import { selectLines } from './rows';
import { ev, lb, sixCteDataset, sixCteTrace, T } from './test-fixtures';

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

  // BFA-R6 (user-approved): column 15 of a cool row is now the harvest location; was '' before the fix
  it('FX-R1.2 cool: cooling date; field name is the harvest location (BFA-R6)', () => {
    expect(rows[1]).toEqual(
      R({ CTE: 'cool', ...RAW, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-20T12:00:00-08:00', 'Event Location Description': COOLER, 'Reference Document Type': 'Cooling Record', 'Reference Document Number': 'CR-1', 'Harvest / Cooling / Packing Date': '2026-11-20', 'Farm / Field Name': FARM, 'Record Source Format': 'fax', 'Extraction Confidence': '0.87' }),
    );
  });

  // BFA-R6 (user-approved): column 11 of an initial_pack row is now the packer (TLC source); was '' before the fix
  it('FX-R1.2 initial_pack: packing date on both rows; location without a GLN is the name alone (BFA-R6)', () => {
    expect(rows[2]).toEqual(R({ CTE: 'initial_pack', ...PK, 'Lot Role': 'output', Quantity: '950', 'Unit of Measure': 'LB', 'Event Date/Time': T1, 'Event Location Description': PACKER, 'TLC Source Location Description / Reference': PACKER, 'Harvest / Cooling / Packing Date': '2026-11-21' }));
    expect(rows[3]).toEqual(R({ CTE: 'initial_pack', ...RAW, 'Lot Role': 'input', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': T1, 'Event Location Description': PACKER, 'TLC Source Location Description / Reference': PACKER, 'Harvest / Cooling / Packing Date': '2026-11-21' }));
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
  // BFA-R2 (user-approved): one row per (event, TLC, role, unit); was one 'subject/input' row, Quantity 25
  it('FX-R2.2 / BFA-R2: a TLC on several lines of one event gives one row per (role, unit), same-key quantities summed', () => {
    const e = ev('m1', 'ship', '2026-11-23T09:00:00-08:00', 'nowhere', [lb('RAW-1', 10), lb('RAW-1', 15), lb('RAW-1', 3, 'input')], { tlc_source: 'Farm ref #9' });
    const rows = buildRows(sixCteTrace, { ...ds, events: [e] });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ 'Lot Role': 'input', Quantity: '3', 'Event Location Description': 'nowhere', 'TLC Source Location Description / Reference': 'Farm ref #9' });
    expect(rows[1]).toMatchObject({ 'Lot Role': 'subject', Quantity: '25', 'Event Location Description': 'nowhere', 'TLC Source Location Description / Reference': 'Farm ref #9' });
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

// Bug condition exploration tests (.kiro/specs/bugfix-auditor-2026-11-30, task 1). Written BEFORE the fix:
// each one encodes the expected behavior and fails on the unfixed buildRows. Observed failures are recorded
// in .kiro/specs/bugfix-auditor-2026-11-30/exploration-results.md.
describe('BFA exploration: buildRows bug conditions', () => {
  it('BFA-R1 / FX-R1.1, FX-R1.2, TE-R2.1: seed 412 lists the out-of-trace inputs of transforms ev-04274 and ev-04475 (82 rows)', () => {
    const g = buildGraph(generateSeed(412));
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error('trace failed');
    const rows = buildRows(t.value, g.dataset);
    const pick = (tlc: string, doc: string) => rows.filter((r) => r.CTE === 'transform' && r['Traceability Lot Code'] === tlc && r['Reference Document Number'] === doc);
    const expected = [
      ['TLC-GRL-8268', 'BR-HC-20261124-02', '380', 'Green leaf lettuce'],
      ['TLC-CAR-2506', 'BR-HC-20261124-02', '160', 'Shredded carrot'],
      ['TLC-GRL-0990', 'BR-HC-20261125-02', '340', 'Green leaf lettuce'],
      ['TLC-CAR-7073', 'BR-HC-20261125-02', '160', 'Shredded carrot'],
    ] as const;
    for (const [tlc, doc, qty, product] of expected) {
      expect(pick(tlc, doc).map((r) => [r['Lot Role'], r.Quantity, r['Unit of Measure'], r['Product Description'], r['TLC Source Location Description / Reference']])).toEqual([['input', qty, 'LB', product, '']]);
    }
    expect(rows).toHaveLength(82);
  });

  it('BFA-R2 / FX-R1.1, FX-R2.2: a TLC listed as input 10 LB and output 4 CA gives two rows, input then output', () => {
    const e = ev('m2', 'transform', '2026-11-23T09:00:00-08:00', 'plant', [lb('RAW-1', 10, 'input'), { tlc: 'RAW-1', role: 'output', quantity: 4, uom: 'CA' }], { tlc_source: 'plant', ref_doc_type: 'Batch Record', ref_doc_number: 'BR-9' });
    const rows = buildRows(sixCteTrace, { ...sixCteDataset(), events: [e] });
    expect(rows.map((r) => [r['Traceability Lot Code'], r['Lot Role'], r.Quantity, r['Unit of Measure']])).toEqual([
      ['RAW-1', 'input', '10', 'LB'],
      ['RAW-1', 'output', '4', 'CA'],
    ]);
  });

  it('BFA-R6 / FX-R1.2: column 11 for initial_pack from tlc_source; column 15 for cool from harvest_location', () => {
    const base = sixCteDataset();
    const ds = { ...base, locations: [...base.locations, { id: 'pk2', tenantId: 'demo', name: 'Gorse Packers', type: 'packer' as const, gln: '0999900000444' }] };
    const pack = ev('p1', 'initial_pack', '2026-11-23T08:00:00-08:00', 'pk2', [lb('RAW-1', 100, 'input'), lb('PK-1', 90, 'output')], { pack_date: '2026-11-23', tlc_source: '0999900000444' });
    const coolKnown = ev('c1', 'cool', '2026-11-23T09:00:00-08:00', 'cooler', [lb('RAW-1', 100)], { cooling_date: '2026-11-23', harvest_location: 'farm' });
    const coolUnknown = ev('c2', 'cool', '2026-11-23T10:00:00-08:00', 'cooler', [lb('PK-1', 90)], { cooling_date: '2026-11-23', harvest_location: 'Field 7 north' });
    const rows = buildRows(sixCteTrace, { ...ds, events: [pack, coolKnown, coolUnknown] });
    const packRows = rows.filter((r) => r.CTE === 'initial_pack');
    expect(packRows).toHaveLength(2);
    for (const r of packRows) expect(r['TLC Source Location Description / Reference']).toBe('Gorse Packers (GLN 0999900000444)');
    const cool = rows.filter((r) => r.CTE === 'cool').map((r) => r['Farm / Field Name']);
    expect(cool).toEqual([FARM, 'Field 7 north']);
  });
});

// Preservation tests (.kiro/specs/bugfix-auditor-2026-11-30, task 2). Written BEFORE the fix by observation:
// the expected rows below are the unfixed buildRows output on a dataset outside every BFA bug condition
// (all transform inputs traced, each TLC on one line or on several lines sharing role and unit, no cool row
// with harvest_location, no initial_pack). They must hold before and after the fix.
describe('BFA preservation: buildRows outside the bug conditions', () => {
  const ca = (tlc: string, quantity: number, quantityLb: number, role: EventLot['role'] = 'subject'): EventLot => ({ tlc, role, quantity, uom: 'CA', quantityLb });
  const preservationDataset = (): Dataset => ({
    locations: [
      { id: 'F', tenantId: T, name: 'Quillon Farm', type: 'farm', gln: '0999900000111' },
      { id: 'C', tenantId: T, name: 'Bramblecold', type: 'cooler', gln: '0999900000222' },
      { id: 'P', tenantId: T, name: 'Mirefield Plant', type: 'processor', gln: '0999900000333' },
      { id: 'D', tenantId: T, name: 'Ashgrove DC', type: 'dc' },
    ],
    lots: [
      { tenantId: T, tlc: 'A', productName: 'Romaine, whole head', sourceLocationId: 'F', isOrphan: false },
      { tenantId: T, tlc: 'B', productName: 'Shredded carrot', sourceLocationId: 'F', isOrphan: false },
      { tenantId: T, tlc: 'K', productName: 'Caesar Kit 12 oz', sourceLocationId: 'P', isOrphan: false },
      { tenantId: T, tlc: 'Z', productName: 'Unrelated', isOrphan: false },
    ],
    events: [
      // A on two lines sharing role and unit (3.3)
      ev('h1', 'harvest', '2026-11-20T07:00:00-08:00', 'F', [lb('A', 600), lb('A', 400)], { harvest_date: '2026-11-20', field_name: 'Block 3', ref_doc_type: 'Harvest Log', ref_doc_number: 'HL-1' }, { sourceFormat: 'whatsapp', confidence: 0.9 }),
      // cool without harvest_location: outside isBugCondition_R6
      ev('c1', 'cool', '2026-11-20T12:00:00-08:00', 'C', [lb('A', 1000)], { cooling_date: '2026-11-20', ref_doc_type: 'Cooling Record', ref_doc_number: 'CR-1' }, { sourceFormat: 'fax', confidence: 0.87 }),
      // Z is out of the trace on a ship: excluded today and after the fix (2.3)
      ev('s1', 'ship', '2026-11-21T09:00:00-08:00', 'C', [lb('A', 1000), lb('Z', 5)], { tlc_source: '0999900000111', ref_doc_type: 'BOL', ref_doc_number: 'BOL-1' }, { fromLocationId: 'C', toLocationId: 'P', sourceFormat: 'x12' }),
      ev('r2', 'receive', '2026-11-21T13:00:00-08:00', 'P', [lb('B', 200)], { tlc_source: 'Farm ref #9', ref_doc_type: 'BOL', ref_doc_number: 'BOL-2' }, { fromLocationId: 'F', toLocationId: 'P' }),
      ev('r1', 'receive', '2026-11-21T13:00:00-08:00', 'P', [lb('A', 1000)], { tlc_source: 'F', ref_doc_type: 'BOL', ref_doc_number: 'BOL-1' }, { fromLocationId: 'C', toLocationId: 'P' }),
      // every input in the trace: outside isBugCondition_R1
      ev('t1', 'transform', '2026-11-22T10:00:00-08:00', 'P', [lb('A', 1000, 'input'), lb('B', 200, 'input'), ca('K', 50, 1100, 'output')], { tlc_source: '0999900000333', ref_doc_type: 'Batch Record', ref_doc_number: 'BR-1', pack_date: '2026-11-22' }),
      ev('s2', 'ship', '2026-11-22T15:00:00-08:00', 'P', [ca('K', 30, 660), ca('K', 20, 440)], { tlc_source: 'P', ref_doc_type: 'BOL', ref_doc_number: 'BOL-3' }, { fromLocationId: 'P', toLocationId: 'D' }),
      ev('r3', 'receive', '2026-11-22T20:00:00-08:00', 'D', [ca('K', 50, 1100)], { tlc_source: 'P', ref_doc_type: 'BOL', ref_doc_number: 'BOL-3' }, { fromLocationId: 'P', toLocationId: 'D' }),
      ev('x1', 'receive', '2026-11-22T21:00:00-08:00', 'D', [lb('Z', 5)], {}),
    ],
    products: [],
    partners: [],
  });
  const F = 'Quillon Farm (GLN 0999900000111)';
  const C = 'Bramblecold (GLN 0999900000222)';
  const P = 'Mirefield Plant (GLN 0999900000333)';
  const D = 'Ashgrove DC';
  const A = { 'Traceability Lot Code': 'A', 'Product Description': 'Romaine, whole head' };
  const B = { 'Traceability Lot Code': 'B', 'Product Description': 'Shredded carrot' };
  const K = { 'Traceability Lot Code': 'K', 'Product Description': 'Caesar Kit 12 oz' };
  const BR = { 'Event Date/Time': '2026-11-22T10:00:00-08:00', 'Event Location Description': P, 'Reference Document Type': 'Batch Record', 'Reference Document Number': 'BR-1' };

  it('BFA-R1, BFA-R2, BFA-R6 / FX-R1.1, FX-R1.2, FX-R2.2: harvest, cool, ship, receive and an all-in-trace transform keep today\'s rows (3.1, 3.3, 3.8)', () => {
    const g = buildGraph(preservationDataset());
    const t = trace(g, 'K', 'both');
    if (!t.ok) throw new Error('trace failed');
    expect(t.value.lots.map((l) => l.tlc)).toEqual(['K', 'A', 'B']);
    expect(buildRows(t.value, g.dataset)).toEqual([
      R({ CTE: 'harvest', ...A, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-20T07:00:00-08:00', 'Event Location Description': F, 'Reference Document Type': 'Harvest Log', 'Reference Document Number': 'HL-1', 'Harvest / Cooling / Packing Date': '2026-11-20', 'Farm / Field Name': 'Block 3', 'Record Source Format': 'whatsapp', 'Extraction Confidence': '0.9' }),
      R({ CTE: 'cool', ...A, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-20T12:00:00-08:00', 'Event Location Description': C, 'Reference Document Type': 'Cooling Record', 'Reference Document Number': 'CR-1', 'Harvest / Cooling / Packing Date': '2026-11-20', 'Record Source Format': 'fax', 'Extraction Confidence': '0.87' }),
      R({ CTE: 'ship', ...A, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-21T09:00:00-08:00', 'Event Location Description': C, 'Ship-From Location Description': C, 'Ship-To Location Description': P, 'TLC Source Location Description / Reference': F, 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-1', 'Record Source Format': 'x12' }),
      R({ CTE: 'receive', ...A, 'Lot Role': 'subject', Quantity: '1000', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-21T13:00:00-08:00', 'Event Location Description': P, 'Ship-From Location Description': C, 'Ship-To Location Description': P, 'TLC Source Location Description / Reference': F, 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-1' }),
      R({ CTE: 'receive', ...B, 'Lot Role': 'subject', Quantity: '200', 'Unit of Measure': 'LB', 'Event Date/Time': '2026-11-21T13:00:00-08:00', 'Event Location Description': P, 'Ship-From Location Description': F, 'Ship-To Location Description': P, 'TLC Source Location Description / Reference': 'Farm ref #9', 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-2' }),
      R({ CTE: 'transform', ...A, 'Lot Role': 'input', Quantity: '1000', 'Unit of Measure': 'LB', ...BR }),
      R({ CTE: 'transform', ...B, 'Lot Role': 'input', Quantity: '200', 'Unit of Measure': 'LB', ...BR }),
      R({ CTE: 'transform', ...K, 'Lot Role': 'output', Quantity: '50', 'Unit of Measure': 'CA', ...BR, 'TLC Source Location Description / Reference': P }),
      R({ CTE: 'ship', ...K, 'Lot Role': 'subject', Quantity: '50', 'Unit of Measure': 'CA', 'Event Date/Time': '2026-11-22T15:00:00-08:00', 'Event Location Description': P, 'Ship-From Location Description': P, 'Ship-To Location Description': D, 'TLC Source Location Description / Reference': P, 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-3' }),
      R({ CTE: 'receive', ...K, 'Lot Role': 'subject', Quantity: '50', 'Unit of Measure': 'CA', 'Event Date/Time': '2026-11-22T20:00:00-08:00', 'Event Location Description': D, 'Ship-From Location Description': P, 'Ship-To Location Description': D, 'TLC Source Location Description / Reference': P, 'Reference Document Type': 'BOL', 'Reference Document Number': 'BOL-3' }),
    ]);
  });
});

// Task 3.5 unit tests (.kiro/specs/bugfix-auditor-2026-11-30).
describe('BFA fix: buildRows out-of-trace lines and new cells', () => {
  const base = sixCteDataset();
  const t = '2026-11-23T09:00:00-08:00';

  it('BFA-R1 / FX-R1.1, FX-R1.2: an out-of-trace transform input with no lot record gets an empty product', () => {
    const e = ev('t9', 'transform', t, 'plant', [lb('PK-1', 50, 'input'), lb('GHOST-1', 7, 'input'), { tlc: 'FIN-1', role: 'output', quantity: 5, uom: 'CA', quantityLb: 57 }], { tlc_source: 'plant' });
    const rows = buildRows(sixCteTrace, { ...base, events: [e] });
    const ghost = rows.filter((r) => r['Traceability Lot Code'] === 'GHOST-1');
    expect(ghost.map((r) => [r['Lot Role'], r.Quantity, r['Product Description'], r['TLC Source Location Description / Reference']])).toEqual([['input', '7', '', '']]);
  });

  it('BFA-R1 / FX-R1.1, TE-R2.1: out-of-trace outputs and out-of-trace lines of other CTEs stay excluded (2.3)', () => {
    const tr = ev('t9', 'transform', t, 'plant', [lb('PK-1', 50, 'input'), { tlc: 'OTHER', role: 'output', quantity: 5, uom: 'CA', quantityLb: 50 }], {});
    const pack = ev('p9', 'initial_pack', t, 'packer', [lb('OTHER', 5, 'input'), lb('PK-1', 5, 'output')], {});
    const ship = ev('s9', 'ship', t, 'packer', [lb('PK-1', 5), lb('OTHER', 5, 'input')], {});
    const untouched = ev('t8', 'transform', t, 'plant', [lb('OTHER', 5, 'input'), lb('ZZZ', 5, 'output')], {});
    const rows = buildRows(sixCteTrace, { ...base, events: [tr, pack, ship, untouched] });
    expect(rows.map((r) => r['Traceability Lot Code'])).not.toContain('OTHER');
    expect(rows.map((r) => r['Traceability Lot Code'])).not.toContain('ZZZ');
    expect(rows.map((r) => `${r.CTE}:${r['Traceability Lot Code']}`)).toEqual(['initial_pack:PK-1', 'ship:PK-1', 'transform:PK-1']);
  });

  it('BFA-R1, BFA-R6 / FX-R3.2: a new product or column 15 value starting with "=" is neutralised by toCsv (3.9)', () => {
    const ds = { ...base, lots: [...base.lots, { tenantId: T, tlc: 'EVIL-1', productName: '=HYPERLINK("x")', isOrphan: false }] };
    const tr = ev('t9', 'transform', t, 'plant', [lb('PK-1', 50, 'input'), lb('EVIL-1', 7, 'input'), { tlc: 'FIN-1', role: 'output', quantity: 5, uom: 'CA', quantityLb: 57 }], {});
    const cool = ev('c9', 'cool', t, 'cooler', [lb('RAW-1', 10)], { harvest_location: '=1+1' });
    const rows = buildRows(sixCteTrace, { ...ds, events: [tr, cool] });
    expect(rows.find((r) => r['Traceability Lot Code'] === 'EVIL-1')?.['Product Description']).toBe('=HYPERLINK("x")');
    expect(rows.find((r) => r.CTE === 'cool')?.['Farm / Field Name']).toBe('=1+1');
    const csv = toCsv(rows);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(`'=1+1`);
    expect(csv).not.toMatch(/(^|,)"?=/m);
  });
});

describe('selectLines (FXT-R2.1)', () => {
  it('FXT-R2.1 / FX-R2.1: lists the lines buildRows lists, in its order, with the same summed quantities', () => {
    const ds = sixCteDataset();
    // a duplicate (TLC, role, unit) line on the ship event, so summing is exercised
    const ship = ds.events.find((e) => e.id === 'e4');
    if (ship) ship.lots.push(lb('PK-1', 50));
    const lines = selectLines(sixCteTrace, ds);
    const rows = buildRows(sixCteTrace, ds);
    expect(lines.map((l) => [l.event.cteType, l.tlc, l.role, l.uom, String(l.quantity), l.event.eventTime])).toEqual(
      rows.map((r) => [r.CTE, r['Traceability Lot Code'], r['Lot Role'], r['Unit of Measure'], r.Quantity, r['Event Date/Time']]),
    );
    expect(lines.find((l) => l.event.id === 'e4' && l.tlc === 'PK-1')?.quantity).toBe(1000);
  });
});
