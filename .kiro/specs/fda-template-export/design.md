# Design Document: FDA Template Workbook export

## Overview

LOT ZERO's sortable export (`buildRows` → `toCsv` / `toXlsx`) writes one sheet with a CTE column. This feature adds a second XLSX file, the FDA Template Workbook, laid out like FDA's illustrative template: an `Introduction` sheet, then one sheet per CTE that LOT ZERO records, with FDA's column headings in FDA's order and five LOT ZERO Extension Columns appended.

The design keeps one rule for "what is in the file". The grouping and ordering logic now inside `buildRows` moves into a new exported function, `selectLines`. `buildRows` becomes a map over `selectLines`, so its output (and `fixtures/golden/scenario-0412.csv`) stays byte-identical. The template builder reads the same `selectLines` output, so every Sortable Row has exactly one Template Row by construction, and the property tests check that claim independently.

The work splits into:

1. `packages/export`: extract `selectLines`; add header constants, FDA date conversion, a pure sheet builder (`buildTemplateSheets`) and an XLSX writer (`toTemplateXlsx`) that returns a `Result`.
2. `apps/web`: `format=fda-template` on `/api/export/fda`, a wider `fileName` kind, a fourth `ExportKind`, a fourth Exorcise card, and the Flow A count 3 → 4.
3. `packages/mcp-server`: `fda-template` in both `format` enums of `export_fda_sheet`.
4. `docs/FDA_EXPORT_COLUMNS.md`: both layouts.

No new dependency. `exceljs` 4.4.0 is already a dependency of `packages/export`.

### Research findings that shape the design

- **FDA's template** (`docs/reference/fda-sortable-spreadsheet-template.txt`, extracted from the PDF at `fda.gov/media/179616`; the Excel version is `fda.gov/media/179617`, cited in `TEMPLATE_NOTE` and in Requirement 6.3). Each PDF page is one slice of one tab: the tab name, then the column headings, then one `Enter your KDEs Here` per column. Counting those markers per page gives the exact column count of each tab: Harvesting 25, Cooling 30, Initial Packing 47, Shipping 36, Receiving 36, Transformation 31. The text from page 50 onward repeats the pages in reverse order with extra spaces and is ignored.
- **FDA's own date format** is `mm/dd/yyyy` on every date column. FDA writes `State or Region` / `ZIP or Postal Code` on some tabs and `State/Region` / `ZIP/Postal Code` on others; the headings are copied as written.
- **exceljs**: `addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })` freezes row 1 and `ws.autoFilter = { from, to }` sets the filter, as `toXlsx` already does. A string passed to `addRow` is stored as a shared-string text cell, so Requirement 3.12 holds as long as every value is a `string`. `wb.xlsx.writeBuffer()` returns a promise that can reject; that is the failure the new `Result` covers.
- **`arbSupplyDag`** (`packages/trace/src/testing/arbitraries.ts`) emits `harvest`, `ship`, `receive` and `transform` events, never `cool` or `initial_pack`, gives every event a unique `ref_doc_number` (`D-<seq>`) and uses location ids as `tlc_source`. The property tests therefore add `sixCteDataset()` (`packages/export/src/test-fixtures.ts`, one event per CTE) and the seed scenario 0412 as example tests, so the Cooling and Initial Packing sheets are exercised too.

## Architecture

```mermaid
flowchart LR
  subgraph engine["@lotzero/trace"]
    T[trace]
  end
  subgraph exp["@lotzero/export"]
    SL[selectLines<br/>rows.ts]
    BR[buildRows<br/>rows.ts]
    BT[buildTemplateSheets<br/>template.ts]
    TX[toTemplateXlsx<br/>template-xlsx.ts]
    H[TEMPLATE_HEADERS<br/>template-headers.ts]
    D[toFdaDate / parseFdaDate<br/>fda-date.ts]
    N[neutralise<br/>sanitize.ts]
    CSV[toCsv]
    XL[toXlsx]
  end
  T --> SL
  SL --> BR --> CSV & XL
  SL --> BT
  H --> BT
  D --> BT
  BT --> TX
  N --> TX
  N --> CSV & XL
  TX --> R["/api/export/fda<br/>format=fda-template"]
  TX --> M["MCP export_fda_sheet<br/>format: fda-template"]
  R --> UI[ExorcisePanel<br/>4th card]
```

Dependency direction is unchanged: `core` ← `trace` ← `export` ← `mcp-server`, `apps/web`.

### Design decisions

| Decision | Alternatives | Why |
|----------|--------------|-----|
| Extract `selectLines` from `buildRows`; both exports map over it. | Call `buildRows` and re-split its rows by CTE. | `FdaRow` has merged location strings (`name (GLN …)`) and no event id, so the template would have to re-parse them. Sharing the line selection keeps one scope rule and gives the template the raw event. |
| Pure `buildTemplateSheets` (rows of strings) separate from `toTemplateXlsx` (bytes). | One async function. | Mirrors `buildRows` / `toXlsx`. Property tests run on the pure function at 100+ iterations without unzipping XLSX; one example test reads the bytes back. |
| Headers keyed by short column ids (`isr.name`, `qty`, …) in a `const` table. | Key cells by full header text; generate headers from a prefix. | Full text keys are 100+ characters and easy to mistype; generated text hides FDA's inconsistent wording. Ids are checked by TypeScript (`Partial<Record<ColumnId, string>>`), headers stay literal and auditable. |
| `toTemplateXlsx` returns `Promise<Result<Uint8Array<ArrayBuffer>, TemplateError>>`. | Throw like `toXlsx`. | Steering requires `Result` for functions that can fail; `writeBuffer` can reject. `toXlsx` is left as is (out of scope, golden-adjacent). |
| Event-level columns (TLC Source, transformation location, CTE date) are filled on every row of the event, whatever the Lot Role. | Fill only on output rows, as `buildRows` column 11 does. | FDA's tab describes one event per row; an `input` row with an empty transformation location would read as missing data. `buildRows` is unchanged. |
| MCP `preview` for `fda-template` is the first five Sortable Rows. | First five Template Rows keyed by FDA header. | Same records (Requirement 2.2), compact keys, same shape as today. |

## Components and Interfaces

### `packages/export/src/rows.ts` (changed)

```ts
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
 * buildTemplateSheets. Events from scopeEvents; a line is listed when its TLC is in the trace or it is an `input`
 * line of a `transform`; lines sharing (TLC, role, uom) are merged with quantities added in e.lots order.
 * Sorted by event time, CTE, TLC, event id, Lot Role, Unit of Measure (code-unit comparison).
 */
export function selectLines(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): ListedLine[];

/** Unchanged signature and output: selectLines(...).map(toFdaRow). */
export function buildRows(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): FdaRow[];
```

