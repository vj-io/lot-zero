# Implementation Plan: Recall Action Pack (per-location Hold Lists)

## Overview

TypeScript throughout, following the design. Build order follows the dependency direction: Zod schemas in `packages/core`, then the pure builder and renderers in `packages/export`, then the `/api/export/holds` route, the `hold_lists` MCP tool, the web client, the Exorcise card, the "Who pulls what" table, docs and e2e tests. Every task is required; tests are not optional in this plan.

Constraints for every task: use only dependencies already declared in the workspace (RA-R10.1); never edit `fixtures/golden/` (RA-R10.2); synthetic data only (RA-R10.4); no `git commit`, no `git push`, no deploys.

## Tasks

- [x] 1. Hold List schemas in core (RA-R2.1, RA-R2.6, RA-R5.3, TE-R2)
  - [x] 1.1 Add `HoldLine`, `HoldTotals`, `HoldList`, `HoldListsResponse` Zod schemas and inferred types (RA-R2.1, RA-R2.4, RA-R2.6, RA-R5.3)
    - Add to `packages/core/src/api.ts` next to `TraceResult` and `ScopeResult`, exactly as in design "Data Models" (`lb` nullable, `via` enum, `eventIds` min 1, `note` optional)
    - Confirm they are re-exported through `packages/core/src/index.ts`
    - _Requirements: 2.1, 2.4, 2.6, 5.3_
  - [x] 1.2 Unit tests for the Hold List schemas (RA-R2.4, RA-R5.3)
    - In `packages/core/src/api.test.ts` (or the existing api test file): a valid list parses; `lb: null` parses; negative quantity, empty `eventIds` and type `farm` are rejected
    - _Requirements: 2.4, 5.3, 10.3_

- [x] 2. Shared CSV line function (RA-R3.4, RA-R3.5, FX-R1, FX-R3.2)
  - [x] 2.1 Export the private line function of `packages/export/src/csv.ts` as `csvLine(cells)` (RA-R3.4, RA-R3.5, FX-R3.2)
    - `toCsv` calls `csvLine`; output stays byte-identical; do not add `csvLine` to `index.ts`
    - _Requirements: 3.4, 3.5, 10.2_
  - [x] 2.2 Unit test for `csvLine` (RA-R3.4, RA-R3.5, FX-R3.2)
    - In `packages/export/src/csv.test.ts`: quoting of `,` `"` CR LF, doubled quotes, CRLF ending, `=1+1` → `'=1+1`; existing `golden.test.ts` must still pass unchanged
    - _Requirements: 3.4, 3.5, 10.2_

