# Requirements Document

## Introduction

LOT ZERO already exports the FDA electronic sortable spreadsheet as one sheet with a CTE column (FX-R1 to FX-R3, `docs/FDA_EXPORT_COLUMNS.md`). FDA publishes an illustrative template that instead uses one tab per CTE, its own column headings, split location and product descriptions, and `mm/dd/yyyy` dates. The full text of that template is in `docs/reference/fda-sortable-spreadsheet-template.txt`.

This feature adds a second XLSX export, the FDA Template Workbook, in FDA's layout. It covers the six CTEs LOT ZERO records (`harvest`, `cool`, `initial_pack`, `ship`, `receive`, `transform`). The trace engine still decides scope: the workbook lists the same event lines as `buildRows`, distributed over CTE sheets. The feature also adds the `fda-template` format to the export route and the `export_fda_sheet` MCP tool, a fourth download card in the Exorcise panel, and documentation of both exports.

### Assumptions

The user pre-approved the spec and asked for no clarifying questions. These assumptions apply:

1. **Header text.** Each column heading is the full heading text of that column in `docs/reference/fda-sortable-spreadsheet-template.txt`, in the order it appears there, including the qualifier and the parenthetical guidance (for example `Quantity (e.g., 75, 200)`). PDF escape backslashes are removed and runs of whitespace become one space. Wording is otherwise copied as extracted, including hyphens the extraction dropped (for example `First Land Based Receiver`). The design document lists every heading per sheet.
2. **Sheet set.** The workbook always contains the Introduction Sheet and all six CTE Sheets in this order: `Introduction`, `Harvesting`, `Cooling`, `Initial Packing`, `Shipping`, `Receiving`, `Transformation`. A CTE Sheet with no rows still has its header row. FDA tabs for CTEs LOT ZERO does not record (Initial Packing Sprouts, Initial Packing from Exempt, First Land Based Receiving, Receiving From Exempt, and the retail tabs) are out of scope. The first sheet is named `Introduction` after FDA's first tab; it plays the role of the README sheet of FX-R3.1.
3. **Extension columns.** FDA's Harvesting and Cooling tabs have no Traceability Lot Code column, and FDA's tabs carry no lot role, source format or confidence. To keep every row identifiable and to keep the LOT ZERO extensions of the sortable sheet, each CTE Sheet appends five Extension Columns after FDA's columns: `LOT ZERO Traceability Lot Code`, `LOT ZERO Lot Role`, `LOT ZERO Event Date/Time`, `LOT ZERO Record Source Format`, `LOT ZERO Extraction Confidence`. FDA's columns keep FDA's order and position.
4. **One row per listed line.** Each Template Row corresponds to exactly one row of `buildRows` (one per event, TLC, Lot Role, Unit of Measure, with summed Quantity). FDA's Transformation tab pairs an incoming lot with the new lot on one row; LOT ZERO keeps one row per line instead. An `input` row fills the incoming-food columns and lists the event's output TLCs in the new-TLC column. An `output` or `subject` row fills the new-TLC and produced-food columns and leaves the incoming-food columns empty.
5. **Initial Packing roles.** On the Initial Packing Sheet, an `input` row fills the "food received" columns; an `output` or `subject` row fills the packed-food columns.
6. **Data we have.** A location gives Business Name (location name), City (location city) and Street Address or Geographic Coordinates (`lat, lng` when both are recorded). Phone Number, State or Region, ZIP or Postal Code and Country stay empty, as do Brand Name, Variety, Packaging Size, Packaging Style and the second reference document pair. Product Name, and Commodity on the Harvesting and Cooling Sheets, come from the lot's product name, resolved as `buildRows` resolves Product Description.
7. **CTE dates.** The CTE's own date column uses the CTE's date KDE when present (`harvest_date`, `cooling_date`, `pack_date`) and otherwise the date part of the event time. Shipping Date, Date you Received the Food and Transformation Completion Date use the date part of the event time. The date part is the `YYYY-MM-DD` written in the ISO 8601 value, with no time-zone conversion.
8. **Locations per CTE.** Shipping: the shipped-from location is `fromLocationId`, or the event location when `fromLocationId` is absent; the Immediate Subsequent Recipient is `toLocationId`. Receiving: the Immediate Previous Source is `fromLocationId`; the location where the food was received is the event location. Harvesting and Cooling: the Immediate Subsequent Recipient is `toLocationId` when recorded; the farm is the event location (Harvesting) or the `harvest_location` KDE (Cooling); the cooling location is the event location. Initial Packing and Transformation: the TLC Source location is the `tlc_source` KDE, or the event location when that KDE is absent.
9. **TLC Source Reference.** When `tlc_source` resolves to a known location, that location fills the TLC Source description columns and the Traceability Lot Code Source Reference holds `GLN <gln>` when the location has a GLN. When `tlc_source` does not resolve, the description columns stay empty and the reference column holds the value as recorded.
10. **File name.** The download is named `lotzero_fda-template_<TLC>_<yyyymmddThhmmssZ>.xlsx`.

