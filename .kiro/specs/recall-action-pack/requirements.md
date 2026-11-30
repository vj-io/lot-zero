# Requirements Document

## Introduction

After a trace, a QA manager's next step is telling each distribution centre (DC) and store exactly what to pull from its shelves and back rooms. LOT ZERO already exports the FDA sortable spreadsheet (FX-R1 to FX-R7) and the FDA template workbook (FXT-R1 to FXT-R11), but neither is a per-location work order.

This feature adds the Recall Action Pack: per-location Hold Lists. A pure function in `packages/export` turns a trace result and a dataset into one Hold List per affected DC and store, each naming the traced lots that location received, with quantities, pounds, receipt time, ship-from location and reference document. Two renderers write the Hold Lists as a CSV file and as a self-contained printable HTML document with one page per location. The feature adds a Holds_Route, a read-only `hold_lists` MCP tool, a download card in the Exorcise panel and a "Who pulls what" table in the workspace.

The trace engine decides scope (product rule 1, TE-R2): the Hold Lists never add a location or lot that the trace does not mark affected.

### Facts checked against the code

- Scenario `TLC-ROM-0412` on seed 412 (`getSeedDataset()`), traced `both`, gives 7 lots (`TLC-ROM-0412` root, 6 forward) and affected locations of type `dc` 2 (`Northgate DC`, `Southmere DC`) and `store` 25, out of 2 DCs and 40 stores in the seed. The farm, cooler and processor are also affected but are not DCs or stores.
- The seed's `receive` events at those DCs and stores carry Unit of Measure `CA` and reference document types `ASN` and `BOL`.
- Location types are `farm`, `cooler`, `packer`, `processor`, `dc`, `store` (`packages/core/src/model.ts`). A trace location's `side` is `root`, `forward` or `back`; the map marks a location affected when its side is not `back` (`toMapGraph`).
- The export routes `/api/export/fda` and `/api/export/epcis` call `rateLimit(req, 'export', EXPORT_PER_MINUTE)`: bucket `export`, 60 requests per minute per IP (`apps/web/app/api/export/shared.ts`; amended from 30 on 30 Nov 2026 — one Exorcise click issues six export requests, so 30 allowed only five exports a minute per visitor).
- Download names come from `fileName(kind, tlc, at, ext)` in `apps/web/app/api/export/shared.ts`; headers from `fileHeaders`, which exposes the X- headers to browser code.
- `packages/mcp-server` registers 7 tools (`TOOL_NAMES`). `README.md` says "7 tools" and "seven tools" and lists the tool names; `apps/web/app/kiro/page.tsx` lists the tools in `TOOLS` and says "the same seven tools".
- `apps/web/e2e/flow-a.spec.ts` currently expects 4 items in the `Export files` list; `apps/web/e2e/a11y.spec.ts` runs axe on every route in both themes.

### Assumptions

The user asked for requirements, design and tasks without clarifying questions. These assumptions apply:

