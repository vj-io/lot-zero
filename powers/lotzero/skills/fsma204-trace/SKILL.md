---
name: fsma204-trace
description: Run an FSMA 204 trace, mock recall or FDA records request with the LOT ZERO MCP tools — trace a TLC backward and forward, list affected locations and stores, compare lot-level with SKU/date-range scope, list data gaps by trading partner, draft the FDA sortable spreadsheet (CSV, XLSX or FDA's template) and the EPCIS 2.0 file, check openFDA enforcement reports, preview an X12 856/850.
---

# Trace a lot with LOT ZERO

The `lotzero` MCP server of this power is the hosted LOT ZERO engine (`https://lot-zero.onrender.com/api/mcp`, Streamable HTTP). It runs over the synthetic `demo` tenant: a seeded romaine and salad chain where `TLC-ROM-0412` is the contaminated lot. Every company, location, TLC, GLN and GTIN in it is invented.

## Rules

1. **The engine is the truth.** Affected lots, locations, stores, pounds and row counts come only from the tool results. Never estimate, extrapolate or round them into new claims; quote them as returned.
2. **Say what you called.** Name the tool and its arguments with each answer, so the reader can repeat the call.
3. **Use the glossary terms exactly** (TLC, TLC Source, CTE, KDE, Transformation). Say "trace", "affected lots", "affected locations". See `references/fsma204-glossary.md`.
4. **Data gaps are findings, not errors.** Report them with the TLC, location and partner the tool gives.
5. **Drafts only.** Nothing here sends a notice or contacts a supplier. Exports are files for a person to review.
6. End answers that include an export with: *Demonstration software with synthetic data. Not legal or regulatory advice.*

## Which tool to use

| The user wants | Tool | Arguments |
|---|---|---|
| Where a lot came from and where it went; affected lots and locations; affected stores | `trace_lot` | `tlc`, `direction`: `back`, `forward` or `both` (default) |
| How much smaller a lot-level recall is than a SKU + date-range recall | `scope_shrink` | `tlc`, optional `windowDays` (0–30, default 3) |
| The electronic sortable spreadsheet FDA can request within 24 hours | `export_fda_sheet` | `tlc`, `format`: `csv` or `xlsx` (one sheet with a CTE column), or `fda-template` (XLSX in FDA's illustrative template, one tab per CTE with FDA's column names) |
| A GS1 EPCIS 2.0 JSON-LD document for a trading partner or a system | `export_epcis` | `tlc` |
| Missing KDEs, orphan lots, receipts with no ship record, lots with no upstream events, Transformations over mass-balance tolerance | `list_data_gaps` | optional `partnerId` (for example `tp-coldharbour-cooling`) |
| Recent FDA food enforcement reports that match our partners or products | `openfda_search` | `since` as `YYYYMMDD`, optional `query`; report the `source` field (live, cached or sample) |
| Check what an X12 856 (ship notice) or 850 (purchase order) contains, and draft the 997 acknowledgement | `ingest_edi` | `content`: the raw interchange. Preview only; nothing is stored or sent; the result carries a draft `ack997` |
| What each affected DC and store must pull (lots, quantities, pounds, the BOL it arrived on) | `hold_lists` | `tlc`, `format`: `csv` or `html` (printable "Hold and segregate" sheets, one per location); the result also lists locations and lines |

### Reading `trace_lot`

- `lots[].side` is `root`, `back` or `forward`. Affected lots are the `root` lot and every `forward` lot; `back` lots are its sources.
- `locations[].type` is `farm`, `cooler`, `packer`, `processor`, `dc` or `store`. Affected stores are the `forward` (or `root`) locations of type `store`; list them by `name`.
- `massBalance` rows flag Transformations whose output pounds exceed their inputs beyond tolerance. Mention any flagged row.
- State a count only after you have listed the items, and make it the number of items you listed (count `lots`/`locations` entries; do not guess).
- If `truncated` is true, say the trace hit its depth limit and the list may be incomplete.

### A full mock recall, in order

1. `trace_lot` with `direction: "both"` — affected lots, affected locations, TLC Source.
2. `scope_shrink` — pounds and stores, lot-level vs SKU/date-range.
3. `list_data_gaps` — then filter to the partners that appear in the trace.
4. `export_fda_sheet` with `format: "fda-template"` (or `csv`/`xlsx` if asked) — report the row count, file name and download URL.
5. `hold_lists` — what each affected DC and store must pull.
6. Optionally `export_epcis` for trading partners.

## Example prompts

- "Trace TLC-ROM-0412 both ways and list the affected stores."
- "Draft the FDA sortable spreadsheet for TLC-ROM-0412 in FDA's template."
- "Which trading partners have data gaps, and what is missing for each?"
- "How much less romaine do we recall if we recall TLC-ROM-0412 at lot level instead of by SKU and date range?"
- "Run a mock recall for TLC-ROM-0412: trace, scope, data gaps and the FDA spreadsheet."
- "Any FDA food enforcement reports since 20261101 that match our suppliers?"