## Glossary

- **Template_Builder**: the pure function in `packages/export` that turns a trace result and a dataset into the FDA Template Workbook bytes.
- **FDA Template Workbook**: the XLSX file in FDA's layout produced by the Template_Builder.
- **Introduction Sheet**: the first sheet of the FDA Template Workbook, holding scope, generation time, row counts and the disclaimer.
- **CTE Sheet**: one of the six sheets `Harvesting`, `Cooling`, `Initial Packing`, `Shipping`, `Receiving`, `Transformation`, each holding the rows for one CTE (`harvest`, `cool`, `initial_pack`, `ship`, `receive`, `transform` respectively).
- **FDA Headers**: for a CTE Sheet, the ordered list of column headings of the matching tab in `docs/reference/fda-sortable-spreadsheet-template.txt`, normalised as in Assumption 1.
- **Extension Columns**: the five LOT ZERO columns appended after the FDA Headers on every CTE Sheet (Assumption 3).
- **Template Row**: one data row of a CTE Sheet.
- **Sortable Row**: one row returned by `buildRows` for the same trace, dataset and date range (FX-R1, FX-R2).
- **Row Key**: for a Sortable Row, the tuple (CTE, Traceability Lot Code, Lot Role, Unit of Measure, Quantity, Event Date/Time, Reference Document Number); for a Template Row, the same tuple read from the CTE Sheet's CTE, the Extension Columns and the sheet's quantity, unit and reference document number columns.
- **FDA Date**: a date written `mm/dd/yyyy` with zero-padded month and day.
- **Neutraliser**: `neutralise` in `packages/export/src/sanitize.ts`.
- **Trace_Engine**: `trace` in `packages/trace`, the only source of lots in scope.
- **Export_Route**: `GET` and `POST /api/export/fda` in `apps/web/app/api/export/fda/route.ts`.
- **MCP_Tool**: the `export_fda_sheet` tool in `packages/mcp-server`.
- **Exorcise_Panel**: `apps/web/components/seance/ExorcisePanel.tsx`.
- **Flow_A_Test**: the Playwright spec `apps/web/e2e/flow-a.spec.ts`.
- **Disclaimer**: the text `Demonstration software with synthetic data. Not legal or regulatory advice.`

## Requirements

### Requirement 1: FXT-R1 Workbook structure

**User Story:** As a QA manager, I want the export in FDA's own one-tab-per-CTE layout, so that an FDA reviewer sees the columns they published.

#### Acceptance Criteria

1. WHEN the Template_Builder is called with a trace result and a dataset, THE Template_Builder SHALL return an FDA Template Workbook whose sheets are, in order, `Introduction`, `Harvesting`, `Cooling`, `Initial Packing`, `Shipping`, `Receiving`, `Transformation`.
2. THE Template_Builder SHALL write, as row 1 of each CTE Sheet, the FDA Headers of that sheet in FDA's order followed by the Extension Columns in the order of Assumption 3.
3. WHEN a CTE has no rows in scope, THE Template_Builder SHALL write the CTE Sheet for that CTE with its header row and no data rows.
4. THE Template_Builder SHALL freeze row 1 of each CTE Sheet.
5. THE Template_Builder SHALL set an autofilter on each CTE Sheet spanning row 1 through the last data row and every column of the header row.
6. THE Template_Builder SHALL produce the FDA Template Workbook using only the `exceljs` dependency already present in `packages/export` (no new dependency).

### Requirement 2: FXT-R2 Scope and row conservation

**User Story:** As a QA manager, I want the template workbook to contain exactly the records of the sortable export, so that the two files never disagree about what is affected.

#### Acceptance Criteria

1. THE Template_Builder SHALL select events and event lines with the same rule as `buildRows`, applied to the trace result from the Trace_Engine and the optional date range (FX-R1.1, FX-R3.3).
2. FOR ALL traces and datasets, THE Template_Builder SHALL write each Sortable Row's Row Key as exactly one Template Row, on the CTE Sheet matching the Sortable Row's CTE (conservation property).
3. FOR ALL traces and datasets, THE total number of Template Rows across the six CTE Sheets SHALL equal the number of Sortable Rows.
4. THE Template_Builder SHALL order the Template Rows of each CTE Sheet in the order of the corresponding Sortable Rows (FX-R2.1).
5. THE Template_Builder SHALL fill each Template Row's Quantity column with the summed Quantity of the corresponding Sortable Row (FX-R2.2).