1. **Affected location.** A Hold Location is a location in the trace result's `locations` whose `side` is `root` or `forward` and whose `type` is `dc` or `store`. Only lots whose trace side is `root` or `forward` are listed; `back` lots are never listed.
2. **Receipt of a lot.** A Hold Location received a traced lot through a `receive` event whose `locationId` is the location, or through a `ship` event whose `toLocationId` is the location. The counted lines at the location are every `receive` line of that lot, plus every `ship` line of that lot that no `receive` line matches on (TLC, ship-from, reference document number, trimmed). Matching ships and receives are paired one-to-one in time order, so a ship plus receive pair counts once. The ship-from of a `ship` is its `fromLocationId`, else its `locationId`; the ship-from of a `receive` is its `fromLocationId`. Units are not part of the match. This is the per-shipment rule shared with `scopeShrink` (FX-R6) through `countedLines` in `packages/export/src/receipts.ts`. Note: BFR-R1 (decision D8 in `.kiro/specs/bugfix-reaudit-2026-11-30`) replaced the earlier per (location, TLC) rule, under which any `receive` of the lot at the location suppressed every `ship` to it.
3. **One Hold Line per (location, TLC, Unit of Measure).** Quantity is the sum of that lot's event-line quantities in that unit over the counted events (Assumption 2). Pounds is the sum of the lines' `quantityLb`, rounded with `roundLb`. When any counted line lacks `quantityLb`, the Hold Line's pounds are unknown and shown empty.
4. **Received date/time** is the `eventTime` of the earliest counted event of the Hold Line, as recorded (ISO 8601 with offset). **Ship-from location**, **reference document type** and **reference document number** are the distinct values over the counted events (`fromLocationId` resolved to the location name, `ref_doc_type`, `ref_doc_number`), in event-time order, joined by `; `. Empty values are skipped.
5. **A Hold Location with no counted event** (the trace marks it affected only because a traced lot left it, for example in a session upload with no receipt) still gets a Hold List with no Hold Lines and a note that no receipt or inbound shipment was recorded.
6. **Order.** Hold Lists are sorted by location type (`dc` before `store`), then location name, then location id, by code-unit comparison (`cmp` in `rows.ts`). Hold Lines within a Hold List are sorted by received date/time, then TLC, then Unit of Measure.
7. **Totals per location**: the number of distinct lots, the quantity summed per Unit of Measure, and the pounds summed over Hold Lines with known pounds, plus a flag when any Hold Line's pounds are unknown.
8. **Product** is the lot's product name, resolved as `buildRows` resolves Product Description (`lookup`).
9. **CSV shape.** One CSV row per Hold Line. A Hold List with no Hold Lines gets one row with the location columns filled and the lot columns empty, so every Hold Location appears in the CSV. Totals are not written as CSV rows (the CSV stays sortable); they are in the HTML and in the data.
10. **HTML checklist.** The Found and Not found cells are empty print boxes and Quantity held is an empty write-in cell; the document has no form controls and no script.
11. **JSON for the workspace table.** The workspace runs in the browser and holds no dataset, so the Holds_Route also accepts `format=json` and returns the Hold Lists as JSON. The "Who pulls what" table reads it, so its numbers are the numbers in the files.
12. **Exorcise run.** The Exorcise panel requests the Hold Lists CSV and HTML in parallel with the four existing exports in the same click. The Doom Clock freezes when all six responses have arrived, and a Hold Lists failure is reported like any other export failure.
13. **File names.** `lotzero_holds_<TLC>_<yyyymmddThhmmssZ>.csv` and `.html`, built with `fileName`.
14. **Tool count documents.** Only `README.md` and `apps/web/app/kiro/page.tsx` are updated to say 8 tools, as requested. Other documents under `docs/` that mention seven tools are historical records and stay unchanged. The Ghost Crew tool allowlists (`apps/web/lib/crew/tools.ts`) are unchanged.

## Glossary

- **Hold_Builder**: the pure function `holdLists(trace, dataset)` in `packages/export`, with no I/O.
- **Hold Location**: a DC or store that the trace marks affected (Assumption 1).
- **Hold List**: the entry for one Hold Location: the location's id, name, type, GLN and city when recorded, its Hold Lines and its totals.
- **Hold Line**: one traced lot received at a Hold Location in one Unit of Measure (Assumptions 2 to 4).
- **Counted Event**: an event that counts as a receipt of a lot at a Hold Location under Assumption 2.
- **Hold Lists**: the ordered list of Hold Lists returned by the Hold_Builder for one trace.
- **HOLD_COLUMNS**: the ordered, constant list of CSV column headings for Hold Lines, exported from `packages/export`.
- **CSV_Renderer**: `toHoldListsCsv` in `packages/export`.
- **HTML_Renderer**: `toHoldListsHtml` in `packages/export`.
- **Hold Document**: the HTML document produced by the HTML_Renderer.
- **Neutraliser**: `neutralise` in `packages/export/src/sanitize.ts` (FX-R3.2).
- **Trace_Engine**: `trace` in `packages/trace`, the only source of affected lots and locations (TE-R1, TE-R2).
- **Holds_Route**: `GET` and `POST /api/export/holds` in `apps/web/app/api/export/holds/route.ts`.
- **MCP_Tool**: the `hold_lists` tool in `packages/mcp-server`.
- **Exorcise_Panel**: `apps/web/components/seance/ExorcisePanel.tsx`.
- **Pull_Table**: the "Who pulls what" table in the workspace (`apps/web/components/seance/Workspace.tsx` and its panels).
- **Flow_A_Test**: `apps/web/e2e/flow-a.spec.ts`.
- **A11y_Test**: `apps/web/e2e/a11y.spec.ts`.
- **Disclaimer**: the text `Demonstration software with synthetic data. Not legal or regulatory advice.`
- **Hold Heading**: the text `Hold and segregate — do not sell, ship or use`.

## Requirements

### Requirement 1: RA-R1 Scope of the Hold Lists

**User Story:** As a QA manager, I want one hold list for every affected DC and store and for no other location, so that every site that has the lot pulls it and no site pulls safe food.

#### Acceptance Criteria

