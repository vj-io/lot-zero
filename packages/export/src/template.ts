// FDA template sheets (FXT-R2, FXT-R3, FXT-R4): one sheet per CTE LOT ZERO records, FDA's headings in FDA's order,
// one row per selectLines line, so the rows are the sortable export's lines split by CTE (FX-R2.1, FX-R2.2).
// Pure: no I/O. Cells are not neutralised here; toTemplateXlsx neutralises every cell it writes.
import type { CanonicalEvent, CteType, Dataset, Location, TraceResult } from '@lotzero/core';
import { eventDay, toFdaDate } from './fda-date';
import { lookup, type Lookup } from './lookup';
import { selectLines, type DateRange, type ListedLine } from './rows';
import { CTE_SHEET, TEMPLATE_COLUMN_IDS, TEMPLATE_HEADERS, TEMPLATE_SHEET_NAMES, type ColumnId, type CteSheetName } from './template-headers';

export interface TemplateSheet {
  name: CteSheetName;
  cte: CteType;
  /** TEMPLATE_HEADERS[name] */
  headers: readonly string[];
  /** each row has headers.length cells, not yet neutralised */
  rows: string[][];
}

type Cells = Partial<Record<ColumnId, string>>;
type LocPrefix = 'isr' | 'farm' | 'cooled' | 'src' | 'from' | 'ips' | 'recv';

const CTE_OF: Record<CteSheetName, CteType> = {
  Harvesting: 'harvest',
  Cooling: 'cool',
  'Initial Packing': 'initial_pack',
  Shipping: 'ship',
  Receiving: 'receive',
  Transformation: 'transform',
};

/** Location parts LOT ZERO holds: business name, `lat, lng` as geographic coordinates, city (FXT-R3.1). */
function locationCells(prefix: LocPrefix, l: Location | undefined, unknownId?: string): Cells {
  if (!l) return unknownId ? { [`${prefix}.name`]: unknownId } : {};
  const cells: Cells = { [`${prefix}.name`]: l.name };
  if (typeof l.lat === 'number' && typeof l.lng === 'number') cells[`${prefix}.street`] = `${l.lat}, ${l.lng}`;
  if (l.city) cells[`${prefix}.city`] = l.city;
  return cells;
}

/** A location by id; an id the dataset does not hold is written as the Business Name (FXT-R3.3). */
const byId = (lk: Lookup, prefix: LocPrefix, id: string | undefined): Cells => (id ? locationCells(prefix, lk.location(id), id) : {});

/** TLC Source columns (FXT-R3.4, FXT-R3.5): the KDE resolved by GLN or id, else its value as the reference. */
function tlcSource(lk: Lookup, e: CanonicalEvent): Cells {
  const ref = e.kdes.tlc_source;
  const withRef = (l: Location | undefined, fallbackName?: string): Cells => ({
    ...locationCells('src', l, fallbackName),
    ...(l?.gln ? { 'src.ref': `GLN ${l.gln}` } : {}),
  });
  if (ref) {
    const l = lk.source(ref);
    return l ? withRef(l) : { 'src.ref': ref };
  }
  // initial packing and transformation assign the TLC where they happen
  if (e.cteType === 'initial_pack' || e.cteType === 'transform') return withRef(lk.location(e.locationId), e.locationId);
  return {};
}

const refDoc = (e: CanonicalEvent): Cells => ({ 'ref.type': e.kdes.ref_doc_type ?? '', 'ref.number': e.kdes.ref_doc_number ?? '' });
/** A missing or blank date KDE falls back to the event day, as in dataGaps (BFR-R3 · FXT-R4.1). */
const dated = (kde: string | undefined, e: CanonicalEvent): string => toFdaDate(kde?.trim() ? kde : eventDay(e.eventTime));

/** Distinct output TLCs of an event in e.lots order, joined by `; ` (FXT-R3.8). */
const outputTlcs = (e: CanonicalEvent): string => [...new Set(e.lots.filter((l) => l.role === 'output').map((l) => l.tlc))].join('; ');