### Requirement 3: FXT-R3 Cell content

**User Story:** As a QA manager, I want each FDA column filled from the data LOT ZERO holds, so that the file is as complete as our records allow and never shows made-up values.

#### Acceptance Criteria

1. WHERE FDA splits a location description into Business Name, Phone Number, Street Address or Geographic Coordinates, City, State or Region, ZIP or Postal Code and Country, THE Template_Builder SHALL fill those columns from the resolved location as defined in Assumption 6.
2. WHERE FDA splits a product description into Product Name, Brand Name, Commodity, Variety, Packaging Size and Packaging Style, THE Template_Builder SHALL fill Product Name from the lot's product name and leave the other parts empty, except Commodity on the Harvesting and Cooling Sheets, which THE Template_Builder SHALL fill from the lot's product name.
3. IF a location id referenced by an event is not in the dataset, THEN THE Template_Builder SHALL write the id as the Business Name and leave the other parts of that location description empty.
4. THE Template_Builder SHALL fill locations per CTE as defined in Assumption 8.
5. THE Template_Builder SHALL fill the TLC Source description columns and the Traceability Lot Code Source Reference column as defined in Assumption 9.
6. THE Template_Builder SHALL fill Reference Document Type and Reference Document Number from the `ref_doc_type` and `ref_doc_number` KDEs, and leave Reference Document Type2 and Reference Document Number2 empty.
7. THE Template_Builder SHALL fill the field name column of the Harvesting and Initial Packing Sheets from the `field_name` KDE.
8. WHILE writing a Transformation Sheet row, THE Template_Builder SHALL fill the incoming-food or the produced-food columns according to the row's Lot Role as defined in Assumption 4, listing the event's output TLCs joined by `; ` in the new-TLC column of `input` rows.
9. WHILE writing an Initial Packing Sheet row, THE Template_Builder SHALL fill the food-received or the packed-food columns according to the row's Lot Role as defined in Assumption 5.
10. THE Template_Builder SHALL fill the Extension Columns of each Template Row with the corresponding Sortable Row's Traceability Lot Code, Lot Role, Event Date/Time, Record Source Format and Extraction Confidence.
11. WHERE LOT ZERO holds no value for an FDA column, THE Template_Builder SHALL leave the cell empty, and THE Template_Builder SHALL write no placeholder text such as `N/A` in any cell.
12. THE Template_Builder SHALL write every cell as text.

### Requirement 4: FXT-R4 Dates

**User Story:** As an FDA reviewer, I want dates in the `mm/dd/yyyy` form the template asks for, so that they sort and read as expected.

#### Acceptance Criteria

1. THE Template_Builder SHALL write every FDA date column as an FDA Date, taken from the source defined in Assumption 7.
2. WHEN a date KDE value is a `YYYY-MM-DD` calendar date, THE Template_Builder SHALL convert the value to the FDA Date of the same calendar day.
3. IF a date KDE value is not a `YYYY-MM-DD` calendar date, THEN THE Template_Builder SHALL write the value as recorded, passed through the Neutraliser.
4. THE Template_Builder SHALL write `LOT ZERO Event Date/Time` as the event's ISO 8601 date-time with offset, unchanged.
5. FOR ALL `YYYY-MM-DD` calendar dates, converting to an FDA Date and parsing the FDA Date back SHALL produce the original date (round-trip property).

### Requirement 5: FXT-R5 Formula-injection safety

**User Story:** As a security reviewer, I want the template workbook to be as safe to open as the existing exports, so that a crafted record cannot run a formula.

#### Acceptance Criteria

1. THE Template_Builder SHALL pass every header cell, data cell and Introduction Sheet value through the Neutraliser before writing it (FX-R3.2).
2. FOR ALL generated cell values, a cell whose value starts with `=`, `+`, `-`, `@`, tab or carriage return SHALL be written with a leading single quote.

### Requirement 6: FXT-R6 Introduction Sheet

**User Story:** As a QA manager, I want a cover sheet stating what the file covers, so that I can hand it over without explaining it.

#### Acceptance Criteria

1. THE Template_Builder SHALL write on the Introduction Sheet the root TLC, trace direction, number of lots in scope, the scope description, the generation time as ISO 8601 with offset, the total row count, the row count of each CTE Sheet, a note on the template source and the differences from FDA's template, and the Disclaimer (FX-R3.1, FX-R7.1).
2. THE Template_Builder SHALL compute every row count on the Introduction Sheet from the rows written to the CTE Sheets.
3. THE Template_Builder SHALL state on the Introduction Sheet that the layout follows FDA's illustrative template (`fda.gov/media/179617`, June 2024), that FDA does not require the template, and that the Extension Columns are LOT ZERO additions.