1. WHEN the Hold_Builder is called with a trace result and a dataset, THE Hold_Builder SHALL return one Hold List for each Hold Location of the trace result (Assumption 1, TE-R2).
2. THE Hold_Builder SHALL take the set of Hold Locations and the set of listable lots only from the trace result's `locations` and `lots` produced by the Trace_Engine.
3. FOR ALL traces and datasets, THE Hold_Builder SHALL return each Hold Location exactly once (uniqueness property).
4. FOR ALL traces and datasets, THE Hold_Builder SHALL return no Hold List for a location whose trace side is `back`, for a location absent from the trace result, or for a location whose type is not `dc` or `store` (exclusion property).
5. THE Hold_Builder SHALL list in Hold Lines only lots whose trace side is `root` or `forward`.
6. IF a Hold Location has no Counted Event, THEN THE Hold_Builder SHALL return the Hold List with no Hold Lines and a note that no receipt or inbound shipment of a traced lot was recorded there (Assumption 5).
7. THE Hold_Builder SHALL order the Hold Lists and the Hold Lines as defined in Assumption 6.

### Requirement 2: RA-R2 Hold Line content and conservation

**User Story:** As a store manager, I want each line to say which lot, how much, when it arrived, from where and on which document, so that I can find the cases in the back room.

#### Acceptance Criteria

1. THE Hold_Builder SHALL give each Hold Line the TLC, product (Assumption 8), quantity, Unit of Measure, pounds, received date/time, ship-from location, reference document type and reference document number defined in Assumptions 2 to 4.
2. FOR ALL traces and datasets and for every Hold Location, listable lot and Unit of Measure, THE Hold Line quantity SHALL equal the sum of that lot's line quantities in that unit over the counted lines at that location: every `receive` line of that lot, plus every `ship` line of that lot that no `receive` line matches on (TLC, ship-from, reference document number, trimmed), paired one-to-one in time order (Assumption 2, BFR-R1) (conservation property).
3. FOR ALL traces and datasets, THE set of (location, TLC) pairs of the Hold Lines SHALL equal the set of (Hold Location, listable lot) pairs that have at least one Counted Event.
4. IF any Counted Event line of a Hold Line lacks `quantityLb`, THEN THE Hold_Builder SHALL mark the Hold Line's pounds as unknown, and THE Hold_Builder SHALL write no estimated pounds.
5. IF a ship-from location id is not in the dataset, THEN THE Hold_Builder SHALL show the id as recorded.
6. THE Hold_Builder SHALL compute the totals of each Hold List as defined in Assumption 7, from the Hold List's own Hold Lines.
7. THE Hold_Builder SHALL return the same Hold Lists for the same trace result and dataset (determinism).

### Requirement 3: RA-R3 CSV renderer

**User Story:** As a QA manager, I want the hold lists as one sortable CSV, so that I can filter by store or mail-merge them into my own notices.

#### Acceptance Criteria

1. THE CSV_Renderer SHALL write a header row equal to HOLD_COLUMNS, then one row per Hold Line in Hold Lists order, with each row's fields in HOLD_COLUMNS order (the discipline of `COLUMNS` in `rows.ts`, FX-R1).
2. THE HOLD_COLUMNS SHALL include location type, location name, location id, location GLN, TLC, product, quantity, Unit of Measure, pounds, received date/time, ship-from location, reference document type, reference document number and root TLC.
3. WHEN a Hold List has no Hold Lines, THE CSV_Renderer SHALL write one row with the location fields filled and the lot fields empty (Assumption 9).
4. THE CSV_Renderer SHALL write RFC 4180 CSV: comma separators, CRLF line endings, and double quotes around every field that contains a comma, double quote, CR or LF, with inner double quotes doubled.
5. THE CSV_Renderer SHALL pass every header and data field through the Neutraliser (FX-R3.2).
6. FOR ALL Hold Lists, reading the CSV_Renderer output with an RFC 4180 reader SHALL return the header HOLD_COLUMNS and one record per CSV row equal to the neutralised fields (round-trip property).
7. WHERE a Hold Line's pounds are unknown, THE CSV_Renderer SHALL leave the pounds field empty, and THE CSV_Renderer SHALL write no placeholder text such as `N/A`.

### Requirement 4: RA-R4 Printable HTML renderer

**User Story:** As a QA manager, I want a printable pack with one page per location, so that I can send or hand each site its own checklist.

#### Acceptance Criteria

