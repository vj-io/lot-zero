import Papa from 'papaparse';
import {
  CanonicalEvent,
  EPCIS_TYPE_FOR_CTE,
  err,
  MAX_SESSION_EVENTS,
  ok,
  toPounds,
  type Dataset,
  type EventLot,
  type Location,
  type Lot,
  type Result,
} from '@lotzero/core';
import { locationResolver, parseQty, productFinder, sha256Hex, toIso } from './common';

export const CANONICAL_FIELDS = ['tlc', 'productName', 'quantity', 'uom', 'eventDate', 'eventTime', 'location', 'fromLocation', 'toLocation', 'refDocType', 'refDocNumber'] as const;
export type CanonicalField = (typeof CANONICAL_FIELDS)[number];
/** canonical field -> source header (as printed in the file). */
export type Mapping = Partial<Record<CanonicalField, string>>;
export type CsvCte = 'receive' | 'ship';

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

/** Receiving logs run to a few dozen columns; columns x rows is the cost of building row objects. */
export const MAX_CSV_COLUMNS = 200;
const fmt = (n: number) => n.toLocaleString('en-US');

/** BOM, CRLF, quoted commas and ragged rows are tolerated; never throws. At most MAX_CSV_COLUMNS columns and MAX_SESSION_EVENTS rows. */
export function parseCsv(text: string): Result<ParsedCsv, string> {
  const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ''), { header: false, skipEmptyLines: 'greedy' });
  const [head, ...body] = parsed.data;
  if (!head || head.every((h) => h.trim() === '')) return err('The CSV has no header row');
  if (head.length > MAX_CSV_COLUMNS) return err(`The CSV has ${fmt(head.length)} columns; at most ${MAX_CSV_COLUMNS} are supported`);
  if (body.length > MAX_SESSION_EVENTS)
    return err(`The CSV has ${fmt(body.length)} data rows; at most ${fmt(MAX_SESSION_EVENTS)} fit in a session, so split the file`);
  const headers = head.map((h) => h.trim());
  const rows = body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').trim()])));
  return ok({ headers, rows });
}

// Keys are normalised headers: lowercase, punctuation stripped (no spaces).
const SYNONYMS: Record<CanonicalField, string[]> = {
  tlc: ['tlc', 'lot', 'lotno', 'lotnumber', 'lotnum', 'lotid', 'lotcode', 'batch', 'batchno', 'batchnumber', 'traceabilitylotcode'],
  productName: ['item', 'itemdesc', 'itemdescription', 'product', 'productname', 'description', 'desc'],
  quantity: ['qty', 'quantity', 'qtyrecvd', 'qtyreceived', 'qtyshipped', 'amount'],
  uom: ['unit', 'uom', 'unitofmeasure', 'units'],
  eventDate: ['date', 'daterecvd', 'datereceived', 'receiveddate', 'recvddate', 'shipdate', 'dateshipped', 'eventdate'],
  eventTime: ['time', 'timerecvd', 'timereceived', 'eventtime', 'shiptime'],
  location: ['store', 'storeno', 'storenumber', 'location', 'site', 'facility', 'receivingstore', 'receivinglocation', 'receivedat'],
  fromLocation: ['supplier', 'supplierfrom', 'from', 'fromlocation', 'vendor', 'shipper', 'shippedfrom', 'origin', 'sentfrom'],
  toLocation: ['to', 'tolocation', 'shipto', 'destination', 'customer', 'consignee'],
  refDocType: ['doctype', 'refdoctype', 'referencetype'],
  refDocNumber: ['bol', 'bolno', 'bolnumber', 'refdoc', 'refdocnumber', 'docnumber', 'docno', 'referencenumber', 'referenceno'],
};
const SYNONYM_LOOKUP = new Map<string, CanonicalField>(CANONICAL_FIELDS.flatMap((f) => SYNONYMS[f].map((s): [string, CanonicalField] => [s, f])));
const squash = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Deterministic header heuristics (no model call). First header claiming a field wins. */
export function proposeMapping(headers: string[]): { mapping: Mapping; unmapped: string[] } {
  const mapping: Mapping = {};
  const unmapped: string[] = [];
  for (const h of headers) {
    const f = SYNONYM_LOOKUP.get(squash(h));
    if (f && mapping[f] === undefined) mapping[f] = h;
    else unmapped.push(h);
  }
  return { mapping, unmapped };
}

export const REQUIRED_FIELDS: Record<CsvCte, CanonicalField[]> = {
  receive: ['tlc', 'quantity', 'uom', 'eventDate', 'location', 'fromLocation'],
  ship: ['tlc', 'quantity', 'uom', 'eventDate', 'location', 'toLocation'],
};