### Requirement 7: FXT-R7 Export route

**User Story:** As a QA manager using the web app, I want to download the template workbook from the same endpoint as the other formats, so that it uses the same scope and timing.

#### Acceptance Criteria

1. WHEN the Export_Route receives `format=fda-template` with a valid TLC, THE Export_Route SHALL respond 200 with the FDA Template Workbook, content type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, and the attachment file name of Assumption 10.
2. WHEN the Export_Route returns an FDA Template Workbook, THE Export_Route SHALL set `X-Row-Count` to the total number of Template Rows and `X-Generation-Ms` to the measured generation time, as for the `csv` and `xlsx` formats (FX-R5.1).
3. THE Export_Route SHALL accept `format=fda-template` on both `GET` (seed only) and `POST` (seed merged with the session tenant), with the optional `from` and `to` range (FX-R3.3).
4. IF the TLC is not in the dataset, THEN THE Export_Route SHALL respond 404 with code `NOT_FOUND`, as for the other formats.
5. IF `format` is not one of `csv`, `xlsx`, `fda-template`, THEN THE Export_Route SHALL respond 400 with code `BAD_REQUEST`.
6. THE Export_Route SHALL apply the existing per-IP export rate limit to `fda-template` requests.
7. THE Export_Route SHALL return `csv` and `xlsx` responses unchanged by this feature.

### Requirement 8: FXT-R8 MCP tool

**User Story:** As an agent user, I want `export_fda_sheet` to produce the template workbook too, so that an agent can prepare either layout.

#### Acceptance Criteria

1. THE MCP_Tool SHALL accept `fda-template` as a value of its `format` input in addition to `csv` and `xlsx`.
2. WHEN the MCP_Tool is called with `format: 'fda-template'`, THE MCP_Tool SHALL return the row count, generation time, byte length, file name of Assumption 10 and preview in the existing `FdaSheetResult` shape, with `format` equal to `fda-template`.
3. WHERE an export base URL is configured, THE MCP_Tool SHALL return the download URL `<base>/api/export/fda?tlc=<TLC>&format=fda-template`.
4. THE MCP_Tool SHALL remain read-only (no message sending, no persistence).

### Requirement 9: FXT-R9 Download card

**User Story:** As a QA manager, I want a fourth download card for the FDA template, so that I can pick the layout the agency asked for.

#### Acceptance Criteria

1. WHEN the Exorcise_Panel finishes an export, THE Exorcise_Panel SHALL show four download cards in the `Export files` list: the three existing cards and a card labelled `FDA template · one tab per CTE (XLSX)`.
2. THE Exorcise_Panel SHALL request the FDA Template Workbook in parallel with the other three exports and show the row count from `X-Row-Count` and the file size on the new card.
3. THE Exorcise_Panel SHALL style the new card with the existing design tokens and card classes only, with no hardcoded colours.
4. WHILE the Exorcise_Panel is shown, THE Exorcise_Panel SHALL keep the Disclaimer visible (FX-R7.1).
5. THE Flow_A_Test SHALL expect four items in the `Export files` list.

### Requirement 10: FXT-R10 Tests

**User Story:** As a maintainer, I want the template export pinned by tests, so that it cannot drift from FDA's headers or from the sortable export.

#### Acceptance Criteria

1. THE test suite SHALL include a property test on `arbSupplyDag` datasets that checks FXT-R2.2 and FXT-R2.3, with a positive control that at least one generated case produced rows.
2. THE test suite SHALL include, for each CTE Sheet, a unit test that the header row equals that sheet's FDA Headers followed by the Extension Columns.
3. THE test suite SHALL include a unit test that no cell of a generated FDA Template Workbook contains `N/A` and that every non-empty FDA date column cell is an FDA Date.
4. THE test suite SHALL include a unit test that a cell value starting with `=` is written with a leading single quote.
5. THE test suite SHALL include route and MCP tool tests for the `fda-template` format.
6. THE implementation SHALL leave `fixtures/golden/` unchanged.

### Requirement 11: FXT-R11 Documentation

**User Story:** As a reader of the repository, I want the export documentation to describe both layouts, so that I know which file to send.

#### Acceptance Criteria

1. THE file `docs/FDA_EXPORT_COLUMNS.md` SHALL describe the single-sheet sortable export and the FDA Template Workbook, including the sheet list, the Extension Columns, the date format and the data-model gaps that leave FDA columns empty.
2. THE file `docs/FDA_EXPORT_COLUMNS.md` SHALL state that the column headings of the FDA Template Workbook are copied from `docs/reference/fda-sortable-spreadsheet-template.txt`.
