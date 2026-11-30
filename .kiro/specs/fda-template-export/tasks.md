# Implementation Plan: FDA Template Workbook export

## Overview

Implementation in TypeScript, following `design.md`. The line selection inside `buildRows` moves into `selectLines` first, with `buildRows` output and `fixtures/golden/` unchanged. Then the pure pieces (`fda-date.ts`, `template-headers.ts`, `template.ts`), then the XLSX writer, then the adapters (route, MCP tool, UI), then the docs. Every task is required. `fixtures/golden/` is hook-protected and must never be edited; if a golden test fails, fix the code, not the fixture.

## Tasks

- [x] 1. Extract the shared line selection (FXT-R2, FX-R1.1, FX-R2.1, FX-R2.2)
  - [x] 1.1 Create `packages/export/src/lookup.ts` with `lookup(trace, ds)` returning `product`, `location`, `source` (FXT-R2.1, FX-R1.1)
    - Move the product-name, location-by-id and GLN-then-id source lookups out of `buildRows` unchanged
    - Not exported from `index.ts`
    - _Requirements: 2.1, 3.2, 3.3_
  - [x] 1.2 Extract `selectLines` and `ListedLine` from `rows.ts`; make `buildRows` a map over it (FXT-R2.1, FXT-R10.6, FX-R1.1, FX-R2.1, FX-R2.2)
    - Sort lines by event time, CTE, TLC, event id, Lot Role, Unit of Measure (code-unit comparison), as `buildRows` sorts today
    - Keep the quantity summing loop over `e.lots` so sums are bit-identical
    - Move row cell code into a private `toFdaRow(line, ctx)` and reuse `lookup.ts`; keep `describe(l)` formatting
    - `buildRows` signature and output unchanged; do not touch `fixtures/golden/`
    - _Requirements: 2.1, 2.4, 2.5, 10.6_
  - [x] 1.3 Add `selectLines` unit test to `packages/export/src/rows.test.ts` and confirm the golden and existing row tests pass unedited (FXT-R2.1, FXT-R10.6, FX-R2.1)
    - On `sixCteDataset()`, `selectLines` lists the same lines as `buildRows`, in the same order, with the same summed quantities
    - Run `pnpm vitest run packages/export` and confirm `golden.test.ts`, `rows.test.ts`, `rows.pbt.test.ts` pass without edits
    - _Requirements: 2.1, 2.4, 10.6_

- [x] 2. Add FDA date conversion (FXT-R4)
  - [x] 2.1 Create `packages/export/src/fda-date.ts` with `toFdaDate`, `parseFdaDate`, `eventDay` (FXT-R4.1, FXT-R4.2, FXT-R4.3, FXT-R4.5)
    - Regex `^(\d{4})-(\d{2})-(\d{2})$` plus `Date.UTC` read-back calendar check; non-dates pass through unchanged; never throws
    - `parseFdaDate` returns `Result<string, { code: 'BAD_DATE'; message: string }>`
    - `eventDay` returns `eventTime.slice(0, 10)` with no time-zone conversion
    - _Requirements: 4.1, 4.2, 4.3, 4.5_
  - [x] 2.2 Write unit tests in `packages/export/src/fda-date.test.ts` (FXT-R4.2, FXT-R4.3)
    - `2026-11-20` → `11/20/2026`; `2026-02-29` passes through; `parseFdaDate('02/30/2026')` is `err`; `eventDay` keeps the written date of an offset time
    - _Requirements: 4.2, 4.3_
  - [x] 2.3 Write property test in `packages/export/src/fda-date.pbt.test.ts` (FXT-R4.2, FXT-R4.3, FXT-R4.5)
    - **Property 6: FDA Date round trip and passthrough**
    - Valid dates years 0001–9999 round-trip through `toFdaDate`/`parseFdaDate`; arbitrary non-dates and near misses (`2026-02-30`, `2026-13-01`, `2026-1-01`, `2026-01-01T00:00Z`) pass through unchanged; `numRuns: 100`
    - **Validates: Requirements 4.2, 4.3, 4.5**

