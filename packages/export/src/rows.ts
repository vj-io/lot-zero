// FDA electronic sortable spreadsheet rows (FX-R1, FX-R2, FX-R3.3). The single place row logic lives;
// CSV and XLSX both serialise these rows through COLUMNS so the two formats cannot drift.
import type { CanonicalEvent, CteType, Dataset, Location, LotRole, TraceResult } from '@lotzero/core';
import { lookup } from './lookup';

/** docs/FDA_EXPORT_COLUMNS.md, in order. Columns 3, 16 and 17 are LOT ZERO extensions. */
export const COLUMNS = [
  'CTE',
  'Traceability Lot Code',
  'Lot Role',
  'Product Description',
  'Quantity',
  'Unit of Measure',
  'Event Date/Time',
  'Event Location Description',
  'Ship-From Location Description',
  'Ship-To Location Description',
  'TLC Source Location Description / Reference',
  'Reference Document Type',
  'Reference Document Number',
  'Harvest / Cooling / Packing Date',
  'Farm / Field Name',
  'Record Source Format',
  'Extraction Confidence',
] as const;
export type Column = (typeof COLUMNS)[number];
/** One field per column; cells that do not apply are empty strings, never "N/A". */
export type FdaRow = Record<Column, string>;
/** Inclusive `YYYY-MM-DD` bounds on the event's own (local) date. */
export interface DateRange {
  from?: string;
  to?: string;
}

/** KDE holding column 14 for the CTEs it applies to. */
export const DATE_KDE: Partial<Record<CteType, string>> = { harvest: 'harvest_date', cool: 'cooling_date', initial_pack: 'pack_date' };

/** Code-unit comparison: deterministic across machines and locales, unlike localeCompare. */
export const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const inRange = (eventTime: string, range?: DateRange): boolean => {
  const day = eventTime.slice(0, 10);
  return (!range?.from || day >= range.from) && (!range?.to || day <= range.to);
};

/** Events that touch any lot of the trace (optionally within a date range), by event time then id. */
export function scopeEvents(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): CanonicalEvent[] {
  const tlcs = new Set(trace.lots.map((l) => l.tlc));
  return ds.events
    .filter((e) => inRange(e.eventTime, range) && e.lots.some((l) => tlcs.has(l.tlc)))
    .sort((a, b) => Date.parse(a.eventTime) - Date.parse(b.eventTime) || cmp(a.id, b.id));
}

const describe = (l: Location): string => (l.gln ? `${l.name} (GLN ${l.gln})` : l.name);

/** One listed line: an event and one distinct (TLC, Lot Role, Unit of Measure) of its lines, Quantity summed. */
export interface ListedLine {
  event: CanonicalEvent;
  tlc: string;
  role: LotRole;
  uom: string;
  quantity: number;
}

/**
 * The line selection of the sortable export (FX-R1.1, FX-R2.1, FX-R2.2, BFA-R1, BFA-R2), shared by buildRows and
 * buildTemplateSheets (FXT-R2.1). Events come from scopeEvents (scope comes only from the engine). A line is listed
 * when its TLC is in the trace's lots, or when it is an `input` line of a `transform` (BFA-R1). Lines of an event
 * sharing (TLC, Lot Role, Unit of Measure) are merged, Quantity added in e.lots order (BFA-R2). Sorted by event
 * time, CTE, TLC, event id, Lot Role, Unit of Measure (FX-R2.1), code-unit comparison.
 */
export function selectLines(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): ListedLine[] {
  const inTrace = new Set(trace.lots.map((l) => l.tlc));
  const out: ListedLine[] = [];
  for (const e of scopeEvents(trace, ds, range)) {
    const lines = new Map<string, ListedLine>();
    for (const l of e.lots) {
      if (!inTrace.has(l.tlc) && !(e.cteType === 'transform' && l.role === 'input')) continue;
      const key = `${l.tlc}\u0000${l.role}\u0000${l.uom}`;
      const cur = lines.get(key);
      if (cur) cur.quantity += l.quantity;
      else lines.set(key, { event: e, tlc: l.tlc, role: l.role, uom: l.uom, quantity: l.quantity });
    }
    out.push(...lines.values());
  }
  return out.sort(
    (a, b) =>
      Date.parse(a.event.eventTime) - Date.parse(b.event.eventTime) ||
      cmp(a.event.cteType, b.event.cteType) ||
      cmp(a.tlc, b.tlc) ||
      cmp(a.event.id, b.event.id) ||
      cmp(a.role, b.role) ||
      cmp(a.uom, b.uom),
  );
}

/**
 * Rows for the events `scopeEvents` selects from the trace (scope comes only from the engine): one row per
 * `selectLines` line (FX-R1.1, FX-R2.2, BFA-R2), in its order (FX-R2.1). Out-of-trace ingredients of an in-scope
 * transformation get Product Description from `ds.lots` (empty when no lot record exists).
 */
export function buildRows(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): FdaRow[] {
  const lk = lookup(trace, ds);
  const loc = (id: string | undefined): string => {
    if (!id) return '';
    const l = lk.location(id);
    return l ? describe(l) : id;
  };
  /** tlc_source holds a GLN (seed, X12) or a location id; anything else is shown as given. */
  const source = (ref: string | undefined): string => {
    if (!ref) return '';
    const l = lk.source(ref);
    return l ? describe(l) : ref;
  };
  return selectLines(trace, ds, range).map((line) => toFdaRow(line, lk.product, loc, source));
}

function toFdaRow(line: ListedLine, product: (tlc: string) => string, loc: (id: string | undefined) => string, source: (ref: string | undefined) => string): FdaRow {
  const e = line.event;
  const moves = e.cteType === 'ship' || e.cteType === 'receive';
  const dateKde = DATE_KDE[e.cteType];
  // column 15: field name at harvest; the harvest location (GLN or location id) at cool (BFA-R6)
  const field = e.cteType === 'harvest' ? (e.kdes.field_name ?? '') : e.cteType === 'cool' ? source(e.kdes.harvest_location) : '';
  // the transform's TLC Source is where the new TLC was assigned; it says nothing about an input lot.
  // initial_pack assigns the TLC at the pack location, so every row of it carries the source (BFA-R6).
  const hasSource = moves || e.cteType === 'initial_pack' || (e.cteType === 'transform' && line.role !== 'input');
  return {
    CTE: e.cteType,
    'Traceability Lot Code': line.tlc,
    'Lot Role': line.role,
    'Product Description': product(line.tlc),
    Quantity: String(line.quantity),
    'Unit of Measure': line.uom,
    'Event Date/Time': e.eventTime,
    'Event Location Description': loc(e.locationId),
    'Ship-From Location Description': moves ? loc(e.fromLocationId) : '',
    'Ship-To Location Description': moves ? loc(e.toLocationId) : '',
    'TLC Source Location Description / Reference': hasSource ? source(e.kdes.tlc_source) : '',
    'Reference Document Type': e.kdes.ref_doc_type ?? '',
    'Reference Document Number': e.kdes.ref_doc_number ?? '',
    'Harvest / Cooling / Packing Date': dateKde ? (e.kdes[dateKde] ?? '') : '',
    'Farm / Field Name': field,
    'Record Source Format': e.sourceFormat,
    'Extraction Confidence': String(e.confidence),
  };
}
