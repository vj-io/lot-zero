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
import { locationResolver, parseClock, parseQty, productFinder, sha256Hex, toIso } from './common';

export const CANONICAL_FIELDS = ['tlc', 'productName', 'quantity', 'uom', 'eventDate', 'eventTime', 'location', 'fromLocation', 'toLocation', 'refDocType', 'refDocNumber'] as const;
export type CanonicalField = (typeof CANONICAL_FIELDS)[number];
/** canonical field -> source header (as printed in the file). */
export type Mapping = Partial<Record<CanonicalField, string>>;
export type CsvCte = 'receive' | 'ship';

export interface ParsedCsv {
  /** one unique key per column; a repeated header name gets `<name> #<n>` (BFC-R11) */
  headers: string[];
  rows: Record<string, string>[];
  /** later columns whose header repeats an earlier one: the printed name and the unique key they were given */
  duplicates: { header: string; key: string }[];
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
  const printed = head.map((h) => h.trim());
  // keys are the printed names; a later column with a name already used gets a unique key, so no column collapses into another (BFC-R11)
  const taken = new Set(printed);
  const used = new Set<string>();
  const nth = new Map<string, number>();
  const duplicates: ParsedCsv['duplicates'] = [];
  const headers = printed.map((h, i) => {
    if (!used.has(h)) {
      used.add(h);
      return h;
    }
    let n = (nth.get(h) ?? 1) + 1;
    let key = h === '' ? `Column ${i + 1}` : `${h} #${n}`;
    while (taken.has(key) || used.has(key)) key = h === '' ? `${key} #${++n}` : `${h} #${++n}`;
    nth.set(h, n);
    used.add(key);
    duplicates.push({ header: h, key });
    return key;
  });
  const rows = body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').trim()])));
  return ok({ headers, rows, duplicates });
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

// event date headers by CTE: a receiving log dates the event by when it was received, a shipping log by when it was shipped
const DATE_HEADERS: Record<CsvCte, string[]> = { receive: ['daterecvd', 'datereceived', 'receiveddate', 'recvddate'], ship: ['shipdate', 'dateshipped'] };

export interface ProposeOptions {
  /** the CTE the file records; a header that names that CTE's date wins over another CTE's (BFC-R11) */
  cte?: CsvCte;
  /** from `parseCsv`; their printed names are reported as `ambiguous` */
  duplicates?: ParsedCsv['duplicates'];
}

/**
 * Deterministic header heuristics (no model call). First header claiming a field wins, except that with a CTE the event date
 * is the header that names that CTE's date, wherever it stands. `ambiguous` lists header names that appear more than once.
 */
export function proposeMapping(headers: string[], opts: ProposeOptions = {}): { mapping: Mapping; unmapped: string[]; ambiguous: string[] } {
  const mapping: Mapping = {};
  const unmapped: string[] = [];
  const own = opts.cte ? DATE_HEADERS[opts.cte] : [];
  const isOwnDate = (h: string | undefined) => h !== undefined && own.includes(squash(h));
  for (const h of headers) {
    const f = SYNONYM_LOOKUP.get(squash(h));
    if (f === undefined) unmapped.push(h);
    else if (mapping[f] === undefined) mapping[f] = h;
    else if (f === 'eventDate' && opts.cte && isOwnDate(h) && !isOwnDate(mapping[f])) {
      unmapped.push(mapping[f]);
      mapping[f] = h;
    } else unmapped.push(h);
  }
  return { mapping, unmapped, ambiguous: [...new Set((opts.duplicates ?? []).map((d) => d.header))] };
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
  // TLC Source of a known lot: its source location's GLN, else its id, as the fax path stores it (BFC-R5 · FAX-R3)
  const locById = new Map(ds.locations.map((l) => [l.id, l]));
  const sourceOfLot = new Map<string, string>();
  for (const l of ds.lots) {
    const src = l.sourceLocationId ? locById.get(l.sourceLocationId) : undefined;
    if (src && !sourceOfLot.has(l.tlc)) sourceOfLot.set(l.tlc, src.gln || src.id);
  }
  const seenLots = new Set<string>();
  return rows.map((r, i): RowResult => {
    const row = i + 1;
    const bad = (code: RowError['code'], message: string, field?: CanonicalField): RowResult => err({ row, code, message, field });
    const get = (f: CanonicalField): string => (mapping[f] ? (r[mapping[f]] ?? '').trim() : '');
    for (const f of REQUIRED_FIELDS[cte]) if (!get(f)) return bad('MISSING_VALUE', `Row ${row}: ${f} is empty`, f);

    const tlc = get('tlc');
    const qty = parseQty(get('quantity'));
    if (qty === undefined) return bad('BAD_VALUE', `Row ${row}: quantity "${get('quantity')}" is not a number`, 'quantity');
    if (get('eventTime')) {
      const clock = parseClock(get('eventTime'));
      if (!clock.ok) return bad('BAD_VALUE', `Row ${row}: ${clock.error}`, 'eventTime');
    }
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
    const source = sourceOfLot.get(tlc);
    const kdes: Record<string, string> = {
      ...(source ? { tlc_source: source } : {}),
      ...(docNumber ? { ref_doc_type: get('refDocType') || 'BOL', ref_doc_number: docNumber } : {}),
    };
    const candidate = {
      id: `evt-csv-${sha256Hex(`${fileName}|${row}|${tlc}`).slice(0, 16)}`,
      tenantId,
      cteType: cte,
      epcisType: EPCIS_TYPE_FOR_CTE[cte],
      eventTime: when.value,
      locationId: at.value.id,
      // both ends of the hop, as the seed and X12 paths record them: a receive happens at the receiving location, a ship at the shipping one (BFS-R1)
      ...(cte === 'receive' ? { fromLocationId: other.value.id, toLocationId: at.value.id } : { fromLocationId: at.value.id, toLocationId: other.value.id }),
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