- [x] 3. Add FDA template headers (FXT-R1, FXT-R10)
  - [x] 3.1 Create `packages/export/src/template-headers.ts` (FXT-R1.2, FXT-R3.11, FXT-R4.1)
    - `TEMPLATE_SHEET_NAMES`, `CteSheetName`, `CTE_SHEET`, `EXTENSION_COLUMNS`, `ColumnId` union, `FDA_COLUMNS` (id and full literal heading per sheet: Harvesting 25, Cooling 30, Initial Packing 47, Shipping 36, Receiving 36, Transformation 31), `TEMPLATE_HEADERS`, `DATE_COLUMNS`, `ROW_KEY_COLUMNS`, `EMPTY_COLUMNS`
    - Headings copied from `docs/reference/fda-sortable-spreadsheet-template.txt` as listed in design "Exact column headings", backslashes removed, whitespace collapsed
    - _Requirements: 1.1, 1.2, 3.11, 4.1_
  - [x] 3.2 Write per-tab header unit tests in `packages/export/src/template-headers.test.ts` (FXT-R1.2, FXT-R10.2)
    - For each CTE Sheet, parse the reference text (pages before the reversed duplicate, tab-name match excluding Sprouts/Exempt tabs, strip markers and backslashes, collapse whitespace) and assert: joined text equals the FDA headings joined by one space; `Enter your KDE` marker count equals the heading count; `TEMPLATE_HEADERS[sheet]` equals FDA headings then `EXTENSION_COLUMNS`
    - _Requirements: 1.2, 10.2_