/** FAX-R3.3: names the required canonical fields that no header is mapped to. */
export function missingRequired(mapping: Mapping, cte: CsvCte): CanonicalField[] {
  return REQUIRED_FIELDS[cte].filter((f) => !mapping[f]);
}

export interface RowError {
  /** 1-based data row number (header excluded) */
  row: number;
  field?: CanonicalField;
  code: 'MISSING_VALUE' | 'BAD_VALUE' | 'UNKNOWN_LOCATION' | 'UNKNOWN_UOM' | 'INVALID_EVENT';
  message: string;
}
export type RowResult = Result<{ event: CanonicalEvent; newLots: Lot[] }, RowError>;

export interface ApplyOptions {
  cte: CsvCte;
  dataset: Dataset;
  tenantId: string;
  fileName: string;
}

/** Per-row results; a bad row never rejects the good ones (FAX-R3.4). Re-ingest yields the same ids. */
export function applyMapping(rows: Record<string, string>[], mapping: Mapping, opts: ApplyOptions): RowResult[] {
  const { cte, dataset: ds, tenantId, fileName } = opts;
  // built once per call, not per row (review 2026-11-30 M2)
  const resolveLocation = locationResolver(ds);
  const findProduct = productFinder(ds);
  const knownLots = new Set(ds.lots.map((l) => l.tlc));
  const seenLots = new Set<string>();
  return rows.map((r, i): RowResult => {
    const row = i + 1;
    const bad = (code: RowError['code'], message: string, field?: CanonicalField): RowResult => err({ row, code, message, field });
    const get = (f: CanonicalField): string => (mapping[f] ? (r[mapping[f]] ?? '').trim() : '');
    for (const f of REQUIRED_FIELDS[cte]) if (!get(f)) return bad('MISSING_VALUE', `Row ${row}: ${f} is empty`, f);

    const tlc = get('tlc');
    const qty = parseQty(get('quantity'));
    if (qty === undefined) return bad('BAD_VALUE', `Row ${row}: quantity "${get('quantity')}" is not a number`, 'quantity');
    const when = toIso(get('eventDate'), get('eventTime'));
    if (!when.ok) return bad('BAD_VALUE', `Row ${row}: ${when.error}`, 'eventDate');

    const place = (f: 'location' | 'fromLocation' | 'toLocation'): Result<Location, RowError> => {
      const loc = resolveLocation(get(f));
      return loc ? ok(loc) : err({ row, field: f, code: 'UNKNOWN_LOCATION', message: `Row ${row}: ${f} "${get(f)}" is not a known location` });
    };
    const at = place('location');
    if (!at.ok) return at;
    const other = place(cte === 'receive' ? 'fromLocation' : 'toLocation');
    if (!other.ok) return other;

    const product = findProduct(tlc, get('productName'));
    const uom = get('uom').toUpperCase();
    const lb = toPounds(qty, uom, product);
    if (!lb.ok && lb.error.code === 'UNKNOWN_UOM') return bad('UNKNOWN_UOM', `Row ${row}: ${lb.error.message}`, 'uom');
    const lot: EventLot = { tlc, role: 'subject', quantity: qty, uom, ...(lb.ok ? { quantityLb: lb.value } : {}) };

    const docNumber = get('refDocNumber');
    const kdes: Record<string, string> = docNumber ? { ref_doc_type: get('refDocType') || 'BOL', ref_doc_number: docNumber } : {};
    const candidate = {
      id: `evt-csv-${sha256Hex(`${fileName}|${row}|${tlc}`).slice(0, 16)}`,
      tenantId,
      cteType: cte,
      epcisType: EPCIS_TYPE_FOR_CTE[cte],
      eventTime: when.value,
      locationId: at.value.id,
      ...(cte === 'receive' ? { fromLocationId: other.value.id } : { toLocationId: other.value.id }),
      lots: [lot],
      kdes,
      sourceFormat: 'csv',
      confidence: 1,
      rawRef: `${fileName}#row${row}`,
    };
    const event = CanonicalEvent.safeParse(candidate);
    if (!event.success) return bad('INVALID_EVENT', `Row ${row}: ${event.error.issues[0]?.message ?? 'invalid event'}`);

    const newLots: Lot[] = [];
    if (!knownLots.has(tlc) && !seenLots.has(tlc)) {
      seenLots.add(tlc);
      newLots.push({ tenantId, tlc, productName: get('productName') || tlc, ...(product ? { sku: product.sku } : {}), isOrphan: true });
    }
    return ok({ event: event.data, newLots });
  });
}