- [x] 3. holdLists scope and conservation (RA-R1, RA-R2, TE-R2, FX-R6)
  - [x] 3.1 Implement `holdLists(trace, ds)`, `HOLD_HEADING`, `NO_RECEIPT_NOTE` in `packages/export/src/holds.ts` (RA-R1.1–1.7, RA-R2.1–2.7, TE-R2, FX-R6)
    - Follow design algorithm steps 1–8: listable lots from `trace.lots` (root/forward); Hold Locations from `trace.locations` (root/forward, dc/store, de-duplicated); one pass over `ds.events` collecting receive and ship candidates; receive-else-ship per (location, TLC); group by `uom`; `lb` via `roundLb` or `null`; earliest `receivedAt`; distinct `shipFrom` (name via `lookup`, else id), `refDocType`, `refDocNumber` joined by `; `; product via `lookup`; totals from own lines; empty list with `NO_RECEIPT_NOTE`; ordering by `TYPE_RANK`, name, id and lines by time, TLC, uom using `cmp`
    - Pure, no module state, never throws on a valid `Dataset`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 10.3_
  - [x] 3.2 Write test generator `arbHoldDataset` and naive reference `refHolds` (RA-R9.1, RA-R2.2, FX-R6)
    - Test-only helpers in `packages/export/src/holds.testing.ts` (imported only by tests; not exported from `index.ts`); wrap `fc.oneof(arbSupplyDag, arbSupplyGraphWithRework)` with mutations: retype some processors to `dc`, drop some `receive` events, re-unit some lines to `CA`, delete some `quantityLb`; do not change `@lotzero/trace/testing`
    - `refHolds` recomputes Assumptions 1–7 with plain loops, independent of `holds.ts`
    - _Requirements: 9.1, 10.4_
  - [x] 3.3 Property test: scope is exactly the affected DCs and stores, once each (RA-R1.1–1.4, TE-R2)
    - **Property 1: Hold List scope is exactly the affected DCs and stores, once each**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
    - In `packages/export/src/holds.pbt.test.ts`, `numRuns: 100`, tag `// Feature: recall-action-pack, Property 1: …`, test name cites `RA-R1.3`/`RA-R1.4`
  - [x] 3.4 Property test: lines cover exactly the listable lots with a counted event (RA-R1.5, RA-R1.6, RA-R2.3, FX-R6)
    - **Property 2: Lines cover exactly the listable lots with a counted event**
    - **Validates: Requirements 1.5, 1.6, 2.3**
    - Positive controls: at least one Hold Line and at least one empty Hold List across the run
  - [x] 3.5 Property test: line content matches the naive model (RA-R2.1, RA-R2.2, RA-R2.4, FX-R6)
    - **Property 3: Line content matches the naive model**
    - **Validates: Requirements 2.1, 2.2, 2.4**
    - Positive controls: at least one `lb: null` line, one ship-counted line and one multi-unit list
  - [x] 3.6 Property test: deterministic ordering (RA-R1.7, RA-R2.7)
    - **Property 4: Deterministic ordering**
    - **Validates: Requirements 1.7, 2.7**
  - [x] 3.7 Property test: totals are the fold of the list's own lines (RA-R2.6)
    - **Property 5: Totals are the fold of the list's own lines**
    - **Validates: Requirements 2.6**
  - [x] 3.8 Unit tests for `holdLists` including scenario TLC-ROM-0412 (RA-R9.3, RA-R1, RA-R2, TE-R2, FX-R6)
    - In `packages/export/src/holds.test.ts`: hand-written expectations on `sixCteDataset()` with `plant` retyped to `dc` and two added stores; ship-only path with an unknown `fromLocationId` shown as the id (RA-R2.5); a mixed-unit list; an empty list with `NO_RECEIPT_NOTE`
    - Seed 412, `trace(g, 'TLC-ROM-0412', 'both')`: 27 Hold Lists; `Northgate DC`, `Southmere DC` first; 25 store lists sorted by name; store count === `scopeShrink(g, 'TLC-ROM-0412').lotLevel.stores` and summed store pounds === `.lbs`
    - _Requirements: 1.6, 1.7, 2.5, 9.3_

- [x] 4. Hold Lists CSV renderer (RA-R3, FX-R1, FX-R3.2)
  - [x] 4.1 Implement `HOLD_COLUMNS`, `holdRows`, `toHoldListsCsv` in `packages/export/src/holds-csv.ts` (RA-R3.1–3.7, FX-R1, FX-R3.2)
    - Column list and field formatting as in design; one location-only row per empty list; `Pounds` `''` when `lb === null`; no `N/A`; rows written with `csvLine`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 10.3_
  - [x] 4.2 Property test: CSV round-trips to the neutralised rows (RA-R3.6, FX-R3.2)
    - **Property 6: CSV round-trips to the neutralised rows**
    - **Validates: Requirements 3.1, 3.3, 3.4, 3.5, 3.6, 3.7**
    - In `packages/export/src/holds-csv.pbt.test.ts`, read back with `parseCsv`; generator prefixes text values with `=`, `+`, `-`, `@`, tab, CR or nothing; positive control: at least one neutralised cell
  - [x] 4.3 Unit tests for the CSV renderer (RA-R9.4, RA-R3.2, RA-R3.3, FX-R3.2)
    - In `packages/export/src/holds-csv.test.ts`: `HOLD_COLUMNS` value; a field `=1+1` written `'=1+1`; empty-list row has lot columns empty; CRLF line endings
    - _Requirements: 3.2, 3.3, 3.5, 9.4_