Byte-identity argument: today `buildRows` sorts by `(at, row.CTE, row.TLC, id, row['Lot Role'], row['Unit of Measure'])`. Each of these equals a `ListedLine` field (`Date.parse(event.eventTime)`, `event.cteType`, `tlc`, `event.id`, `role`, `uom`), so sorting lines before mapping gives the same order. Quantity summing keeps the same loop over `e.lots`, so floating-point sums are identical. Row cell code moves into a private `toFdaRow(line, ctx)` unchanged. `golden.test.ts`, `rows.test.ts` and `rows.pbt.test.ts` pass without edits; `fixtures/golden/` is not touched.

A small shared lookup moves out of `buildRows` into a private helper both files use:

```ts
// packages/export/src/lookup.ts (new, not exported from index)
export interface Lookup {
  product(tlc: string): string;                 // trace productName, else first ds.lots record, else ''
  location(id: string): Location | undefined;   // by id
  source(ref: string): Location | undefined;    // by GLN, then by id (tlc_source, harvest_location)
}
export function lookup(trace: Pick<TraceResult, 'lots'>, ds: Dataset): Lookup;
```

`buildRows` keeps its `describe(l)` formatting on top of `Lookup`, so its strings do not change.

### `packages/export/src/fda-date.ts` (new)

```ts
/** `YYYY-MM-DD` that names a real calendar day → `mm/dd/yyyy`; anything else → the value unchanged. Never throws. */
export function toFdaDate(value: string): string;
/** `mm/dd/yyyy` that names a real calendar day → `YYYY-MM-DD`; otherwise err. */
export function parseFdaDate(value: string): Result<string, { code: 'BAD_DATE'; message: string }>;
/** The `YYYY-MM-DD` written in an ISO 8601 date-time, with no time-zone conversion (Assumption 7). */
export const eventDay = (eventTime: string): string => eventTime.slice(0, 10);
```

Calendar check: regex `^(\d{4})-(\d{2})-(\d{2})$`, then `Date.UTC(y, m - 1, d)` read back with `getUTCFullYear/Month/Date` must give the same `y, m, d` (rejects `2026-02-30`, `2026-13-01`). Years `0000`–`9999` are accepted as written (four digits both ways). The value returned for a non-date is neutralised later with every other cell (Requirement 4.3).

### `packages/export/src/template-headers.ts` (new)

```ts
export const TEMPLATE_SHEET_NAMES = ['Introduction', 'Harvesting', 'Cooling', 'Initial Packing', 'Shipping', 'Receiving', 'Transformation'] as const;
export const CTE_SHEET: Record<CteType, CteSheetName> = { harvest: 'Harvesting', cool: 'Cooling', initial_pack: 'Initial Packing', ship: 'Shipping', receive: 'Receiving', transform: 'Transformation' };
export const EXTENSION_COLUMNS = ['LOT ZERO Traceability Lot Code', 'LOT ZERO Lot Role', 'LOT ZERO Event Date/Time', 'LOT ZERO Record Source Format', 'LOT ZERO Extraction Confidence'] as const;

/** Per CTE Sheet: [column id, FDA heading] in FDA's order. Headings copied from the reference text (Assumption 1). */
export const FDA_COLUMNS: { readonly [S in CteSheetName]: readonly (readonly [ColumnId, string])[] };
/** FDA headings then EXTENSION_COLUMNS: row 1 of each CTE Sheet. */
export const TEMPLATE_HEADERS: { readonly [S in CteSheetName]: readonly string[] };
/** FDA date columns per sheet, by id (Requirement 4.1, test 10.3). */
export const DATE_COLUMNS: { readonly [S in CteSheetName]: readonly ColumnId[] };
```