1. THE HTML_Renderer SHALL return one complete HTML document with `lang="en"`, a UTF-8 charset declaration and a title naming the root TLC.
2. THE HTML_Renderer SHALL write one section per Hold List, in Hold Lists order, and SHALL separate the sections with CSS page breaks so that each Hold List prints on its own page.
3. THE HTML_Renderer SHALL head each section with the Hold Heading, followed by the location name, location type, location id, GLN and city when recorded.
4. THE HTML_Renderer SHALL write in each section a table with a header row and one checklist row per Hold Line, holding the Hold Line fields of RA-R2.1 and the cells Found, Not found and Quantity held as empty boxes or write-in cells (Assumption 10).
5. THE HTML_Renderer SHALL write each Hold List's totals (RA-R2.6) below its table, and SHALL state when pounds are incomplete.
6. WHEN a Hold List has no Hold Lines, THE HTML_Renderer SHALL write the note of RA-R1.6 in place of the table rows.
7. THE HTML_Renderer SHALL write in each section the recall reference: the root TLC and the generation time as ISO 8601 with offset, given by the caller.
8. THE HTML_Renderer SHALL write the Disclaimer in each section (FX-R7.1).
9. THE HTML_Renderer SHALL embed all styling in the document and SHALL produce a document with no script, no external stylesheet, font, image or other external asset reference.
10. THE HTML_Renderer SHALL style the document for print in black text on a white background, with table header rows repeated on each printed page.
11. THE HTML_Renderer SHALL escape `&`, `<`, `>`, `"` and `'` in every value taken from the dataset or the trace.
12. FOR ALL Hold Lists whose text values contain HTML markup, THE Hold Document SHALL contain no element or attribute created from a dataset value (escaping property).
13. FOR ALL Hold Lists, THE Hold Document SHALL contain exactly one Hold Heading per Hold List.

### Requirement 5: RA-R5 Holds route

**User Story:** As a QA manager using the web app, I want to download the hold lists from the same kind of endpoint as the other exports, so that they use the same scope, session and timing.

#### Acceptance Criteria

1. WHEN the Holds_Route receives a valid TLC and `format=csv`, THE Holds_Route SHALL respond 200 with the CSV_Renderer output, content type `text/csv; charset=utf-8`, and the attachment file name of Assumption 13.
2. WHEN the Holds_Route receives a valid TLC and `format=html`, THE Holds_Route SHALL respond 200 with the Hold Document, content type `text/html; charset=utf-8`, and the attachment file name of Assumption 13.
3. WHEN the Holds_Route receives a valid TLC and `format=json`, THE Holds_Route SHALL respond 200 with the Hold Lists as JSON, the root TLC and the generation time (Assumption 11).
4. WHEN the Holds_Route returns Hold Lists in any format, THE Holds_Route SHALL set `X-Location-Count` to the number of Hold Lists and `X-Generation-Ms` to the measured generation time, and SHALL expose both headers to browser code.
5. THE Holds_Route SHALL trace the TLC with the Trace_Engine in direction `both` and SHALL pass that trace result to the Hold_Builder (TE-R1, TE-R2).
6. THE Holds_Route SHALL serve `GET` from the seed only and `POST` from the seed merged with the session tenant, validating the query and the body with Zod.
7. IF the TLC is not in the dataset, THEN THE Holds_Route SHALL respond 404 with code `NOT_FOUND`.
8. IF the TLC is malformed or `format` is not one of `csv`, `html`, `json`, THEN THE Holds_Route SHALL respond 400 with code `BAD_REQUEST`.
9. THE Holds_Route SHALL apply `rateLimit(req, 'export', EXPORT_PER_MINUTE)` (60 a minute) to `GET` and `POST`, sharing the `export` bucket with the other export routes.
10. THE Holds_Route SHALL set `Cache-Control: no-store` on every Hold Lists response.

### Requirement 6: RA-R6 MCP tool

**User Story:** As an agent user, I want a `hold_lists` tool, so that an agent in Kiro can prepare the per-store pull lists from chat.

#### Acceptance Criteria

1. THE MCP_Tool SHALL accept the input `{ tlc, format }` with `format` one of `csv` or `html`, validated with Zod.
2. WHEN the MCP_Tool is called with a TLC in the dataset, THE MCP_Tool SHALL return the TLC, format, location count, generation time, byte length, file name of Assumption 13 and the first 5 Hold Lists' location names and line counts, validated against an output schema.
3. WHERE an export base URL is configured, THE MCP_Tool SHALL return the download URL `<base>/api/export/holds?tlc=<TLC>&format=<format>`.
4. IF the TLC is not in the dataset, THEN THE MCP_Tool SHALL return a tool error with code `NOT_FOUND`.
5. THE MCP_Tool SHALL carry the read-only annotations of the other tools, and SHALL send no message and persist nothing.
6. THE `TOOL_NAMES` list of `packages/mcp-server` SHALL contain `hold_lists`, giving 8 tools.
7. THE files `README.md` and `apps/web/app/kiro/page.tsx` SHALL list `hold_lists` and state that the server has 8 tools (Assumption 14).

