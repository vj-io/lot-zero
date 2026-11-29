# FDA sortable-spreadsheet export — column set

**Status: working set.** Before submission, reconcile names and order with FDA's published electronic sortable spreadsheet template for the Food Traceability Rule, and note in the README which template version was followed.

One row per (event, TLC). Sorted by `Event Date/Time`, then `CTE`, then `Traceability Lot Code`.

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
| 11 | TLC Source Location Description / Reference | `kdes.tlc_source` | ship, receive, transform |
| 12 | Reference Document Type | `kdes.ref_doc_type` (ASN, BOL, PO, COA…) | all |
| 13 | Reference Document Number | `kdes.ref_doc_number` | all |
| 14 | Harvest / Cooling / Packing Date | `kdes.*_date` | harvest, cool, initial_pack |
| 15 | Farm / Field Name | `kdes.field_name` | harvest |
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