`ColumnId` is a string-literal union of the ids in the tables below. The full heading list is in [Data Models](#exact-column-headings).

### `packages/export/src/template.ts` (new, pure)

```ts
export interface TemplateSheet {
  name: CteSheetName;
  cte: CteType;
  headers: readonly string[];   // TEMPLATE_HEADERS[name]
  rows: string[][];             // each row has headers.length cells, not yet neutralised
}

/** The six CTE Sheets, in TEMPLATE_SHEET_NAMES order, one row per selectLines line on its CTE's sheet (FXT-R2, FXT-R3, FXT-R4). */
export function buildTemplateSheets(trace: Pick<TraceResult, 'lots'>, ds: Dataset, range?: DateRange): TemplateSheet[];
```

Algorithm:

1. `lines = selectLines(trace, ds, range)`; `lk = lookup(trace, ds)`.
2. Create six empty sheets. For each line in order, append `fill(line)` to `sheets[CTE_SHEET[line.event.cteType]]`. Relative order inside a sheet therefore equals the order of the Sortable Rows (Requirement 2.4).
3. `fill` builds `cells: Partial<Record<ColumnId, string>>` from the per-CTE rules in [Field mapping](#field-mapping-per-cte), adds the extension cells, then returns `headers.map(id => cells[id] ?? '')`. Missing values are `''`, never `N/A` (Requirement 3.11).

For `transform` input rows, the new-TLC column lists the event's `output` lines' TLCs, distinct, in `e.lots` order, joined by `; ` (Requirement 3.8). These are all output TLCs of the event, including ones outside the trace, because the column states what the event produced.

### `packages/export/src/template-xlsx.ts` (new)

```ts
export interface TemplateMeta {
  tlc: string;
  direction: TraceDirection;
  lotCount: number;
  scope: string;
  generatedAt: string; // ISO 8601 with offset
}
export type TemplateError = { code: 'XLSX_WRITE'; message: string };
export const TEMPLATE_WORKBOOK_NOTE: string;

export async function toTemplateXlsx(sheets: TemplateSheet[], meta: TemplateMeta): Promise<Result<Uint8Array<ArrayBuffer>, TemplateError>>;
```

Steps:

1. `wb = new ExcelJS.Workbook()`.
2. `Introduction` sheet first (so it is tab 1), rows of `[label, value]` with both cells neutralised; values in [Introduction Sheet](#introduction-sheet). Row counts come from `sheets[i].rows.length` (Requirement 6.2).
3. For each sheet: `addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })`; header row `headers.map(neutralise)`, bold, `wrapText`; each data row `row.map(neutralise)`; `autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } }`; column width 24.
4. `try { return ok(new Uint8Array(await wb.xlsx.writeBuffer())) } catch (e) { return err({ code: 'XLSX_WRITE', message }) }`.

The sheets must be passed in `TEMPLATE_SHEET_NAMES` order; `toTemplateXlsx` writes them as given, and `buildTemplateSheets` is the only producer.

### `packages/export/src/index.ts` (changed)

Adds: `selectLines`, `type ListedLine`, `buildTemplateSheets`, `type TemplateSheet`, `toTemplateXlsx`, `type TemplateMeta`, `type TemplateError`, `TEMPLATE_WORKBOOK_NOTE`, `TEMPLATE_SHEET_NAMES`, `TEMPLATE_HEADERS`, `EXTENSION_COLUMNS`, `CTE_SHEET`, `DATE_COLUMNS`, `ROW_KEY_COLUMNS`, `EMPTY_COLUMNS`, `toFdaDate`, `parseFdaDate`, `eventDay`. Existing exports unchanged.

### `apps/web/app/api/export/shared.ts` (changed)

```ts
export function fileName(kind: 'fda' | 'fda-template' | 'epcis', tlc: string, at: Date, ext: string): string;
```

### `apps/web/app/api/export/fda/route.ts` (changed)

- `format: z.enum(['csv', 'xlsx', 'fda-template']).default('csv')`; GET error message `format csv|xlsx|fda-template`.
- In `run`, after `trace`:
  - `csv` / `xlsx`: current code, unchanged (Requirement 7.7).
  - `fda-template`: `sheets = buildTemplateSheets(t.value, graph.dataset, range)`; `rowCount = sum(sheets.rows.length)`; `r = await toTemplateXlsx(sheets, { tlc, direction: 'both', lotCount, scope, generatedAt })`; on `!r.ok` return `jsonError(500, 'INTERNAL', r.error.message)`; body `r.value`, type `XLSX`, `fileName('fda-template', p.tlc, at, 'xlsx')`, `X-Row-Count: rowCount`, `X-Generation-Ms` measured from `t0` as now.
- Rate limit, `NOT_FOUND`, `from > to` and session merge are shared code paths, unchanged (Requirements 7.3–7.6).

### `packages/mcp-server/src/index.ts` (changed, two enums)

- `FdaSheetResult.format: z.enum(['csv', 'xlsx', 'fda-template'])`.
- `export_fda_sheet` `inputSchema.format: z.enum(['csv', 'xlsx', 'fda-template'])`; description mentions the FDA template layout.
- Handler branch for `fda-template`: `buildTemplateSheets` + `toTemplateXlsx`; on error `fail(message, { code })`; `rowCount` = sum of sheet rows; `fileName: lotzero_fda-template_<safe TLC>_<stamp>.xlsx`; `preview: buildRows(...).slice(0, 5)`; `url('/api/export/fda', { tlc, format })` gives `…&format=fda-template` (Requirement 8.3). Annotations stay `readOnly` (Requirement 8.4).

### `apps/web/lib/ui/api.ts` (changed)

`ExportKind = 'csv' | 'xlsx' | 'fda-template' | 'epcis'`. `exportFile` already sends `format: kind` for non-EPCIS kinds, so `fda-template` reaches the route unchanged; the fallback file name uses `.xlsx` for `fda-template`. `GhostCrewPanel`'s `FILE_LABEL` only uses existing kinds and needs no change.

### `apps/web/components/seance/ExorcisePanel.tsx` (changed)

- `KINDS` gains `{ kind: 'fda-template', title: 'FDA template · one tab per CTE (XLSX)', unit: 'row' }` after `xlsx`. `Promise.all` over `KINDS` already runs the four requests in parallel (Requirement 9.2); count and size come from `X-Row-Count` and `blob.size` through the existing card markup.
- Download label: `epcis` → `JSON-LD`, `fda-template` → `FDA template XLSX`, others upper-cased; so the two XLSX links have distinct accessible names.
- Busy text: `Generating the CSV, XLSX, FDA template and EPCIS files…`; header comment "three" → "four". `clock.ts` comment "three export files" → "export files".
- Same classes (`rounded-md border border-hairline bg-surface-2 p-3`, `btn btn-secondary`), no colours added (Requirement 9.3). `<Disclaimer>` stays (Requirement 9.4).

### `apps/web/e2e/flow-a.spec.ts` (changed)

`toHaveCount(3)` → `toHaveCount(4)`. The `hasText: 'CSV'` filter still matches only the CSV card (the new card's title and file name contain no `CSV`).

### `docs/FDA_EXPORT_COLUMNS.md` (changed)

Adds a section "FDA Template Workbook (one tab per CTE)": the sheet list, the Extension Columns, `mm/dd/yyyy` dates, the per-CTE fill rules, the data-model gaps (phone, state, ZIP, country, brand, variety, packaging size and style, second reference document pair, aquaculture container, harvester, seed tabs), the file name, and the statement that headings are copied from `docs/reference/fda-sortable-spreadsheet-template.txt`. The status paragraph's "upgrade path" sentence is replaced by a pointer to the new section.

## Data Models

### Introduction Sheet

Two columns, label then value, every value neutralised:

| Label | Value |
|-------|-------|
| Root TLC | `meta.tlc` |
| Trace direction | `meta.direction` |
| Lots in scope | `String(meta.lotCount)` |
| Scope | `meta.scope` (route: `Full back-and-forward trace of <TLC>: <n> lots[, events from … to …]`) |
| Generated at | `meta.generatedAt` |
| Total row count | sum of the six sheets' row counts |
| Rows on Harvesting … Rows on Transformation | one line per CTE Sheet, `String(rows.length)` |
| Template source | `TEMPLATE_WORKBOOK_NOTE` |
| Disclaimer | `DISCLAIMER` (`Demonstration software with synthetic data. Not legal or regulatory advice.`) |

`TEMPLATE_WORKBOOK_NOTE`: "Layout follows FDA's illustrative electronic sortable spreadsheet template for the Food Traceability Rule (fda.gov/media/179617, June 2024). FDA does not require this template. Only the six CTEs LOT ZERO records have tabs. The five columns starting `LOT ZERO` are LOT ZERO additions. Each row is one (event, TLC, Lot Role, Unit of Measure) line, as in the sortable export; on Transformation, input lots are their own rows. Empty cells are data LOT ZERO does not hold."

### Location and product parts

```ts
interface LocationParts { name: string; phone: ''; street: string; city: string; state: ''; zip: ''; country: '' }
```

From a `Location`: `name` = `name`, `street` = `` `${lat}, ${lng}` `` when both are numbers, else `''`; `city` = `city ?? ''`. From an unknown id: `name` = the id, the rest `''` (Requirement 3.3). From no id: all `''`. Product: `productName = lk.product(tlc)`; brand, variety, packaging size and style `''`.

`tlcSource(e)` for TLC Source columns (Assumption 9):
- KDE `tlc_source` present and `lk.source(ref)` resolves → parts of that location; reference = `GLN <gln>` when it has a GLN, else `''`.
- KDE present, unresolved → parts all `''`; reference = the KDE value.
- KDE absent: Initial Packing and Transformation use the event location (Assumption 8) with the same reference rule; Shipping and Receiving leave all TLC Source cells `''`.

### Exact column headings

Headings are copied from the reference text with `\` removed and whitespace collapsed (Assumption 1). Abbreviations below are for this document only; the code holds the full text.

**Prefix ISR** = `Location Description for the Immediate Subsequent Recipient (other than a transporter)`
**Prefix FARM** = `Location Description for the Farm where the Food was Harvested`
**Prefix COOLED** = `Location Description for where the Food was Cooled`
**Prefix PACKED** = `Product Description of the Packed Food`
**Prefix PACKSRC** = `Location Description for where you Initially Packed the Food (i.e., the Traceability Lot Code Source)`
**Prefix PD** = `Product Description`
**Prefix SHIPFROM** = `Location Description for the Location from which you Shipped the Food`
**Prefix TLCSRC** = `Location Description for the Traceability Lot Code Source`
**Prefix IPS** = `Location Description for the Immediate Previous Source (other than a transporter)`
**Prefix RECV** = `Location Description for where the Food was Received`
**Prefix INFTL** = `Product Description for the Incoming FTL Food used in Transformation (if applicable)`
**Prefix XFSRC** = `Location Description for where you Transformed the Food (i.e., the Traceability Lot Code Source)`
**Prefix PRODUCED** = `Product Description for the Food Produced through Transformation`
**TLCSRCREF** = `Traceability Lot Code Source Reference (if applicable) (Shareable reference (e.g., URL, FDA FFRN) to pass along the supply chain, which FDA can use to access the Location Description where the Traceability Lot Code was assigned)`
**TLCSRCREF2** = `Traceability Lot Code Source Reference (may be provided instead of the location description for the TLC Source) (Shareable reference (e.g., URL, FDA FFRN) to pass along the supply chain, which FDA can use to access the Location Description where the Traceability Lot Code was assigned)`
**REF2NUM** = `Reference Document Number2 (Corresponding number of the additional reference document if needed)`

Each heading is `<prefix> <rest>` joined by one space.

#### Harvesting (25 FDA columns)

| # | id | Heading |
|---|----|---------|
| 1 | isr.name | ISR Business Name (Name of the Company Operating the Location Receiving the Food) |
| 2 | isr.phone | ISR Phone Number (Phone Number to Call the Location Receiving the Food) |
| 3 | isr.street | ISR Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location Where the Food is Received) |
| 4 | isr.city | ISR City |
| 5 | isr.state | ISR State or Region |
| 6 | isr.zip | ISR ZIP or Postal Code |
| 7 | isr.country | ISR Country |
| 8 | commodity | Commodity (e.g., Melon, Lettuce, aquaculture Shrimp) |
| 9 | variety | Variety (if applicable) (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp) |
| 10 | qty | Quantity (e.g., 75, 200) |
| 11 | uom | Unit of Measure (e.g., bins, pounds) |
| 12 | farm.name | FARM Business Name (Name of the Company Operating the Farm where the food was harvested) |
| 13 | farm.phone | FARM Phone Number (Phone Number to Call the Farm where the food was harvested) |
| 14 | farm.street | FARM Street Address or Geographic Coordinates (Street Address or Geographic Coordinates for the Farm where the Food was Harvested) |
| 15 | farm.city | FARM City |
| 16 | farm.state | FARM State or Region |
| 17 | farm.zip | FARM ZIP or Postal Code |
| 18 | farm.country | FARM Country |
| 19 | field | For produce, the name of the field or other growing area from which the food was harvested (which must correspond to the name used by the grower) |
| 20 | container | For aquacultured food, the name of the container (e.g., pond, pool, tank, cage) from which the food was harvested (which must correspond to the container name used by the aquaculture farmer) |
| 21 | date | Harvest Date (mm/dd/yyyy) |
| 22 | ref.type | Reference Document Type (e.g., Harvest log, invoice, sales receipt) |
| 23 | ref.number | Reference Document Number (e.g., Entries 395 402, INV 750A, No. 23 10284) |
| 24 | ref2.type | Reference Document Type2 (Additional reference document type related to this food's harvest if needed) |
| 25 | ref2.number | REF2NUM |

#### Cooling (30 FDA columns)

| # | id | Heading |
|---|----|---------|
| 1–7 | isr.* | as Harvesting 1–7 |
| 8 | commodity | Commodity (e.g., Melon, Lettuce, aquaculture Shrimp) |
| 9 | variety | Variety (if applicable) (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp) |
| 10 | qty | Quantity (e.g., 75, 200) |
| 11 | uom | Unit of Measure (e.g., bins, pounds) |
| 12 | cooled.name | COOLED Business Name (Name of the Company Operating the Location that cooled the food) |
| 13 | cooled.phone | COOLED Phone Number (Phone Number to Call the Location that cooled the food) |
| 14 | cooled.street | COOLED Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location where the Food was Cooled) |
| 15 | cooled.city | COOLED City |
| 16 | cooled.state | COOLED State or Region |
| 17 | cooled.zip | COOLED ZIP or Postal Code |
| 18 | cooled.country | COOLED Country |
| 19 | date | Cooling Date (mm/dd/yyyy) |
| 20–26 | farm.* | as Harvesting 12–18 |
| 27 | ref.type | Reference Document Type (e.g., Production log, Work Order) |
| 28 | ref.number | Reference Document Number (e.g., Entries 395 402, WO 719 2043) |
| 29 | ref2.type | Reference Document Type2 (Additional reference document type related to the cooling of this food if needed) |
| 30 | ref2.number | REF2NUM |

#### Initial Packing (47 FDA columns)

| # | id | Heading |
|---|----|---------|
| 1 | in.commodity | Commodity of the food received (e.g., Melon, Lettuce, aquaculture Shrimp) |
| 2 | in.variety | Variety (if applicable) of the food received (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp) |
| 3 | in.date | Receive Date (mm/dd/yyyy) |
| 4 | in.qty | Quantity of the food received (e.g., 75, 200) |
| 5 | in.uom | Unit of Measure of the food received (e.g., bins, pounds) |
| 6–12 | farm.* | as Harvesting 12–18 |
| 13 | field | For Produce, the Name of the Field or Other Growing Area from which the Food was Harvested (which must correspond to the name used by the grower) |
| 14 | container | For Aquacultured food, the Name of the Container (e.g., pond, pool, tank, cage) from which the Food was Harvested (which must correspond to the container name used by the aquaculture farmer) |
| 15 | harvester.name | Harvester Business Name |
| 16 | harvester.phone | Harvester Phone Number |
| 17 | harvest.date | Harvesting Date (mm/dd/yyyy) |
| 18 | cooled.name | Location Description for where the Food was Cooled (if applicable) Business Name (Name of the Company Operating the Location that cooled the food) |
| 19 | cooled.phone | Location Description for where the Food was Cooled (if applicable) Phone Number (Phone Number to Call the Location that cooled the food) |
| 20 | cooled.street | Location Description for where the Food was Cooled (if applicable) Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location where the Food was Cooled) |
| 21 | cooled.city | Location Description for where the Food was Cooled (if applicable) City |
| 22 | cooled.state | Location Description for where the Food was Cooled (if applicable) State or Region |
| 23 | cooled.zip | Location Description for where the Food was Cooled (if applicable) ZIP or Postal Code |
| 24 | cooled.country | Location Description for where the Food was Cooled (if applicable) Country |
| 25 | cooling.date | Cooling Date (if applicable) (mm/dd/yyyy) |
| 26 | tlc | Traceability Lot Code (The Traceability Lot Code you assigned to this packed food) |
| 27 | out.name | PACKED Product Name |
| 28 | out.brand | PACKED Brand Name (if applicable) (Marketed Brand of this food product) |
| 29 | out.commodity | PACKED Commodity (if applicable) (e.g., Melon, Lettuce, aquaculture Shrimp) |
| 30 | out.variety | PACKED Variety (if applicable) (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp) |
| 31 | out.size | PACKED Packaging Size (Packaging Configuration OR Count OR Weight + Unit of Measure) |
| 32 | out.style | PACKED Packaging Style (e.g., Cartons, Trays, Cases, Clamshell, etc.) |
| 33 | out.qty | Quantity of Packed Food (e.g., 6, 25, 100, 200) |
| 34 | out.uom | Unit of Measure of Packed Food (e.g., cases, reusable plastic containers, tanks, pounds) |
| 35 | src.name | PACKSRC Business Name (Name of the Company Operating the Location where you Initially Packed the Food) |
| 36 | src.phone | PACKSRC Phone Number (Phone Number to Call the Location where you Initially Packed the Food) |
| 37 | src.street | PACKSRC Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location where you Initially Packed the Food) |
| 38 | src.city | PACKSRC City |
| 39 | src.state | PACKSRC State or Region |
| 40 | src.zip | PACKSRC ZIP or Postal Code |
| 41 | src.country | PACKSRC Country |
| 42 | src.ref | TLCSRCREF |
| 43 | date | Initial Packing Date (mm/dd/yyyy) |
| 44 | ref.type | Reference Document Type (e.g., Production log, Work Order) |
| 45 | ref.number | Reference Document Number (e.g., Production Log 123, WO 719 2043) |
| 46 | ref2.type | Reference Document Type2 (Additional reference document type related to the initial packing of this food if needed) |
| 47 | ref2.number | REF2NUM |

#### Shipping (36 FDA columns)

| # | id | Heading |
|---|----|---------|
| 1 | tlc | Traceability Lot Code (The Traceability Lot Code assigned to the food by the Initial Packer / First Land Based Receiver / person who Transformed the Food) |
| 2 | qty | Quantity (e.g., 6, 25, 100, 200) |
| 3 | uom | Unit of Measure (e.g., cases, reusable plastic containers, tanks, pounds) |
| 4 | pd.name | PD Product Name |
| 5 | pd.brand | PD Brand Name (if applicable) (Marketed Brand of this food product) |
| 6 | pd.commodity | PD Commodity (if applicable) (e.g., Melon, Lettuce, Tuna, Soft Cheese) |
| 7 | pd.variety | PD Variety (if applicable) (e.g., Small White Honeydew, Romaine, Albacore, Queso Fresco) |
| 8 | pd.size | PD Packaging Size (Packaging Configuration OR Count OR Weight + Unit of Measure) |
| 9 | pd.style | PD Packaging Style (e.g., Cartons, Trays, Cases, Clamshell, etc.) |
| 10 | isr.name | ISR Business Name (Name of the Company Operating the Location Receiving the Food) |
| 11 | isr.phone | ISR Phone Number (Phone Number to Call the Location Receiving the Food) |
| 12 | isr.street | ISR Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location Where the Food is to be Received) |
| 13 | isr.city | ISR City |
| 14 | isr.state | ISR State or Region |
| 15 | isr.zip | ISR ZIP or Postal Code |
| 16 | isr.country | ISR Country |
| 17 | from.name | SHIPFROM Business Name (Name of the Company Operating the Location the Food Shipped from) |
| 18 | from.phone | SHIPFROM Phone Number (Phone Number to Call the Location the Food Shipped from) |
| 19 | from.street | SHIPFROM Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location from which the food was sent) |
| 20 | from.city | SHIPFROM City |
| 21 | from.state | SHIPFROM State or Region |
| 22 | from.zip | SHIPFROM ZIP or Postal Code |
| 23 | from.country | SHIPFROM Country |
| 24 | date | Shipping Date (mm/dd/yyyy) |
| 25 | src.name | TLCSRC Business Name (Business Name of the Traceability Lot Code Source) |
| 26 | src.phone | TLCSRC Phone Number (Phone Number to Call the Traceability Lot Code Source) |
| 27 | src.street | TLCSRC Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Traceability Lot Code Source) |
| 28 | src.city | TLCSRC City |
| 29 | src.state | TLCSRC State/Region |
| 30 | src.zip | TLCSRC ZIP/Postal Code |
| 31 | src.country | TLCSRC Country |
| 32 | src.ref | TLCSRCREF2 |
| 33 | ref.type | Reference Document Type (e.g., Advance Shipping Notice, Bill of Lading (BOL), Invoice) |
| 34 | ref.number | Reference Document Number (e.g., ASN 10212025, BOL 042520 XYZ, Invoice 750A) |
| 35 | ref2.type | Reference Document Type2 (Additional reference document type related to the shipping of this food if needed) |
| 36 | ref2.number | REF2NUM |

#### Receiving (36 FDA columns)

| # | id | Heading |
|---|----|---------|
| 1–9 | tlc, qty, uom, pd.* | as Shipping 1–9 |
| 10 | ips.name | IPS Business Name (Name of the Company Operating the Location that the Food Arrived from) |
| 11 | ips.phone | IPS Phone Number (Phone Number to Call the Location that the Food Arrived from) |
| 12 | ips.street | IPS Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location from which the food was sent) |
| 13 | ips.city | IPS City |
| 14 | ips.state | IPS State or Region |
| 15 | ips.zip | IPS ZIP or Postal Code |
| 16 | ips.country | IPS Country |
| 17 | recv.name | RECV Business Name (Name of the Company Operating the Location that Received the Food) |
| 18 | recv.phone | RECV Phone Number (Phone Number to Call the Location that Received the Food) |
| 19 | recv.street | RECV Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location Where the Food was Received) |
| 20 | recv.city | RECV City |
| 21 | recv.state | RECV State or Region |
| 22 | recv.zip | RECV ZIP or Postal Code |
| 23 | recv.country | RECV Country |
| 24 | date | Date you Received the Food (mm/dd/yyyy) |
| 25–32 | src.* | as Shipping 25–32 |
| 33 | ref.type | Reference Document Type (e.g., Receipt of Goods, Advance Shipping Notice, Bill of Lading (BOL)) |
| 34 | ref.number | Reference Document Number (e.g., 24 1103 48, ASN 10212025, BOL 042520 XYZ) |
| 35 | ref2.type | Reference Document Type2 (Additional reference document type related to the receiving of this food if needed) |
| 36 | ref2.number | REF2NUM |

#### Transformation (31 FDA columns)

| # | id | Heading |
|---|----|---------|
| 1 | in.tlc | Traceability Lot Code for the FTL Food used in Transformation (if applicable) (The Traceability Lot Code of the incoming food used in this transformation) |
| 2 | in.name | INFTL Product Name |
| 3 | in.brand | INFTL Brand Name (if applicable) (Marketed Brand for the incoming food used in transformation) |
| 4 | in.commodity | INFTL Commodity (if applicable) (e.g., Lettuce, Tuna) |
| 5 | in.variety | INFTL Variety (if applicable) (e.g., Romaine, Albacore) |
| 6 | in.size | INFTL Packaging Size (Packaging Configuration OR Count OR Weight + Unit of Measure) |
| 7 | in.style | INFTL Packaging Style (e.g., Cartons, Trays, Cases, Clamshell, etc.) |
| 8 | in.qty | Quantity of the food from this traceability lot that was used in the transformation (if applicable) (e.g., 6, 25, 100, 200) |
| 9 | in.uom | Unit of measure for the food from this traceability lot that was used in the transformation (if applicable) (e.g., cases, reusable plastic containers, tanks, pounds) |
| 10 | out.tlc | New Traceability Lot Code you assigned to the Food Produced Through Transformation |
| 11 | src.name | XFSRC Business Name (Name of the Company Operating the Location where the Traceability Lot Code was assigned) |
| 12 | src.phone | XFSRC Phone Number (Phone Number to Call the Location where the Traceability Lot Code was assigned) |
| 13 | src.street | XFSRC Street Address or Geographic Coordinates (Street Address or Geographic Coordinates of the Actual Location where the Food was Transformed) |
| 14 | src.city | XFSRC City |
| 15 | src.state | XFSRC State/Region |
| 16 | src.zip | XFSRC ZIP/Postal Code |
| 17 | src.country | XFSRC Country |
| 18 | src.ref | TLCSRCREF |
| 19 | date | Transformation Completion Date (mm/dd/yyyy) |
| 20 | out.name | PRODUCED Product Name |
| 21 | out.brand | PRODUCED Brand Name (if applicable) (Marketed Brand of a food produced through this transformation) |
| 22 | out.commodity | PRODUCED Commodity (if applicable) (e.g., Sliced Apples, Bagged Salad, Tuna Salad, Soft Cheese) |
| 23 | out.variety | PRODUCED Variety (if applicable) (e.g., Red Delicious, Queso Fresco) |
| 24 | out.size | PRODUCED Packaging Size (Packaging Configuration OR Count OR Weight + Unit of Measure) |
| 25 | out.style | PRODUCED Packaging Style (e.g., Cartons, Trays, Cases, Clamshell, etc.) |
| 26 | out.qty | Quantity of the Food Produced through Transformation (e.g., 6, 25, 100, 200) |
| 27 | out.uom | Unit of Measure for the Food Produced through Transformation (e.g., cases, reusable plastic containers, tanks, pounds) |
| 28 | ref.type | Reference Document Type (e.g., Work Order, Batch Log, Production Log) |
| 29 | ref.number | Reference Document Number (e.g., WO 719 2043, Batch Log 01202021, Production Log 123) |
| 30 | ref2.type | Reference Document Type2 (Additional reference document type related to the transformation of this food if needed) |
| 31 | ref2.number | REF2NUM |

#### Extension Columns (every CTE Sheet, after the FDA columns)

| id | Heading | Value |
|----|---------|-------|
| x.tlc | LOT ZERO Traceability Lot Code | `line.tlc` |
| x.role | LOT ZERO Lot Role | `line.role` |
| x.time | LOT ZERO Event Date/Time | `event.eventTime`, unchanged (Requirement 4.4) |
| x.format | LOT ZERO Record Source Format | `event.sourceFormat` |
| x.confidence | LOT ZERO Extraction Confidence | `String(event.confidence)` |

The extraction dropped hyphens (`First Land Based`, `Entries 395 402`); the headings keep the extracted wording (Assumption 1).

### Field mapping per CTE

`e` is `line.event`; `P(x)` is `LocationParts` of a location id or reference; `day` is `eventDay(e.eventTime)`; `Q = String(line.quantity)`; `prod = lk.product(line.tlc)`. Every column not listed is `''`. Every date cell goes through `toFdaDate`.

| Sheet | Columns filled |
|-------|----------------|
| Harvesting | `isr.*` ← P(`e.toLocationId`); `commodity` ← prod; `qty` ← Q; `uom` ← `line.uom`; `farm.*` ← P(`e.locationId`); `field` ← `kdes.field_name`; `date` ← `kdes.harvest_date` ?? day; `ref.type`, `ref.number` ← `kdes.ref_doc_type`, `kdes.ref_doc_number` |
| Cooling | `isr.*` ← P(`e.toLocationId`); `commodity` ← prod; `qty`, `uom`; `cooled.*` ← P(`e.locationId`); `date` ← `kdes.cooling_date` ?? day; `farm.*` ← P via `lk.source(kdes.harvest_location)` (unresolved value → `name`); `ref.*` |
| Initial Packing, `input` row | `in.commodity` ← prod; `in.qty` ← Q; `in.uom` ← `line.uom`; `field` ← `kdes.field_name`; `src.*`, `src.ref` ← tlcSource(e); `date` ← `kdes.pack_date` ?? day; `ref.*` |
| Initial Packing, `output` / `subject` row | `tlc` ← `line.tlc`; `out.name` ← prod; `out.qty` ← Q; `out.uom` ← `line.uom`; `field`, `src.*`, `src.ref`, `date`, `ref.*` as for input |
| Shipping | `tlc`, `qty`, `uom`, `pd.name` ← prod; `isr.*` ← P(`e.toLocationId`); `from.*` ← P(`e.fromLocationId ?? e.locationId`); `date` ← day; `src.*`, `src.ref` ← tlcSource(e); `ref.*` |
| Receiving | `tlc`, `qty`, `uom`, `pd.name` ← prod; `ips.*` ← P(`e.fromLocationId`); `recv.*` ← P(`e.locationId`); `date` ← day; `src.*`, `src.ref` ← tlcSource(e); `ref.*` |
| Transformation, `input` row | `in.tlc` ← `line.tlc`; `in.name` ← prod; `in.qty` ← Q; `in.uom` ← `line.uom`; `out.tlc` ← output TLCs of `e` joined `; `; `src.*`, `src.ref` ← tlcSource(e); `date` ← day; `ref.*` |
| Transformation, `output` / `subject` row | `out.tlc` ← `line.tlc`; `out.name` ← prod; `out.qty` ← Q; `out.uom` ← `line.uom`; `src.*`, `src.ref`, `date`, `ref.*` as for input |

Initial Packing column 1 (`Commodity of the food received`) is FDA's only name for the received food, so it takes the product name, like Commodity on Harvesting and Cooling. It is not one of the split Product Description columns that Requirement 3.2 leaves empty. Receive Date, harvester and cooling columns of Initial Packing stay empty: LOT ZERO stores no such KDEs on `initial_pack`.

#### Quantity, unit and reference columns per sheet (for the Row Key)

| Sheet | role | qty id | uom id | ref number id |
|-------|------|--------|--------|---------------|
| Harvesting, Cooling, Shipping, Receiving | any | `qty` | `uom` | `ref.number` |
| Initial Packing | input | `in.qty` | `in.uom` | `ref.number` |
| Initial Packing | output, subject | `out.qty` | `out.uom` | `ref.number` |
| Transformation | input | `in.qty` | `in.uom` | `ref.number` |
| Transformation | output, subject | `out.qty` | `out.uom` | `ref.number` |

`template-headers.ts` exports this as `ROW_KEY_COLUMNS` so tests read the Row Key without repeating the table.

#### FDA date columns per sheet (`DATE_COLUMNS`)

Harvesting `date`; Cooling `date`; Initial Packing `in.date`, `harvest.date`, `cooling.date`, `date`; Shipping `date`; Receiving `date`; Transformation `date`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on redundancy: Requirements 2.1–2.5, 3.6 (first pair), 3.10 and 4.4 all compare a Template Row with its Sortable Row, so they merge into Property 1 (sequence equality per sheet implies the multiset, the total and the order). Requirements 1.1–1.3 merge into Property 2. Requirements 3.2, 3.6 (second pair) and 3.11 are all "LOT ZERO writes nothing it does not hold" and merge into Property 3. Requirements 4.2, 4.3 and 4.5 are one round-trip-or-passthrough property (Property 6). Requirements 5.1 and 5.2 merge into Property 7. Location, TLC Source and Initial Packing role rules (3.1, 3.3–3.5, 3.7, 3.9) depend on CTEs or data shapes `arbSupplyDag` does not generate, so they are example tests.

Unless stated, "generated case" means: a dataset from `fc.oneof(arbSupplyDag, arbSupplyGraphWithRework)`, a root TLC picked from its graph, the trace `trace(g, root, 'both')`, and an optional `from` / `to` range, as `runCase` in `rows.pbt.test.ts` builds it.

### Property 1: Row conservation and order

*For any* generated case, let `R = buildRows(trace, ds, range)` and `S = buildTemplateSheets(trace, ds, range)`. For each CTE `c`, the sequence of Row Keys read from sheet `CTE_SHEET[c]` (TLC, role and time from the Extension Columns, quantity, unit and reference number from `ROW_KEY_COLUMNS`) equals the sequence of `(TLC, Lot Role, Quantity, Unit of Measure, Event Date/Time, Reference Document Number)` of the rows of `R` with `CTE = c`, in the same order, and each Template Row's `LOT ZERO Record Source Format` and `LOT ZERO Extraction Confidence` equal the Sortable Row's. Consequently `Σ sheet.rows.length = R.length`. Positive control: at least one case has `R.length > 0` and at least one has a Transformation row.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 3.6, 3.10, 4.4**

### Property 2: Sheet list and header rows

*For any* generated case, `buildTemplateSheets` returns six sheets whose names are `TEMPLATE_SHEET_NAMES` without `Introduction`, in order, each with `headers` equal to `[...FDA headings of that sheet, ...EXTENSION_COLUMNS]` and every row of length `headers.length`; and the workbook read back from `toTemplateXlsx` has sheet names equal to `TEMPLATE_SHEET_NAMES` and row 1 of each CTE Sheet equal to `headers.map(neutralise)`, including sheets with no data rows.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 3: No made-up values

*For any* generated case and every Template Row, no cell equals or contains `N/A`; the cells of every column LOT ZERO holds no data for are empty: on every sheet the ids ending `.phone`, `.state`, `.zip`, `.country`, `.brand`, `.variety`, `.size`, `.style`, plus `variety`, `container`, `harvester.name`, `harvester.phone`, `ref2.type`, `ref2.number`; and on the Initial Packing Sheet also `in.variety`, `in.date`, `harvest.date`, `cooling.date`, `cooled.*` and `farm.*` (`template-headers.ts` exports this set as `EMPTY_COLUMNS`); and every non-empty product-name cell (`pd.name`, `in.name`, `out.name`, `commodity`, `in.commodity`) equals `lk.product(TLC of the row)`.

**Validates: Requirements 3.2, 3.6, 3.11**

### Property 4: Transformation rows split by role

*For any* generated case and every Transformation Sheet row: if its Lot Role is `input`, then `in.tlc` equals the row's TLC, `in.qty` / `in.uom` are filled, `out.tlc` equals the distinct `output` TLCs of the row's event in `e.lots` order joined by `; `, and `out.name`, `out.qty`, `out.uom` are empty; otherwise `out.tlc` equals the row's TLC, `out.qty` / `out.uom` are filled, and every `in.*` cell is empty.

**Validates: Requirements 3.8**

### Property 5: Date columns are FDA Dates from the right source

*For any* generated case and every Template Row, every non-empty cell in `DATE_COLUMNS` of its sheet matches `^\d{2}/\d{2}/\d{4}$`, and `parseFdaDate` of that cell returns the source of Assumption 7: the CTE's date KDE when present (`harvest_date`, `cooling_date`, `pack_date`), otherwise `eventDay(LOT ZERO Event Date/Time)`.

**Validates: Requirements 4.1**

### Property 6: FDA Date round trip and passthrough

*For any* valid calendar date `d` written `YYYY-MM-DD` (years 0001–9999), `parseFdaDate(toFdaDate(d))` is `ok(d)` and `toFdaDate(d)` names the same year, month and day; and *for any* string `s` that is not a valid `YYYY-MM-DD` calendar date (arbitrary strings, plus near misses such as `2026-02-30`, `2026-13-01`, `2026-1-01`, `2026-01-01T00:00Z`), `toFdaDate(s) === s`.

**Validates: Requirements 4.2, 4.3, 4.5**

### Property 7: Every written cell is neutralised

*For any* generated case whose location names, `field_name`, `ref_doc_type` and `ref_doc_number` values are prefixed with one of `=`, `+`, `-`, `@`, tab, carriage return or nothing (the `ref_doc_number` prefix keeps the generator's numbers unique), every cell of every sheet of the workbook read back from `toTemplateXlsx` (header rows, data rows and the Introduction Sheet) equals `neutralise` of the value `buildTemplateSheets` or the Introduction builder produced, and no cell starts with `=`, `+`, `-`, `@`, tab or carriage return. Positive control: at least one case wrote a cell that needed a quote.

**Validates: Requirements 5.1, 5.2**

## Error Handling

| Situation | Where | Behaviour |
|-----------|-------|-----------|
| TLC not in dataset | route, MCP | `trace` returns `NOT_FOUND`; route 404 `NOT_FOUND`; MCP `fail(message, { code })`. Unchanged code path. |
| `format` not `csv`/`xlsx`/`fda-template`, bad date, `from > to` | route | 400 `BAD_REQUEST` from the Zod schema or the existing check. |
| `writeBuffer` rejects | `toTemplateXlsx` | `err({ code: 'XLSX_WRITE', message })`; route 500 `INTERNAL` with that message; MCP `fail(message, { code: 'XLSX_WRITE' })`. No partial file is sent. |
| Location id not in dataset | `buildTemplateSheets` | id as Business Name, other parts empty (Requirement 3.3). |
| `tlc_source` / `harvest_location` unresolved | `buildTemplateSheets` | TLC Source: description empty, reference holds the value. Cooling farm: value as Business Name. |
| Date KDE not `YYYY-MM-DD` | `toFdaDate` | written as recorded, then neutralised (Requirement 4.3). |
| Hostile text in any field (formula prefix) | `toTemplateXlsx` | `neutralise` on every cell. Text is never evaluated or interpreted. |
| Over-limit traffic | route | existing `rateLimit(req, 'export', 30)` before parsing. |
| One of the four UI requests fails | `ExorcisePanel` | existing error list names the failing card's title; "Try the export again" reruns all four. Plain copy, no themed text. |

`buildTemplateSheets` and `toFdaDate` never throw on valid `Dataset` input; `parseFdaDate` returns `Result`.

## Testing Strategy

Tests sit beside the code (`*.test.ts`, `*.pbt.test.ts`), use Vitest and fast-check 4.11.0, and cite requirement IDs in test names (`FXT-R2.2: …`). Property tests run at least 100 iterations (fast-check's default `numRuns: 100`; set explicitly) and carry a tag comment `// Feature: fda-template-export, Property <n>: <title>`. Each property is one `it` with one `fc.assert`.

### Property tests

- `packages/export/src/template.pbt.test.ts`: Properties 1–5 on `buildTemplateSheets`, reusing the `runCase` pattern of `rows.pbt.test.ts` (unique `ref_doc_number` per event), with positive controls (`rows > 0`; at least one Transformation input row).
- `packages/export/src/fda-date.pbt.test.ts`: Property 6. Generator: `fc.date({ min: new Date('0001-01-01T00:00:00Z'), max: new Date('9999-12-31T00:00:00Z'), noInvalidDate: true })` formatted as UTC `YYYY-MM-DD`; `fc.string()` filtered to non-dates plus `fc.constantFrom` near misses.
- `packages/export/src/template-xlsx.pbt.test.ts`: Properties 2 (workbook half) and 7, reading bytes back with `new ExcelJS.Workbook().xlsx.load(bytes)`. `numRuns: 100` on the small generated datasets.

### Example and unit tests

- `template-headers.test.ts` (FXT-R10.2): for each CTE Sheet, reads `docs/reference/fda-sortable-spreadsheet-template.txt`, takes the text before the reversed duplicate (`50 of 50`), splits on `[k of 50]`, keeps the pages whose text starts with the tab name (excluding `Initial Packing Sprouts`, `Initial Packing from Exempt`, `Receiving From Exempt`), removes the tab name, backslashes and every `Enter your KDEs Here` / `Enter your KDES Here`, and collapses whitespace. It asserts (a) the joined page text equals the sheet's FDA headings joined by one space, (b) the number of `Enter your KDE` markers equals the number of FDA headings, (c) `TEMPLATE_HEADERS[sheet]` equals FDA headings then `EXTENSION_COLUMNS`. This pins every heading's wording and order to the reference file without restating the list in the test.
- `template.test.ts` on `sixCteDataset()` / `sixCteTrace`, with a lat/lng and city added to one location and one unknown location id: one row per CTE sheet with hand-written expected cells for location parts, the three TLC Source branches, field name, Initial Packing input and output rows (FXT-R3.1, 3.3–3.5, 3.7, 3.9), Cooling farm from `harvest_location` GLN.
- `template-xlsx.test.ts`: sheet order; `views[0]` frozen at `ySplit: 1`; autofilter ref `A1:<last col><n+1>` on a sheet with rows and on an empty sheet (FXT-R1.4, 1.5); every cell `type === ValueType.String` (FXT-R3.12); a cell `=1+1` written as `'=1+1` (FXT-R10.4); no `N/A` and FDA dates in date columns on the seed scenario 0412 (FXT-R10.3); Introduction rows, counts equal to sheet rows, the 179617 note and the Disclaimer (FXT-R6); an `XLSX_WRITE` error when `writeBuffer` is stubbed to reject.
- `fda-date.test.ts`: `2026-11-20` → `11/20/2026`, `2026-02-29` passthrough, `parseFdaDate('02/30/2026')` is `err`.
- `rows.test.ts`: `selectLines` on `sixCteDataset` returns the lines `buildRows` lists, in its order. `golden.test.ts`, existing `rows.*` tests unchanged and must pass (FXT-R10.6: `fixtures/golden/` untouched).
- `apps/web/app/api/export/fda/route.test.ts` (FXT-R7): `format=fda-template` on GET returns 200, XLSX content type, `lotzero_fda-template_<TLC>_<stamp>.xlsx`, `X-Row-Count` equal to the CSV's and to the data rows read back, `X-Generation-Ms` present; POST with a session receipt adds one row; `from`/`to` restrict rows; `format=pdf` 400; unknown TLC 404; CSV and XLSX tests unchanged.
- `packages/mcp-server/src/export-tools.test.ts` (FXT-R8): `format: 'fda-template'` parses with `FdaSheetResult`, `rowCount` equals the CSV call's, file name pattern, URL with `format=fda-template`, read-only annotations; an invalid format is rejected by the input schema.
- `apps/web/e2e/flow-a.spec.ts` (FXT-R9.5): four `Export files` items; the existing CSV checks unchanged. The new card's title text is asserted present.

### Why some criteria have no property

FXT-R1.6 (dependencies), FXT-R9.3 (tokens) and FXT-R11 (docs) are review items: `packages/export/package.json` must show no added dependency, the component diff must add no colour literal, and the docs change is read in review. FXT-R7 and FXT-R8 are adapter wiring with fixed behaviour per input class, so example tests cover them.
