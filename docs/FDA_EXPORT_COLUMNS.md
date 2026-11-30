# FDA sortable-spreadsheet exports — column sets

LOT ZERO writes two FDA spreadsheet layouts from the same engine trace and the same line selection (`selectLines` in `packages/export/src/rows.ts`), so both list exactly the same records:

1. **Sortable spreadsheet** (CSV and XLSX): one sheet with a CTE column, described first below.
2. **FDA Template Workbook** (XLSX): FDA's illustrative layout, one tab per CTE with FDA's column names. See [FDA Template Workbook](#fda-template-workbook-one-tab-per-cte).

## Sortable spreadsheet (one sheet)

**Status: reconciled with FDA's template on 2026-11-30 (FX-11).** FDA publishes an *illustrative* "electronic sortable spreadsheet" template for the Food Traceability Rule ([Excel](https://www.fda.gov/media/179617/download), [PDF](https://www.fda.gov/media/179616/download), PDF created 2024-06-26, no version number; [rule page](https://www.fda.gov/food/food-safety-modernization-act-fsma/fsma-final-rule-requirements-additional-traceability-records-certain-foods), content current as of 2026-11-04). FDA states the template is not required. LOT ZERO deliberately uses **one sheet with a CTE column** instead of FDA's one tab per CTE, so a whole trace sorts and filters in one place.

Differences from FDA's template (gaps in our data model are marked ✗):
- FDA splits each location description into business name, phone ✗, street address or coordinates ✗, city, state/region ✗, postal code ✗, country ✗; we give one "name (GLN)" cell.
- FDA splits product description into product name, brand ✗, commodity, variety ✗, packaging size, packaging style ✗; we give one cell.
- FDA uses a date column per CTE in mm/dd/yyyy; we give one ISO 8601 date-time with offset (column 7) plus column 14.
- FDA has a second reference document type/number pair; we have one.
- FDA's Transformation tab lists input lots as columns; we list them as rows with Lot Role = input.
- Our column 11 merges FDA's "Location Description for the Traceability Lot Code Source" and "Traceability Lot Code Source Reference". "Ship-From" / "Ship-To" correspond to FDA's "Location Description for the Location from which you Shipped the Food" / "…for the Immediate Subsequent Recipient (other than a transporter)".
- Columns 3, 16, 17 have no FDA equivalent.

For FDA's own layout, use the [FDA Template Workbook](#fda-template-workbook-one-tab-per-cte) (`format=fda-template`).

Each event in scope gives one row per (event, TLC, Lot Role, Unit of Measure) for the lots in the trace. Lines that share all four are merged into one row, with their quantities added. A transformation in scope also lists its input lots that are outside the trace, as rows with Lot Role = input; their Product Description comes from the dataset's lot record and is empty when there is none. Out-of-trace output lots are not listed. Sorted by `Event Date/Time`, then `CTE`, then `Traceability Lot Code`, then event id, then `Lot Role`, then `Unit of Measure`.

| # | Column | Source | Applies to |
|---|--------|--------|-----------|
| 1 | CTE | `events.cte_type` | all |
| 2 | Traceability Lot Code | `event_lots.tlc` | all |
| 3 | Lot Role | `event_lots.role` (input / output / subject) | all (extension) |
| 4 | Product Description | `lots.product_name` | all |
| 5 | Quantity | `event_lots.quantity` | all |
| 6 | Unit of Measure | `event_lots.uom` | all |
| 7 | Event Date/Time | `events.event_time` | all |
| 8 | Event Location Description | location name, address, GLN | all |
| 9 | Ship-From Location Description | `from_location` | ship, receive |
| 10 | Ship-To Location Description | `to_location` | ship, receive |
| 11 | TLC Source Location Description / Reference | `kdes.tlc_source` | ship, receive, transform (output rows), initial_pack |
| 12 | Reference Document Type | `kdes.ref_doc_type` (ASN, BOL, PO, COA…) | all |
| 13 | Reference Document Number | `kdes.ref_doc_number` | all |
| 14 | Harvest / Cooling / Packing Date | `kdes.*_date` | harvest, cool, initial_pack |
| 15 | Farm / Field Name | `kdes.field_name` (harvest); `kdes.harvest_location` (cool), as "name (GLN …)" when it matches a known location, otherwise as given | harvest, cool |
| 16 | Record Source Format | `events.source_format` | all (extension) |
| 17 | Extraction Confidence | `events.confidence` | all (extension) |

Columns 3, 16 and 17 are LOT ZERO extensions, placed so they can be dropped without affecting the rest.

### Files

- `lotzero_fda_<TLC>_<yyyymmddThhmmssZ>.csv` — UTF-8, RFC 4180 quoting.
- `.xlsx` — same data, header frozen, autofilter on, a second sheet `README` with scope, generation time, row count and the disclaimer.

### Rules

- Formula-injection safe: prefix cells beginning with `=`, `+`, `-`, `@` with a single quote.
- Dates in ISO 8601 with offset.
- Empty where a KDE does not apply; never the string "N/A".

## FDA Template Workbook (one tab per CTE)

`GET /api/export/fda?tlc=…&format=fda-template` (or `POST` with a session), the MCP tool `export_fda_sheet` with `format: 'fda-template'`, and the fourth card "FDA template · one tab per CTE (XLSX)" in the Exorcise panel. Code: `buildTemplateSheets` (`packages/export/src/template.ts`) and `toTemplateXlsx` (`packages/export/src/template-xlsx.ts`).

File: `lotzero_fda-template_<TLC>_<yyyymmddThhmmssZ>.xlsx`. `X-Row-Count` is the total of the CTE tabs' rows and equals the sortable spreadsheet's row count for the same request.

### Sheets

1. `Introduction`: root TLC, trace direction, lots in scope, scope in words, generation time, total row count, the row count of each tab (counted from the rows written), a note on the template source, and the disclaimer "Demonstration software with synthetic data. Not legal or regulatory advice."
2. `Harvesting` (25 FDA columns), `Cooling` (30), `Initial Packing` (47), `Shipping` (36), `Receiving` (36), `Transformation` (31). Every tab is present, with its header, even when it has no rows.

FDA tabs for CTEs LOT ZERO does not record (Initial Packing Sprouts, Initial Packing from Exempt, First Land Based Receiving, Receiving From Exempt, and the RFE/restaurant/school tabs) are left out.

Column headings are copied from FDA's template text in [`docs/reference/fda-sortable-spreadsheet-template.txt`](reference/fda-sortable-spreadsheet-template.txt), in FDA's order, with backslashes removed and whitespace collapsed. `packages/export/src/template-headers.test.ts` checks every heading against that file. FDA's own spelling differences (`State or Region` / `State/Region`) are kept.

Every tab ends with five LOT ZERO columns: `LOT ZERO Traceability Lot Code`, `LOT ZERO Lot Role`, `LOT ZERO Event Date/Time` (ISO 8601 with offset, as recorded), `LOT ZERO Record Source Format`, `LOT ZERO Extraction Confidence`. FDA's Harvesting and Cooling tabs have no lot code column, so these columns keep every row traceable to its lot.

### Rows

One row per (event, TLC, Lot Role, Unit of Measure) line, the same lines as the sortable spreadsheet, on the tab of the event's CTE, in the same order. On Transformation and Initial Packing, input lots are their own rows (Lot Role = input) rather than FDA's paired layout.

### What fills each tab

Location descriptions are split. LOT ZERO holds a business name, coordinates and a city: Business Name ← location name; Street Address or Geographic Coordinates ← `lat, lng` when both are recorded; City ← city. A location id the dataset does not hold is written as the Business Name. Product Name (and Commodity on Harvesting, Cooling and the received food of Initial Packing) ← the lot's product name.

| Tab | Filled from LOT ZERO |
|-----|----------------------|
| Harvesting | recipient ← ship-to location; farm ← event location; field ← `field_name`; Harvest Date ← `harvest_date`, else the event day |
| Cooling | recipient ← ship-to location; cooled at ← event location; farm ← `harvest_location` (GLN or id); Cooling Date ← `cooling_date`, else the event day |
| Initial Packing | input rows fill the "food received" columns; output rows fill the TLC and packed-food columns; TLC Source ← `tlc_source`, else the event location; Initial Packing Date ← `pack_date`, else the event day |
| Shipping | recipient ← ship-to; ship-from ← ship-from, else the event location; TLC Source ← `tlc_source`; Shipping Date ← event day |
| Receiving | previous source ← ship-from; received at ← event location; TLC Source ← `tlc_source`; Date you Received the Food ← event day |
| Transformation | input rows fill the incoming-food columns and list the event's new TLCs joined by `; `; output rows fill the new TLC and produced-food columns; TLC Source ← `tlc_source`, else the event location; Transformation Completion Date ← event day |

TLC Source: a `tlc_source` that resolves to a location (by GLN, then id) fills the location columns, and the reference column holds `GLN <gln>` when the location has one. A value that does not resolve goes in the reference column as recorded. Reference Document Type and Number ← `ref_doc_type`, `ref_doc_number`.

Dates are written `mm/dd/yyyy`, as FDA's headings ask. The event day is the date written in the event time, without time-zone conversion. A date KDE that is not a valid `YYYY-MM-DD` is written as recorded.

### Always empty (data LOT ZERO does not hold)

Phone, state/region, ZIP/postal code and country of every location; brand, variety, packaging size and style; the aquaculture container; the second reference document pair; and on Initial Packing the receive date, harvester, harvesting date, cooling location and cooling date, and farm. Empty cells are empty strings, never "N/A".

### Rules

- Every cell is text, passed through the same formula-injection guard as the other exports (`neutralise` in `packages/export/src/sanitize.ts`).
- Row 1 of each CTE tab is frozen and has an autofilter over the header and rows.
- Scope comes only from the trace engine: the workbook lists the same lines as the sortable spreadsheet (`packages/export/src/template.pbt.test.ts` checks this on generated supply chains).