### Requirement 7: RA-R7 Exorcise panel card

**User Story:** As a QA manager, I want the hold lists next to the FDA files, so that I can send each site its list straight after the export.

#### Acceptance Criteria

1. WHEN the Exorcise_Panel finishes an export, THE Exorcise_Panel SHALL show in the `Export files` list a fifth item titled `Hold lists · per store (CSV + printable)`.
2. THE Exorcise_Panel SHALL request the Hold Lists CSV and HTML in parallel with the four existing exports, as defined in Assumption 12.
3. THE hold lists card SHALL show the location count from `X-Location-Count`, the generation time from `X-Generation-Ms`, and two download links with distinct accessible names `Download hold lists CSV` and `Download printable hold lists`.
4. IF a Hold Lists request fails, THEN THE Exorcise_Panel SHALL list the failure in the existing export error message and offer the existing retry.
5. THE Exorcise_Panel SHALL style the card with the existing design tokens and card classes only, with no hardcoded colours, and SHALL show plain labels in both themes.
6. WHILE the Exorcise_Panel is shown, THE Exorcise_Panel SHALL keep the Disclaimer visible (FX-R7.1).

### Requirement 8: RA-R8 Who pulls what table

**User Story:** As a QA manager, I want a short table of who pulls what next to the map, so that I can read the work order without opening a file.

#### Acceptance Criteria

1. WHEN a trace has loaded in the workspace, THE Pull_Table SHALL show one row per Hold List with the location name and type, the TLCs of its Hold Lines, and its pounds total, from the Holds_Route `format=json` response for the same TLC and session.
2. THE Pull_Table SHALL be a semantic table with a caption `Who pulls what` and column headers, reachable and scrollable by keyboard.
3. WHERE a Hold List's pounds are incomplete, THE Pull_Table SHALL show a text label stating that pounds are incomplete, in addition to any colour.
4. IF the Holds_Route request fails, THEN THE Pull_Table SHALL show a plain error message and a retry button.
5. THE Pull_Table SHALL show lot codes and pounds in the monospace face, as selectable text.
6. THE Pull_Table SHALL use the existing design tokens only, with identical layout in the haunted and Lights On themes.

### Requirement 9: RA-R9 Tests

**User Story:** As a maintainer, I want the hold lists pinned by property, unit and end-to-end tests, so that a change cannot silently drop a store or misstate a quantity.

#### Acceptance Criteria

1. THE test suite SHALL include property tests on `arbSupplyDag` datasets that check RA-R1.3, RA-R1.4, RA-R2.2 and RA-R2.3, each with a positive control that at least one generated case produced a Hold Line.
2. THE test suite SHALL include property tests for RA-R3.6 and RA-R4.12.
3. THE test suite SHALL include unit tests on scenario `TLC-ROM-0412` of seed 412 that check 27 Hold Lists, the 2 DC Hold Lists `Northgate DC` and `Southmere DC` before the 25 store Hold Lists, store Hold Lists sorted by name, and a store count and store pounds total equal to `scopeShrink(...).lotLevel.stores` and `.lbs`.
4. THE test suite SHALL include unit tests that a field starting with `=` is written with a leading single quote in the CSV and that the Hold Document contains the Hold Heading, the Disclaimer, a page break rule and no `<script`, `<link` or `src=` text.
5. THE test suite SHALL include route tests for each format, the X- headers, 400 and 404 responses, and MCP tool tests for both formats.
6. THE Flow_A_Test SHALL expect 5 items in the `Export files` list, including the hold lists card, and SHALL download the printable hold lists and check that the file contains the Hold Heading.
7. THE A11y_Test SHALL report no serious or critical axe violation on the workspace with the Pull_Table and the hold lists card shown, in both themes.
8. THE Flow_A_Test and the existing route tests SHALL keep passing for the `csv`, `xlsx`, `fda-template` and `epcis` exports.

### Requirement 10: RA-R10 Constraints

**User Story:** As a maintainer, I want the feature to fit the repository's rules, so that it adds no risk to the demo.

#### Acceptance Criteria

1. THE implementation SHALL use only dependencies already declared in the workspace.
2. THE implementation SHALL leave `fixtures/golden/` unchanged.
3. THE Hold_Builder, CSV_Renderer and HTML_Renderer SHALL be pure functions with no I/O, each with a unit test, exported from `packages/export`.
4. THE implementation SHALL use synthetic data only in tests and samples.