- [x] 5. Printable HTML renderer (RA-R4, FX-R7.1)
  - [x] 5.1 Implement `escapeHtml`, `toHoldListsHtml`, `HoldHtmlMeta` in `packages/export/src/holds-html.ts` (RA-R4.1–4.13, FX-R7.1)
    - Document shape and `PRINT_CSS` as in design; every dataset/trace value through `escapeHtml` as element text only; `DISCLAIMER` imported from `xlsx.ts`; one section per list; empty-lists document without a Hold Heading; no script, link, `src=`, `url(`, `@import`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 10.3_
  - [x] 5.2 Property test: one well-formed section per Hold List (RA-R4.2, RA-R4.13)
    - **Property 7: HTML has one well-formed section per Hold List**
    - **Validates: Requirements 4.2, 4.4, 4.5, 4.6, 4.8, 4.13**
    - In `packages/export/src/holds-html.pbt.test.ts`
  - [x] 5.3 Property test: every dataset value escaped, no markup injected (RA-R4.11, RA-R4.12)
    - **Property 8: Every dataset value in the HTML is escaped, no markup injected**
    - **Validates: Requirements 4.9, 4.11, 4.12**
    - Hostile generators with `& < > " '`, `<script>`, `</section>`, `onclick=`, `src=`
  - [x] 5.4 Unit tests for the HTML renderer (RA-R9.4, RA-R4.1, RA-R4.3, RA-R4.7, RA-R4.10, FX-R7.1)
    - In `packages/export/src/holds-html.test.ts`: contains `HOLD_HEADING`, Disclaimer, `break-after: page`, `page-break-after: always`, `display: table-header-group`, `lang="en"`, charset, title with root TLC, generation time; no `<script`, `<link`, ` src=`; `escapeHtml` emits none of `< > " '` and unescaping returns the input (fast-check)
    - _Requirements: 4.1, 4.3, 4.7, 4.9, 4.10, 9.4_

- [x] 6. Export package wiring (RA-R10.3)
  - Add the `holds`, `holds-csv` and `holds-html` exports to `packages/export/src/index.ts` as in design
  - _Requirements: 10.3_

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `pnpm vitest run packages/core packages/export`; ensure all tests pass and `fixtures/golden/` is unchanged, ask the user if questions arise.

- [x] 8. Holds route (RA-R5, TE-R1, TE-R2, FX-R7)
  - [x] 8.1 Add `'holds'` to the `fileName` kind union and add `countHeaders` in `apps/web/app/api/export/shared.ts` (RA-R5.4, RA-R5.10)
    - `fileHeaders` calls `countHeaders` then adds `Content-Type` and `Content-Disposition`; existing responses keep the same headers
    - _Requirements: 5.4, 5.10_
  - [x] 8.2 Implement `GET`/`POST /api/export/holds` in `apps/web/app/api/export/holds/route.ts` (RA-R5.1–5.10, TE-R1, TE-R2)
    - `runtime = 'nodejs'`; `rateLimit(req, 'export', 30)` first; Zod `Params` (`tlc`, `format` csv|html|json, default csv) and `WithSession.extend`; `trace(graph, tlc, 'both')` → `holdLists` → render; 404 `NOT_FOUND`, 400 `BAD_REQUEST`; `X-Location-Count`, `X-Generation-Ms`, `Cache-Control: no-store`; `format=json` self-checked with `HoldListsResponse.parse`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10_
  - [x] 8.3 Route tests (RA-R9.5, RA-R5, TE-R2)
    - In `apps/web/app/api/export/holds/route.test.ts`: each format 200 with content type, attachment name `lotzero_holds_<TLC>_<stamp>.<ext>` and exposed X- headers; `format=json` lists equal `holdLists(trace(g, tlc, 'both'), ds)`; POST with a session receipt adds a store line; `format=pdf` and a control-character TLC → 400; unknown TLC → 404; shared `export` bucket (exhaust on `/api/export/fda`, then holds → 429); `Cache-Control: no-store`
    - Confirm the existing fda and epcis route tests still pass (RA-R9.8)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 9.5, 9.8_