- [x] 4. Build the template sheets (FXT-R2, FXT-R3, FXT-R4, FX-R2.1, FX-R2.2)
  - [x] 4.1 Create `packages/export/src/template.ts` with `buildTemplateSheets` and `TemplateSheet` (FXT-R1.1, FXT-R1.3, FXT-R2.1–FXT-R2.5, FXT-R3.1–FXT-R3.11, FXT-R4.1–FXT-R4.4, FX-R2.1, FX-R2.2)
    - Six sheets in `TEMPLATE_SHEET_NAMES` order (no Introduction); append one row per `selectLines` line to `CTE_SHEET[cteType]`
    - `LocationParts` from a location (name, `lat, lng`, city), unknown id as Business Name, absent id all empty
    - `tlcSource(e)` with the three branches of Assumption 9 and the event-location fallback for Initial Packing and Transformation only
    - Per-CTE field mapping from design "Field mapping per CTE", including Initial Packing and Transformation role splits and output TLCs joined by `; `
    - Dates through `toFdaDate`; extension cells from the line and event; missing cells `''`, never `N/A`
    - _Requirements: 1.1, 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 4.1, 4.2, 4.3, 4.4_
  - [x] 4.2 Write example tests in `packages/export/src/template.test.ts` (FXT-R3.1, FXT-R3.3, FXT-R3.4, FXT-R3.5, FXT-R3.7, FXT-R3.9)
    - On `sixCteDataset()` with lat/lng and city on one location and one unknown location id: hand-written expected cells for location parts, all three TLC Source branches, field name, Initial Packing input and output rows, Cooling farm from `harvest_location` GLN, unknown id as Business Name
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.7, 3.9_
  - [x] 4.3 Write conservation property test in `packages/export/src/template.pbt.test.ts` (FXT-R2.2, FXT-R2.3, FXT-R10.1, FX-R2.1, FX-R2.2)
    - **Property 1: Row conservation and order**
    - On `fc.oneof(arbSupplyDag, arbSupplyGraphWithRework)` with optional range (the `runCase` pattern of `rows.pbt.test.ts`): per-CTE Row Key sequences read via `ROW_KEY_COLUMNS` and Extension Columns equal those of `buildRows`; total rows equal; source format and confidence match
    - Positive controls: some case has rows; some case has a Transformation row; `numRuns: 100`
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 3.6, 3.10, 4.4, 10.1**
  - [x] 4.4 Add sheet-list and header property to `packages/export/src/template.pbt.test.ts` (FXT-R1.1, FXT-R1.2, FXT-R1.3)
    - **Property 2: Sheet list and header rows (pure half)**
    - Six sheets in order with `TEMPLATE_HEADERS` headers and every row of `headers.length` cells, including empty sheets
    - **Validates: Requirements 1.1, 1.2, 1.3**
  - [x] 4.5 Add no-made-up-values property to `packages/export/src/template.pbt.test.ts` (FXT-R3.2, FXT-R3.6, FXT-R3.11, FXT-R10.3)
    - **Property 3: No made-up values**
    - No cell contains `N/A`; every `EMPTY_COLUMNS` cell is empty; every non-empty product-name cell equals the lot's product name
    - **Validates: Requirements 3.2, 3.6, 3.11**
  - [x] 4.6 Add Transformation role-split property to `packages/export/src/template.pbt.test.ts` (FXT-R3.8)
    - **Property 4: Transformation rows split by role**
    - Input rows fill `in.*` and `out.tlc` with the event's distinct output TLCs joined by `; `; output/subject rows fill `out.*` and leave `in.*` empty
    - **Validates: Requirements 3.8**
  - [x] 4.7 Add date-column property to `packages/export/src/template.pbt.test.ts` (FXT-R4.1, FXT-R10.3)
    - **Property 5: Date columns are FDA Dates from the right source**
    - Every non-empty `DATE_COLUMNS` cell matches `^\d{2}/\d{2}/\d{4}$` and parses back to the CTE date KDE or `eventDay` of the Extension Column time
    - **Validates: Requirements 4.1**

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Write the workbook and export the API (FXT-R1, FXT-R3.12, FXT-R5, FXT-R6, FX-R3.1, FX-R3.2, FX-R7.1)
  - [x] 6.1 Create `packages/export/src/template-xlsx.ts` with `toTemplateXlsx`, `TemplateMeta`, `TemplateError`, `TEMPLATE_WORKBOOK_NOTE` (FXT-R1.1, FXT-R1.4, FXT-R1.5, FXT-R1.6, FXT-R3.12, FXT-R5.1, FXT-R6.1–FXT-R6.3, FX-R3.1, FX-R3.2, FX-R7.1)
    - Introduction sheet first: labels and values from design "Introduction Sheet", counts from `sheets[i].rows.length`, the 179617 note and `DISCLAIMER`
    - Each CTE Sheet: `views: [{ state: 'frozen', ySplit: 1 }]`, bold wrapped header row, every cell a `string` passed through `neutralise`, autofilter `A1` to last column and row `rows.length + 1`, column width 24
    - `writeBuffer` wrapped in try/catch returning `Result<Uint8Array<ArrayBuffer>, TemplateError>` with code `XLSX_WRITE`; no new dependency in `packages/export/package.json`
    - _Requirements: 1.1, 1.4, 1.5, 1.6, 3.12, 5.1, 6.1, 6.2, 6.3_
  - [x] 6.2 Export the new API from `packages/export/src/index.ts` (FXT-R1, FXT-R2.1)
    - `selectLines`, `ListedLine`, `buildTemplateSheets`, `TemplateSheet`, `toTemplateXlsx`, `TemplateMeta`, `TemplateError`, `TEMPLATE_WORKBOOK_NOTE`, `TEMPLATE_SHEET_NAMES`, `TEMPLATE_HEADERS`, `EXTENSION_COLUMNS`, `CTE_SHEET`, `DATE_COLUMNS`, `ROW_KEY_COLUMNS`, `EMPTY_COLUMNS`, `toFdaDate`, `parseFdaDate`, `eventDay`; existing exports unchanged
    - _Requirements: 1.1, 2.1_
  - [x] 6.3 Write unit tests in `packages/export/src/template-xlsx.test.ts` (FXT-R1.1, FXT-R1.4, FXT-R1.5, FXT-R3.12, FXT-R5.2, FXT-R6.1–FXT-R6.3, FXT-R10.3, FXT-R10.4, FX-R3.2)
    - Sheet order; row 1 frozen; autofilter ref on a sheet with rows and on an empty sheet; every cell `ValueType.String`
    - `=1+1` written as `'=1+1`; seed scenario 0412 has no `N/A` and FDA Dates in date columns
    - Introduction rows, counts equal to sheet rows, the 179617 note, the Disclaimer; `XLSX_WRITE` error when `writeBuffer` is stubbed to reject
    - _Requirements: 1.1, 1.4, 1.5, 3.12, 5.2, 6.1, 6.2, 6.3, 10.3, 10.4_
  - [x] 6.4 Write workbook header property test in `packages/export/src/template-xlsx.pbt.test.ts` (FXT-R1.1, FXT-R1.2, FXT-R1.3)
    - **Property 2: Sheet list and header rows (workbook half)**
    - Read bytes back with `ExcelJS.Workbook().xlsx.load`; sheet names equal `TEMPLATE_SHEET_NAMES`; row 1 of each CTE Sheet equals `headers.map(neutralise)`, including empty sheets; `numRuns: 100`
    - **Validates: Requirements 1.1, 1.2, 1.3**
  - [x] 6.5 Add neutralisation property to `packages/export/src/template-xlsx.pbt.test.ts` (FXT-R5.1, FXT-R5.2, FX-R3.2)
    - **Property 7: Every written cell is neutralised**
    - Prefix location names, `field_name`, `ref_doc_type`, `ref_doc_number` with one of `=`, `+`, `-`, `@`, tab, CR or nothing (keep `ref_doc_number` unique); every read-back cell equals `neutralise` of its source value and none starts with a formula prefix; positive control that a quote was needed
    - **Validates: Requirements 5.1, 5.2**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Wire the export route (FXT-R7, FX-R3.3, FX-R5.1)
  - [x] 8.1 Widen `fileName` kind in `apps/web/app/api/export/shared.ts` to `'fda' | 'fda-template' | 'epcis'` (FXT-R7.1)
    - _Requirements: 7.1_
  - [x] 8.2 Add `format=fda-template` to `apps/web/app/api/export/fda/route.ts` (FXT-R7.1–FXT-R7.7, FX-R3.3, FX-R5.1)
    - `z.enum(['csv', 'xlsx', 'fda-template'])`; GET error message `format csv|xlsx|fda-template`
    - Branch: `buildTemplateSheets` then `toTemplateXlsx` with `direction: 'both'`, lot count, scope and `generatedAt`; `!ok` → `jsonError(500, 'INTERNAL', message)`
    - XLSX content type, `fileName('fda-template', tlc, at, 'xlsx')`, `X-Row-Count` = sum of sheet rows, `X-Generation-Ms` from `t0`
    - CSV and XLSX branches, rate limit, `NOT_FOUND`, `from > to` and session merge unchanged
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_
  - [x] 8.3 Add route tests to `apps/web/app/api/export/fda/route.test.ts` (FXT-R7.1–FXT-R7.5, FXT-R10.5)
    - GET `format=fda-template`: 200, XLSX content type, `lotzero_fda-template_<TLC>_<stamp>.xlsx`, `X-Row-Count` equal to the CSV's and to data rows read back, `X-Generation-Ms` present
    - POST with a session receipt adds one row; `from`/`to` restrict rows; `format=pdf` 400 `BAD_REQUEST`; unknown TLC 404 `NOT_FOUND`; existing CSV/XLSX tests unchanged
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 10.5_

