import { describe, expect, it } from 'vitest';
import type { HoldList } from '@lotzero/core';
import { parseCsv } from './csv';
import { NO_RECEIPT_NOTE } from './holds';
import { HOLD_COLUMNS, holdRows, toHoldListsCsv } from './holds-csv';

const full: HoldList = {
  locationId: 'loc-s1',
  name: 'Alder Store',
  type: 'store',
  gln: '0999900000999',
  lines: [
    { tlc: 'TLC-1', product: 'Kit, 12 oz', quantity: 40, uom: 'CA', lb: 360, receivedAt: '2026-11-24T08:00:00-08:00', shipFrom: 'North DC', refDocType: 'ASN', refDocNumber: 'A-1', via: 'receive', eventIds: ['e1'] },
    { tlc: 'TLC-2', product: 'Kit', quantity: 5, uom: 'EA', lb: null, receivedAt: '2026-11-24T09:00:00-08:00', shipFrom: '', refDocType: '', refDocNumber: '', via: 'ship', eventIds: ['e2'] },
  ],
  totals: { lots: 2, quantityByUom: [{ uom: 'CA', quantity: 40 }, { uom: 'EA', quantity: 5 }], lb: 360, lbComplete: false },
};
const empty: HoldList = { locationId: 'loc-s2', name: 'Birch Store', type: 'store', lines: [], totals: { lots: 0, quantityByUom: [], lb: 0, lbComplete: true }, note: NO_RECEIPT_NOTE };

describe('Hold Lists CSV (RA-R9.4)', () => {
  it('RA-R3.2: HOLD_COLUMNS value', () => {
    expect([...HOLD_COLUMNS]).toEqual([
      'Location Type', 'Location Name', 'Location ID', 'Location GLN', 'Traceability Lot Code', 'Product Description', 'Quantity',
      'Unit of Measure', 'Pounds', 'Received Date/Time', 'Ship-From Location', 'Reference Document Type', 'Reference Document Number', 'Root TLC',
    ]);
  });

  it('RA-R3.1 / RA-R3.7: one row per line, Pounds empty when unknown, never N/A', () => {
    const rows = holdRows([full], 'ROOT');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ 'Location Type': 'store', 'Location GLN': '0999900000999', Quantity: '40', Pounds: '360', 'Root TLC': 'ROOT' });
    expect(rows[1]?.Pounds).toBe('');
    expect(toHoldListsCsv([full], 'ROOT')).not.toContain('N/A');
  });

  it('RA-R3.5 / FX-R3.2: a field =1+1 is written \'=1+1', () => {
    const csv = toHoldListsCsv([{ ...full, name: '=1+1' }], 'ROOT');
    expect(parseCsv(csv)[1]?.[1]).toBe("'=1+1");
  });

  it('RA-R3.3: an empty list is one row with the lot columns empty', () => {
    const cells = parseCsv(toHoldListsCsv([empty], 'ROOT'))[1];
    expect(cells).toEqual(['store', 'Birch Store', 'loc-s2', '', '', '', '', '', '', '', '', '', '', 'ROOT']);
  });

  it('RA-R3.4: CRLF line endings and RFC 4180 quoting', () => {
    const csv = toHoldListsCsv([full], 'ROOT');
    expect(csv.startsWith(`${HOLD_COLUMNS.join(',')}\r\n`)).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(csv.replaceAll('\r\n', '')).not.toMatch(/\n/);
    expect(csv).toContain('"Kit, 12 oz"');
  });
});
