# FDA sortable-spreadsheet export — column set

**Status: reconciled with FDA's template on 2026-11-30 (FX-11).** FDA publishes an *illustrative* "electronic sortable spreadsheet" template for the Food Traceability Rule ([Excel](https://www.fda.gov/media/179617/download), [PDF](https://www.fda.gov/media/179616/download), PDF created 2024-06-26, no version number; [rule page](https://www.fda.gov/food/food-safety-modernization-act-fsma/fsma-final-rule-requirements-additional-traceability-records-certain-foods), content current as of 2026-11-04). FDA states the template is not required. LOT ZERO deliberately uses **one sheet with a CTE column** instead of FDA's one tab per CTE, so a whole trace sorts and filters in one place.

Differences from FDA's template (gaps in our data model are marked ✗):
- FDA splits each location description into business name, phone ✗, street address or coordinates ✗, city, state/region ✗, postal code ✗, country ✗; we give one "name (GLN)" cell.
- FDA splits product description into product name, brand ✗, commodity, variety ✗, packaging size, packaging style ✗; we give one cell.
- FDA uses a date column per CTE in mm/dd/yyyy; we give one ISO 8601 date-time with offset (column 7) plus column 14.
- FDA has a second reference document type/number pair; we have one.
- FDA's Transformation tab lists input lots as columns; we list them as rows with Lot Role = input.
- Our column 11 merges FDA's "Location Description for the Traceability Lot Code Source" and "Traceability Lot Code Source Reference". "Ship-From" / "Ship-To" correspond to FDA's "Location Description for the Location from which you Shipped the Food" / "…for the Immediate Subsequent Recipient (other than a transporter)".
- Columns 3, 16, 17 have no FDA equivalent.

A per-CTE multi-tab export matching FDA's layout is the upgrade path; the XLSX README sheet states this.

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

## Files

- `lotzero_fda_<TLC>_<yyyymmddThhmmssZ>.csv` — UTF-8, RFC 4180 quoting.
- `.xlsx` — same data, header frozen, autofilter on, a second sheet `README` with scope, generation time, row count and the disclaimer.

## Rules

- Formula-injection safe: prefix cells beginning with `=`, `+`, `-`, `@` with a single quote.
- Dates in ISO 8601 with offset.
- Empty where a KDE does not apply; never the string "N/A".
