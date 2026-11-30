// Hold Lists CSV (RA-R3): one row per Hold Line, one location-only row per empty list, through csvLine (FX-R3.2).
import type { HoldList } from '@lotzero/core';
import { csvLine } from './csv';

export const HOLD_COLUMNS = [
  'Location Type',
  'Location Name',
  'Location ID',
  'Location GLN',
  'Traceability Lot Code',
  'Product Description',
  'Quantity',
  'Unit of Measure',
  'Pounds',
  'Received Date/Time',
  'Ship-From Location',
  'Reference Document Type',
  'Reference Document Number',
  'Root TLC',
] as const;
export type HoldColumn = (typeof HOLD_COLUMNS)[number];
/** One field per column; cells that do not apply are empty strings, never "N/A". */
export type HoldRow = Record<HoldColumn, string>;

/** One row per Hold Line; one location-only row for a Hold List with no lines (RA-R3.3). */
export function holdRows(lists: readonly HoldList[], rootTlc: string): HoldRow[] {
  return lists.flatMap((list): HoldRow[] => {
    const site = { 'Location Type': list.type, 'Location Name': list.name, 'Location ID': list.locationId, 'Location GLN': list.gln ?? '', 'Root TLC': rootTlc };
    if (list.lines.length === 0) {
      return [{ ...site, 'Traceability Lot Code': '', 'Product Description': '', Quantity: '', 'Unit of Measure': '', Pounds: '', 'Received Date/Time': '', 'Ship-From Location': '', 'Reference Document Type': '', 'Reference Document Number': '' }];
    }
    return list.lines.map((l) => ({
      ...site,
      'Traceability Lot Code': l.tlc,
      'Product Description': l.product,
      Quantity: String(l.quantity),
      'Unit of Measure': l.uom,
      Pounds: l.lb === null ? '' : String(l.lb),
      'Received Date/Time': l.receivedAt,
      'Ship-From Location': l.shipFrom,
      'Reference Document Type': l.refDocType,
      'Reference Document Number': l.refDocNumber,
    }));
  });
}

/** Header HOLD_COLUMNS, then holdRows in order, through csvLine (RA-R3.1, RA-R3.4, RA-R3.5). */
export function toHoldListsCsv(lists: readonly HoldList[], rootTlc: string): string {
  return csvLine(HOLD_COLUMNS) + holdRows(lists, rootTlc).map((r) => csvLine(HOLD_COLUMNS.map((c) => r[c]))).join('');
}