- [x] 9. hold_lists MCP tool (RA-R6, TE-R2)
  - [x] 9.1 Register `hold_lists` in `packages/mcp-server/src/index.ts` (RA-R6.1–6.6)
    - Add to `TOOL_NAMES` (8 names); `HoldListsResult` output schema; input `{ tlc: Tlc, format: z.enum(['csv','html']) }`; read-only annotations; handler traces `both`, builds, renders, returns `byteLength`, `fileName`, optional `url('/api/export/holds', { tlc, format })`, `preview` of the first 5 lists; `fail(message, { code })` on trace error; sends and stores nothing
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - [x] 9.2 MCP tool tests (RA-R9.5, RA-R6)
    - In `packages/mcp-server/src/export-tools.test.ts`: both formats parse with `HoldListsResult`; `locationCount` 27 for `TLC-ROM-0412`; `preview` length 5 in `holdLists` order; URL carries `format` when a base URL is set; read-only annotations; unknown TLC → `isError` with `NOT_FOUND`; invalid format rejected
    - In `packages/mcp-server/src/server.test.ts`: retitle "seven tools" to "eight tools"
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 9.5_

- [x] 10. Tool count docs to 8 tools (RA-R6.7)
  - `apps/web/app/kiro/page.tsx`: add `['hold_lists', 'per-store hold lists for every affected DC and store, as CSV or a printable HTML pack']` to `TOOLS`; "the same seven tools" → "the same eight tools"
  - `README.md`: `lotzero-mcp (7 tools)` → `(8 tools)`, "seven tools" → "eight tools", add `hold_lists` to the tool list
  - Leave other `docs/` files and `apps/web/lib/crew/tools.ts` unchanged (Assumption 14)
  - _Requirements: 6.7_

- [x] 11. Checkpoint - Ensure all tests pass
  - Run `pnpm vitest run`; ensure all tests pass, ask the user if questions arise.

- [x] 12. Web client for hold lists (RA-R5, RA-R7.2, RA-R8.1) (evidence: docs/kiro-evidence/23-fda-auditor-spec-close.md — the auditor confirmed everything except RA-R5.9, 30 vs the shipped 60 a minute; the requirement and design now state 60, test `RA-R5.9: shares the export bucket …` covers it)
  - [x] 12.1 Extend `apps/web/lib/ui/api.ts` (RA-R7.2, RA-R7.3, RA-R8.1)
    - `ExportKind` gains `'holds-csv' | 'holds-html'`; `exportFile` routes them to `/api/export/holds` with `format` csv/html (POST with session when it has rows, else GET), count from `x-location-count`, fallback name `lotzero_holds_<tlc>.<ext>`
    - Add `getHoldLists(tlc, session)` validated with `HoldListsResponse`
    - _Requirements: 7.2, 7.3, 8.1_
  - [x] 12.2 Unit tests for the client additions (RA-R7.3, RA-R8.1)
    - In the existing `apps/web/lib/ui/api` test file (create `api.test.ts` beside it if none): mocked `fetch` checks URL, method and `format` for both kinds, count header parsing, filename fallback, and `getHoldLists` rejecting an invalid body
    - _Requirements: 7.3, 8.1_