- [x] 9. Extend the MCP tool (FXT-R8)
  - [x] 9.1 Add `fda-template` to both `format` enums and the handler in `packages/mcp-server/src/index.ts` (FXT-R8.1–FXT-R8.4)
    - `FdaSheetResult.format` and `export_fda_sheet` `inputSchema.format`; description mentions the FDA template layout
    - Branch: `buildTemplateSheets` + `toTemplateXlsx`; error → `fail(message, { code })`; `rowCount` = sum of sheet rows; file name `lotzero_fda-template_<safe TLC>_<stamp>.xlsx`; `preview` = first five `buildRows`; URL with `format=fda-template`; annotations stay read-only
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 9.2 Add tests to `packages/mcp-server/src/export-tools.test.ts` (FXT-R8.1–FXT-R8.4, FXT-R10.5)
    - `format: 'fda-template'` result parses with `FdaSheetResult`; `rowCount` equals the CSV call's; file name pattern; URL ends `format=fda-template`; read-only annotations; invalid format rejected by the input schema
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 10.5_

- [x] 10. Add the fourth download card (FXT-R9, FX-R7.1)
  - [x] 10.1 Add `fda-template` to `ExportKind` in `apps/web/lib/ui/api.ts` (FXT-R9.2)
    - `exportFile` sends `format: 'fda-template'`; fallback file name uses `.xlsx`
    - _Requirements: 9.2_
  - [x] 10.2 Add the fourth card to `apps/web/components/seance/ExorcisePanel.tsx` and update the `apps/web/lib/ui/clock.ts` comment (FXT-R9.1–FXT-R9.4, FX-R7.1)
    - `KINDS` entry `{ kind: 'fda-template', title: 'FDA template · one tab per CTE (XLSX)', unit: 'row' }` after `xlsx`; download label `FDA template XLSX`
    - Busy text `Generating the CSV, XLSX, FDA template and EPCIS files…`; comments "three" → "four" / "export files"
    - Existing card and button classes only, no colour literals; `<Disclaimer>` kept
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
  - [x] 10.3 Update `apps/web/e2e/flow-a.spec.ts` to expect four `Export files` items (FXT-R9.5)
    - `toHaveCount(3)` → `toHaveCount(4)`; assert the new card title is present; CSV checks unchanged
    - _Requirements: 9.1, 9.5_

