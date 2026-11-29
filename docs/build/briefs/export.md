# Brief — worker `export`: FDA sortable spreadsheet, EPCIS 2.0, scope shrink

Read `docs/build/CONTRACT.md` first (binding, including "Route contracts"). Specs: `.kiro/specs/fda-export/*`
(FX-1 … FX-9; FX-10 MCP belongs to the crew worker; FX-11 below), `docs/FDA_EXPORT_COLUMNS.md`,
`docs/PBT_PLAN.md` properties 6, 7, 8, `.kiro/steering/fsma204-glossary.md` (EPCIS mapping table).

You own `packages/export/**`, `apps/web/app/api/export/**`, `apps/web/app/api/scope/**`,
`fixtures/golden/scenario-0412.csv`. Replace the stub `packages/export/src/index.ts`, keeping its exported
names and signatures (the crew worker and UI code against them); you may add exports. `@lotzero/seed`,
`@lotzero/trace` (including `@lotzero/trace/testing` arbitraries `arbSupplyDag`, `arbSupplyGraphWithRework`)
are implemented — read their code before using them; do not edit them. If an arbitrary is missing something
you need, build a local generator on top of it in your package and say so.

## Package (`packages/export`) — pure, bytes in memory

- `rows.ts`: `COLUMNS` — the 17 columns of `docs/FDA_EXPORT_COLUMNS.md` in order, one array used by both CSV
  and XLSX; `FdaRow` typed with one field per column; `buildRows(trace, ds, range?)` = exactly one row per
  (event, TLC) pair where the TLC is in the trace's `lots` (FX-R1.1), columns populated per the doc (location
  descriptions = name + GLN; KDE-derived cells empty where not applicable, never "N/A"), sorted by event time,
  then CTE, then TLC (FX-R2.1), no duplicates (FX-R2.2), optional `{ from, to }` date-range filter (FX-R3.3).
- `sanitize.ts`: `neutralise(cell)` prefixes `'` to cells starting with `=`, `+`, `-`, `@` (also tab/CR, per
  OWASP CSV-injection guidance) — FX-R3.2. Negative quantities cannot occur (schema), but apply it to every
  string cell.
- `csv.ts`: `toCsv(rows)` UTF-8, RFC 4180 quoting, CRLF line ends, header row from `COLUMNS`.
- `xlsx.ts`: `toXlsx(rows, meta)` with exceljs: sheet "FDA Sortable Spreadsheet" with frozen header row and
  autofilter, ISO dates as text with offset, a second sheet "README" with scope (root TLC, direction, lot
  count), generation time, row count, the column-template note and the disclaimer "Demonstration software
  with synthetic data. Not legal or regulatory advice." (FX-R3.1, FX-R7). Return `Uint8Array`.
- `epcis.ts`: `toEpcis(events, ds)` → `EPCISDocument` JSON-LD with the GS1 EPCIS 2.0 `@context`
  (`https://ref.gs1.org/standards/epcis/epcis-context.jsonld`) plus a `lotzero:` extension namespace; CTE →
  `ObjectEvent` (action ADD for harvest/initial_pack, OBSERVE otherwise) with `bizStep` per the glossary
  (`commissioning`, `storing`, `shipping`, `receiving`) and `quantityList`; `transform` →
  `TransformationEvent` with `inputQuantityList`/`outputQuantityList`; lots as class-level LGTIN-style URNs
  from GTIN + TLC (fallback private URN from tenant + TLC); locations as SGLN-style URNs from GLN (fallback
  private); `eventTime` + `eventTimeZoneOffset`; `sourceFormat`, `confidence`, `rawRef`, KDE map, ids and
  anything else without an EPCIS home in `lotzero:` fields so the round-trip is lossless (FX-R4.2).
  `fromEpcis(doc)` → `Result<CanonicalEvent[], …>` (Zod-validate the input shape; never throw).
- `scope.ts`: `scopeShrink(g, tlc, windowDays = 3)` per the design: lot level = forward(t) → finished lots F
  → stores that received any lot in F (store = location type `store`, via `receive` events or ship-to of ship
  events), pounds = the pounds of F received at stores; SKU level = all finished lots with sku ∈ skus(F) and
  production (transform output) date within ±windowDays of any production date of F → stores and pounds the
  same way. `shrinkPct` = (1 − lot.lbs / sku.lbs) × 100 (0 when sku.lbs is 0). If t itself is finished, F
  includes t. Unknown TLC → `err NOT_FOUND`. Return the core `ScopeResult` (validate in tests).
- Tests: unit row shape per CTE (all six), injection cases (`=SUM(1)`, `+1`, `-2`, `@x`), CSV quoting (comma,
  quote, newline), XLSX opens with exceljs and has both sheets, frozen header and autofilter; date-range filter;
  EPCIS mapping per CTE. Property tests `*.pbt.test.ts`: 6 export completeness (row count = distinct (event,
  TLC) pairs in scope, no duplicates, sorted) on `arbSupplyDag`-based datasets; 7 EPCIS round-trip
  `fromEpcis(toEpcis(e))` deep-equals `e` on arbitrary canonical events (write `arbCanonicalEvent` with
  awkward TLCs, offsets other than Z, empty and non-empty KDEs); 8 scope monotonicity (lot-level store set ⊆
  SKU-level store set, lot lbs ≤ SKU lbs).
- FX-9 golden: generate `fixtures/golden/scenario-0412.csv` once from `generateSeed(412)` (trace `both` of
  TLC-ROM-0412) and add a snapshot test comparing a fresh export to it.
- FX-11: compare `docs/FDA_EXPORT_COLUMNS.md` with FDA's published "electronic sortable spreadsheet" template
  for the Food Traceability Rule (search the FDA website; record the URL, its date or version, and any column
  name differences) in your report. Do not edit docs; propose the doc change in the report.

## Routes (FX-8) — see the route-contract table

`/api/export/fda` (GET + POST), `/api/export/epcis` (GET + POST), `/api/scope` (GET + POST). Validate inputs
(TLC with core `Tlc`, `format` enum, dates `YYYY-MM-DD`, `windowDays` 0–30); `loadDataset(session)`; run the
engine trace (`trace(g, tlc, 'both')`) — the engine decides scope; time generation with `performance.now()`
and return `X-Row-Count` / `X-Event-Count` and `X-Generation-Ms` plus `Access-Control-Expose-Headers`,
`Content-Disposition` with the filename pattern from the doc, `Cache-Control: no-store`. 404 `NOT_FOUND`
for unknown TLCs. Rate limit 30/min on exports, 120/min on scope. Route tests calling the handlers directly
(CSV body parses and row count equals `X-Row-Count`; XLSX bytes start with `PK`; EPCIS parses as JSON with the
context; scope matches the core schema; 404; POST with a session that adds a downstream receive increases the
lot-level store count).

When done: `pnpm vitest run packages/export apps/web/app/api/export apps/web/app/api/scope`, `pnpm exec tsc -p
tsconfig.json`, tick FX-1 … FX-9 (and FX-11 if done) in `.kiro/specs/fda-export/tasks.md`, report per the
contract including the scenario's measured row count, scope numbers and PBT findings.