- [x] 13. Exorcise panel hold lists card (RA-R7, FX-R7.1) (evidence: docs/kiro-evidence/23-fda-auditor-spec-close.md)
  - [x] 13.1 Add the hold lists card to `apps/web/components/seance/ExorcisePanel.tsx` (RA-R7.1–7.6, FX-R7.1)
    - `HOLD_KINDS`, `HOLD_TITLE = 'Hold lists · per store (CSV + printable)'`; `Promise.all` over six kinds; failures named `${HOLD_TITLE} (CSV|printable): …` in the existing list; retry reruns all six; clock freezes at max `generationMs`; fifth `<li>` with `{n} locations · generated in {ms}` and links `Download hold lists CSV` (`data-export="holds-csv"`) and `Download printable hold lists` (`data-export="holds-html"`); existing card classes and tokens only; updated busy line; `<Disclaimer />` kept
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 14. Who pulls what table (RA-R8) (evidence: docs/kiro-evidence/23-fda-auditor-spec-close.md)
  - [x] 14.1 Create `apps/web/components/seance/PullTable.tsx` (RA-R8.1–8.6)
    - Loading, error (`role="alert"` + `Retry the pull list`), empty and table states as in design; wrapper `role="region"`, `aria-labelledby="pull-caption"`, `tabIndex={0}`; caption `Who pulls what`; `th scope="col"` Location, Type, Lots, Pounds; lot codes and pounds in `mono`, selectable; "pounds incomplete" text label; tokens only
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_
  - [x] 14.2 Wire `PullTable` into `apps/web/components/seance/Workspace.tsx` (RA-R8.1)
    - `useApi(traceKey, () => getHoldLists(tlc, getSession()))`; `<section aria-label="Who pulls what">` after the map/table block in both wide and tabbed layouts, before `GhostCrewPanel`
    - _Requirements: 8.1_

- [x] 15. Playwright flow A and axe in both themes (RA-R9.6, RA-R9.7, RA-R9.8) (evidence: apps/web/e2e/a11y.spec.ts)
  - [x] 15.1 Update `apps/web/e2e/flow-a.spec.ts` (RA-R9.6, RA-R9.8, RA-R7.1)
    - Expect 5 `Export files` items including `Hold lists · per store (CSV + printable)`; download `Download printable hold lists` and assert the file contains the Hold Heading; keep CSV, XLSX, FDA template and EPCIS checks unchanged
    - _Requirements: 7.1, 9.6, 9.8_
  - [x] 15.2 Add a workspace case to `apps/web/e2e/a11y.spec.ts` (RA-R9.7, RA-R8.2, RA-R7.5, RA-R8.6)
    - Load a trace, wait for the `Who pulls what` table, run the Exorcise export until the hold lists card shows, then run axe in both haunted and Lights On themes; no serious or critical violations
    - _Requirements: 7.5, 8.2, 8.6, 9.7_

- [x] 16. Final verification (RA-R9, RA-R10) (evidence: docs/kiro-evidence/19-spec-reconcile.md)
  - Run `pnpm vitest run`, `pnpm exec tsc -p tsconfig.json`, `pnpm --filter @lotzero/web typecheck` and `pnpm --filter @lotzero/web lint`; fix any failure
  - Confirm no new entries in any `package.json` dependencies (RA-R10.1) and `git status` shows no change under `fixtures/golden/` (RA-R10.2)
  - Do not commit, push or deploy; ask the user if questions arise
  - _Requirements: 9.8, 10.1, 10.2, 10.3, 10.4_

## Notes

- Every task is required, including every test task; none is marked optional.
- Test names and the PBT tag comments cite RA- IDs; property tests use `numRuns: 100` explicitly.
- Playwright tests (task 15) need a browser and dev server; the user runs `pnpm test:e2e` manually if the agent environment cannot start one.
- `fixtures/golden/` is protected: if `golden.test.ts` fails after task 2.1, fix `csv.ts`, never the fixture.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "3.1"] },
    { "id": 2, "tasks": ["3.2", "4.1", "5.1"] },
    { "id": 3, "tasks": ["3.3", "4.2", "5.2"] },
    { "id": 4, "tasks": ["3.4", "4.3", "5.3"] },
    { "id": 5, "tasks": ["3.5", "5.4", "6"] },
    { "id": 6, "tasks": ["3.6"] },
    { "id": 7, "tasks": ["3.7"] },
    { "id": 8, "tasks": ["3.8"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["8.1", "9.1", "10"] },
    { "id": 11, "tasks": ["8.2", "9.2"] },
    { "id": 12, "tasks": ["8.3"] },
    { "id": 13, "tasks": ["11"] },
    { "id": 14, "tasks": ["12.1"] },
    { "id": 15, "tasks": ["12.2", "13.1", "14.1"] },
    { "id": 16, "tasks": ["14.2"] },
    { "id": 17, "tasks": ["15.1", "15.2"] },
    { "id": 18, "tasks": ["16"] }
  ]
}
```