function fill(line: ListedLine, lk: Lookup): Cells {
  const e = line.event;
  const prod = lk.product(line.tlc);
  const q = String(line.quantity);
  const isInput = line.role === 'input';
  switch (e.cteType) {
    case 'harvest':
      return {
        ...byId(lk, 'isr', e.toLocationId),
        commodity: prod,
        qty: q,
        uom: line.uom,
        ...byId(lk, 'farm', e.locationId),
        field: e.kdes.field_name ?? '',
        date: dated(e.kdes.harvest_date, e),
        ...refDoc(e),
      };
    case 'cool': {
      const hl = e.kdes.harvest_location;
      return {
        ...byId(lk, 'isr', e.toLocationId),
        commodity: prod,
        qty: q,
        uom: line.uom,
        ...byId(lk, 'cooled', e.locationId),
        date: dated(e.kdes.cooling_date, e),
        ...(hl ? locationCells('farm', lk.source(hl), hl) : {}),
        ...refDoc(e),
      };
    }
    case 'initial_pack':
      return {
        ...(isInput ? { 'in.commodity': prod, 'in.qty': q, 'in.uom': line.uom } : { tlc: line.tlc, 'out.name': prod, 'out.qty': q, 'out.uom': line.uom }),
        field: e.kdes.field_name ?? '',
        ...tlcSource(lk, e),
        date: dated(e.kdes.pack_date, e),
        ...refDoc(e),
      };
    case 'ship':
      return {
        tlc: line.tlc,
        qty: q,
        uom: line.uom,
        'pd.name': prod,
        ...byId(lk, 'isr', e.toLocationId),
        ...byId(lk, 'from', e.fromLocationId ?? e.locationId),
        date: dated(undefined, e),
        ...tlcSource(lk, e),
        ...refDoc(e),
      };
    case 'receive':
      return {
        tlc: line.tlc,
        qty: q,
        uom: line.uom,
        'pd.name': prod,
        ...byId(lk, 'ips', e.fromLocationId),
        ...byId(lk, 'recv', e.locationId),
        date: dated(undefined, e),
        ...tlcSource(lk, e),
        ...refDoc(e),
      };
    case 'transform':
      return {
        ...(isInput
          ? { 'in.tlc': line.tlc, 'in.name': prod, 'in.qty': q, 'in.uom': line.uom, 'out.tlc': outputTlcs(e) }
          : { 'out.tlc': line.tlc, 'out.name': prod, 'out.qty': q, 'out.uom': line.uom }),
        ...tlcSource(lk, e),
        date: dated(undefined, e),
        ...refDoc(e),
      };
  }
}

/**
 * The six CTE sheets in TEMPLATE_SHEET_NAMES order, one row per selectLines line on its CTE's sheet, in the
 * sortable export's order (FXT-R2). Cells LOT ZERO holds no data for are '' (never "N/A", FXT-R3.11).
 */
export function buildTemplateSheets(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): TemplateSheet[] {
  const lk = lookup(trace, ds);
  const sheets = TEMPLATE_SHEET_NAMES.filter((n): n is CteSheetName => n !== 'Introduction').map(
    (name): TemplateSheet => ({ name, cte: CTE_OF[name], headers: TEMPLATE_HEADERS[name], rows: [] }),
  );
  const byName = new Map(sheets.map((s) => [s.name, s]));
  for (const line of selectLines(trace, ds, range)) {
    const name = CTE_SHEET[line.event.cteType];
    const cells: Cells = {
      ...fill(line, lk),
      'x.tlc': line.tlc,
      'x.role': line.role,
      'x.time': line.event.eventTime,
      'x.format': line.event.sourceFormat,
      'x.confidence': String(line.event.confidence),
    };
    byName.get(name)?.rows.push(TEMPLATE_COLUMN_IDS[name].map((id) => cells[id] ?? ''));
  }
  return sheets;
}