- [x] 11. Document both layouts in `docs/FDA_EXPORT_COLUMNS.md` (FXT-R11, FX-R3.1)
  - Add section "FDA Template Workbook (one tab per CTE)": sheet list, Extension Columns, `mm/dd/yyyy` dates, per-CTE fill rules, data-model gaps, file name, headings copied from `docs/reference/fda-sortable-spreadsheet-template.txt`
  - Replace the status paragraph's "upgrade path" sentence with a pointer to the new section
  - _Requirements: 11.1, 11.2_

- [x] 12. Final verification - run the full checks (FXT-R10, FXT-R10.6, FX-R1, FX-R2, FX-R3)
  - Run `pnpm vitest run`, `pnpm exec tsc -p tsconfig.json` and `pnpm --filter @lotzero/web typecheck`; fix any failure in code, never in `fixtures/golden/`
  - Confirm `fixtures/golden/` has no changes and `packages/export/package.json` has no new dependency
  - No git commit or push, no deploys
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

## Notes

- All tasks are required; none are optional.
- Task titles cite FXT- IDs and the FX- IDs they preserve or extend.
- `fixtures/golden/` is hook-protected; `buildRows` output must stay byte-identical after task 1.2.
- Property tests use fast-check with `numRuns: 100` and the tag comment `// Feature: fda-template-export, Property <n>: <title>`.
- The e2e spec (task 10.3) is not run by the final verification commands; run `pnpm test:e2e` manually if needed.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "3.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "2.3", "3.2"] },
    { "id": 2, "tasks": ["1.3", "4.1"] },
    { "id": 3, "tasks": ["4.2", "4.3"] },
    { "id": 4, "tasks": ["4.4"] },
    { "id": 5, "tasks": ["4.5"] },
    { "id": 6, "tasks": ["4.6"] },
    { "id": 7, "tasks": ["4.7"] },
    { "id": 8, "tasks": ["5"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2", "6.3", "6.4"] },
    { "id": 11, "tasks": ["6.5"] },
    { "id": 12, "tasks": ["7"] },
    { "id": 13, "tasks": ["8.1", "9.1", "10.1", "11"] },
    { "id": 14, "tasks": ["8.2", "9.2", "10.2"] },
    { "id": 15, "tasks": ["8.3", "10.3"] },
    { "id": 16, "tasks": ["12"] }
  ]
}
```
