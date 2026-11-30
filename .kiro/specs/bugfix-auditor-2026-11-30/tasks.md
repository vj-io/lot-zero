# Implementation Plan

Bugfix plan for the fda-auditor findings of 2026-11-30 (`docs/kiro-evidence/01-fda-auditor-findings.md`). Requirements: `requirements.md` (used in place of `bugfix.md`). Design: `design.md`.

Constraints that apply to every task:

- Never edit, regenerate or bypass anything under `fixtures/golden/`, and never work around the `guard-golden-fixtures` hook (no skipped test, no alternative fixture path). A human applies the golden CSV change described in `golden-change.md` (task 4).
- Never weaken a property test. PBT 6 may only become a superset (requirements 3.11).
- No new dependencies. `packages/*` stay pure, return `Result` where they can fail, no `any`, no non-null assertions outside tests.
- No git commit, no git push, no deploy.
- Test names carry the BFA ID and the original ID, e.g. `BFA-R1 / FX-R1.1: …`.
- Every task is required. None is optional.

- [x] 1. Write bug condition exploration tests (BEFORE the fix) (BFA-R1..R6 · FX-R1.1, TE-R3.1)
  - **Property 1: Bug Condition** - Six auditor defects reproduce on the unfixed code
  - **CRITICAL**: These tests MUST FAIL on the unfixed code. Failure confirms each bug exists.
  - **DO NOT fix the tests or the code when they fail.** The tests encode the expected behavior and validate the fix in task 3.13.
  - **Scoped PBT Approach**: the bugs are deterministic, so each test is scoped to the concrete counterexample from `design.md` → Examples (seed 412 for R1, R4, R5; hand-built datasets for R2, R3, R6)
  - BFA-R1 test in `packages/export/src/rows.test.ts`: `buildRows(trace(buildGraph(generateSeed(412)), 'TLC-ROM-0412', 'both'), ds)` contains `input` rows TLC-GRL-8268 380 LB and TLC-CAR-2506 160 LB on `BR-HC-20261124-02` (`ev-04274`), TLC-GRL-0990 340 LB and TLC-CAR-7073 160 LB on `BR-HC-20261125-02` (`ev-04475`), products "Green leaf lettuce" / "Shredded carrot", column 11 empty, 82 rows in total. isBugCondition_R1: transform in scope with an input line whose TLC is not in `t.lots`. Expected failure: 78 rows.
  - BFA-R2 test in `packages/export/src/rows.test.ts` (hand-built): one transform lists TLC `a` as input 10 LB and as output 4 CA. Expect two rows, `input` 10 LB then `output` 4 CA. isBugCondition_R2: one in-trace TLC with more than one distinct (role, unit) in an event. Expected failure: one `input/output` row, Quantity 10, the 4 CA dropped.
  - BFA-R3 test in `packages/trace/src/trace.test.ts` (hand-built): transform with input `a` 100 lb and output `b` 5 CA without `quantityLb`. Expect `status: 'unknown'`, `unknownLbTlcs: ['b']`, `flagged: false`, and exactly one `mass_balance_unknown` gap naming the event, its location and `b`. isBugCondition_R3: transform with a pounds-less line. Expected failure: `{ inputLb: 100, outputLb: 0, flagged: false }` and no gap.
  - BFA-R4 test in `packages/trace/src/trace.test.ts`: `dataGaps(generateSeed(412))` contains exactly one `missing_cte` gap with `tlc` TLC-ROM-0412, `eventId` `ev-04243`, Coldharbour Cooling's location id, `partnerId` `tp-coldharbour-cooling`, and a message naming `cool` and the location. isBugCondition_R4: receive at a `cooler` with no `cool` event there listing the lot. Expected failure: no such gap.
  - BFA-R5 test in `packages/trace/src/trace.test.ts`: in the seed 412 trace of TLC-ROM-0412, Hollow Creek Plant 1 has `quantityLb` 9,024, `inputLb` 4,200, `outputLb` 4,824, and its `MapNode` carries the same `inputLb`/`outputLb`. isBugCondition_R5: transform of traced lots at the location. Expected failure: fields absent.
  - BFA-R5 UI test in `apps/web/lib/ui/format.test.ts` (new): `locationPounds({ quantityLb: 9024, inputLb: 4200, outputLb: 4824 })` returns "4,200 lb in · 4,824 lb out", and `locationPounds({ quantityLb: 220 })` returns `formatLb(220)`. Expected failure: helper missing.
  - BFA-R6 test in `packages/export/src/rows.test.ts` (hand-built): `initial_pack` with `kdes.tlc_source` = a packer GLN gives column 11 "Packer name (GLN …)"; `cool` with `kdes.harvest_location` = a farm id gives column 15 "Farm name (GLN …)"; an unknown `harvest_location` is shown as given. isBugCondition_R6. Expected failure: both cells empty.
  - Run the tests on the UNFIXED code: `pnpm vitest run packages/export/src/rows.test.ts packages/trace/src/trace.test.ts apps/web/lib/ui/format.test.ts`
  - **EXPECTED OUTCOME**: every new test FAILS, each for the root cause in `design.md` → Hypothesized Root Cause. If one passes, stop and revisit that root cause before changing code.
  - Record the observed counterexamples in the test descriptions or in a short note in this spec directory
  - Mark complete when the tests are written, run, and their failures documented
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 3.10 · BFA-R1 · FX-R1.1, FX-R1.2 · BFA-R2 · FX-R2.2 · BFA-R3 · TE-R3.1, TE-R3.2 · BFA-R4 · TE-R4, GC-8 · BFA-R5 · TE-R2.2 · BFA-R6 · FX-R1.2_

- [x] 2. Write preservation property tests (BEFORE the fix) (BFA-R1..R7 · FX-R1.1, TE-R2)
  - **Property 2: Preservation** - Output outside the bug conditions is unchanged
  - **IMPORTANT**: follow the observation-first method. Run the UNFIXED code on inputs where no isBugCondition_R1..R6 holds, record the outputs, then assert them.
  - Row preservation (3.1, 3.3, 3.8) in `packages/export/src/rows.test.ts`: hand-built dataset with harvest, ship, receive and an all-in-trace transform, each TLC on one line or on several lines sharing role and unit. Capture the unfixed rows and assert `toEqual`, including columns 11, 14, 15 and the empty column 11 for transform inputs.
  - Row preservation property in `packages/export/src/rows.pbt.test.ts`: on `arbSupplyDag` filtered to graphs with no transform and no multi-(role, unit) TLC, rows equal an oracle that encodes today's rule (one row per in-range (event, traced TLC), today's sort keys)
  - Mass balance preservation (3.4) in `packages/trace/src/trace.pbt.test.ts`: on `arbSupplyDag` where every transform line has `quantityLb`, each `massBalanceRow` has exactly the keys `eventId`, `locationId`, `inputLb`, `outputLb`, `flagged` and `flagged` = output > input × 1.02. Seed 412 still flags only `ev-04266` (1,640 → 1,734 lb).
  - Gap preservation (3.5) in `packages/trace/src/trace.test.ts`: a cooler receive followed by a `cool` event at the same cooler gives no `missing_cte`; a receive at a DC gives none; existing gap kinds and the partner filter give today's lists
  - Location and scope preservation (3.2, 3.7) in `packages/trace/src/trace.pbt.test.ts`: on `arbSupplyDag`, trace lots and every location's `quantityLb` equal an in-test re-implementation of today's `locationsFor` formula; non-transform locations have no `inputLb`/`outputLb` keys
  - Confirm the existing checks still pass unchanged: `trace.test.ts:145-176`, `trace.test.ts:264-290`, `sql-parity.test.ts`, `seed.test.ts:124`, `seed.test.ts:219`, `server.test.ts:50-51`, `server.test.ts:79-86`, PBT 3–9
  - Run on the UNFIXED code: `pnpm vitest run packages/export packages/trace packages/seed packages/mcp-server`
  - **EXPECTED OUTCOME**: all preservation tests PASS on the unfixed code
  - Mark complete when the tests are written, run, and passing on the unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 3.8, 3.11 · BFA-R1 · FX-R1.1, TE-R2 · BFA-R2 · FX-R2.2 · BFA-R3 · TE-R3.2, TE-R7 · BFA-R4 · GC-8 · BFA-R5 · TE-R2.2 · BFA-R6 · FX-R1.2 · BFA-R7 · PBT 3–9_

- [x] 3. Fix the six auditor findings (BFA-R1..R7 · FX-R1.1, TE-R2)

  - [x] 3.1 Extend the core schemas in `packages/core/src/api.ts` (BFA-R3, R4, R5 · TE-R3.1, TE-R4, TE-R2.2)
    - `TraceLocation`: add optional `inputLb` and `outputLb` (`z.number().nonnegative().optional()`), with doc comments: `quantityLb` counts each traced lot once, so at a transform location it is traced inputs plus traced outputs; `inputLb`/`outputLb` exist only at transform locations
    - `MapNode`: the same two optional fields
    - `MassBalanceRow`: add `status: z.literal('unknown').optional()` and `unknownLbTlcs: z.array(z.string()).optional()`; absent `status` means computed
    - `DataGap.kind`: add `'missing_cte'` and `'mass_balance_unknown'`; no existing member, field or type changes
    - Update the unit tests of `packages/core` that cover these schemas (parse with and without the new fields)
    - _Bug_Condition: isBugCondition_R3, isBugCondition_R4, isBugCondition_R5 from design_
    - _Expected_Behavior: Properties 3, 4, 5 from design_
    - _Preservation: objects outside the bug conditions keep exactly today's keys (Property 7)_
    - _Requirements: 2.6, 2.8, 2.10, 2.12, 3.13 · BFA-R3 · TE-R3.1 · BFA-R4 · TE-R4, GC-8 · BFA-R5 · TE-R2.2_

  - [x] 3.2 Report an unknown mass balance in `massBalanceRow` (`packages/trace/src/index.ts:203`) (BFA-R3 · TE-R3.1, TE-R7)
    - Collect TLCs of lines with `quantityLb === undefined`; if none, return exactly today's object
    - Otherwise return today's fields with `flagged: false`, `status: 'unknown'` and `unknownLbTlcs` sorted with code-unit comparison
    - _Bug_Condition: isBugCondition_R3(e): transform with a line lacking `quantityLb`_
    - _Expected_Behavior: Property 3 from design_
    - _Preservation: 3.4, SQL parity (TE-R7), seed 412 flags only `ev-04266`_
    - _Requirements: 2.6, 3.4 · BFA-R3 · TE-R3.1, TE-R3.2, TE-R7_

  - [x] 3.3 Add `missing_cte` and `mass_balance_unknown` gaps in `dataGaps` (`packages/trace/src/gaps.ts:25`) (BFA-R3, R4 · TE-R4, GC-8)
    - `missing_cte`: build `cooled` (tlc + location of `cool` events) and location types; for each `receive` at a `cooler`, one gap per distinct TLC not cooled there, with `tlc`, `eventId`, `locationId`, the cooler's `partnerId` when known, and a message naming `cool` and the location; place after `missing_ship`
    - `mass_balance_unknown`: in the transform loop, when `row.status === 'unknown'`, one gap with `eventId`, `locationId`, first unknown TLC, partner, and a message that the check could not be run and which TLCs lack pounds; flagged branch unchanged
    - Update the file header comment with the two kinds
    - Update `apps/web/app/api/gaps/route.test.ts:38` (user-approved): the Coldharbour partner filter now expects both `['missing_ship', 'TLC-ROM-0412']` and `['missing_cte', 'TLC-ROM-0412']`. This makes the assertion stricter; it still requires the `missing_ship` gap.
    - _Bug_Condition: isBugCondition_R3, isBugCondition_R4 from design_
    - _Expected_Behavior: Properties 3 and 4 from design_
    - _Preservation: 3.5, existing gap kinds and partner filter unchanged_
    - _Requirements: 2.7, 2.8, 2.9, 3.5, 3.14 · BFA-R3 · GC-8 · BFA-R4 · TE-R4, GC-8_

  - [x] 3.4 Report traced input and output pounds at transform locations (`packages/trace/src/index.ts:178`, `toMapGraph`) (BFA-R5 · TE-R2.2)
    - In `locationsFor`, accumulate `inLb`/`outLb` and `hasTransform` from transform events of traced lots at the location, once per event; emit `inputLb`/`outputLb` (rounded with `roundLb`) only when `hasTransform`; leave `quantityLb` untouched
    - In `toMapGraph`, copy `inputLb`/`outputLb` onto the node with a conditional spread
    - Add the `network()` fixture unit test: location P has `inputLb` 75, `outputLb` 120, `quantityLb` 220
    - _Bug_Condition: isBugCondition_R5(g, tlcs, loc)_
    - _Expected_Behavior: Property 5 from design_
    - _Preservation: 3.7, `trace.test.ts:145` and golden 2,544 lb unchanged_
    - _Requirements: 2.10, 2.12, 3.7, 3.14 · BFA-R5 · TE-R2.2_

  - [x] 3.5 Fix FDA rows in `buildRows` (`packages/export/src/rows.ts:62`) (BFA-R1, R2, R6, R7 · FX-R1.1, FX-R2.2, FX-R3.2)
    - R1: split membership from product: `inTrace` from `trace.lots`, `lotProduct` from `ds.lots` (first record per TLC); product = `inTrace.get ?? lotProduct.get ?? ''`; keep a line when its TLC is in the trace or when it is an `input` line of a `transform`; events still come only from `scopeEvents`
    - R2: key lines by TLC + role + unit, sum quantity per key, Lot Role is the single role
    - R2: append Lot Role then Unit of Measure as sort keys after event id, code-unit comparison
    - R6: column 11 for `initial_pack` from `kdes.tlc_source` via the existing `source()` lookup; column 15 for `cool` from `source(kdes.harvest_location)`, shown as given when unresolved; harvest keeps `field_name`
    - Update the `buildRows` doc comment to the new row rule
    - Add unit tests: out-of-trace input with no lot record gets an empty product; out-of-trace outputs and non-transform lines stay excluded (2.3); formula injection in a new product / column 15 value starting with `=` is neutralised by `toCsv` (3.9)
    - _Bug_Condition: isBugCondition_R1, isBugCondition_R2, isBugCondition_R6 from design_
    - _Expected_Behavior: Properties 1, 2, 6 from design_
    - _Preservation: 3.1, 3.3, 3.8, 3.9; scope only from the engine (Property 8)_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.13, 2.14, 3.1, 3.2, 3.3, 3.8, 3.9 · BFA-R1 · FX-R1.1, FX-R1.2, TE-R2.1 · BFA-R2 · FX-R2.1, FX-R2.2 · BFA-R6 · FX-R1.2 · BFA-R7 · FX-R3.2_

  - [x] 3.6 Make the PBT 6 oracle a strict superset and add the new properties (BFA-R7, R2, R3, R5 · FX-R2.2, TE-R3.1, TE-R2.2)
    - `packages/export/src/rows.pbt.test.ts`: the oracle collects (event, TLC, role, unit) for in-range lines of in-trace TLCs plus (event, TLC, `input`, unit) for input lines of in-range transforms that touch the trace; assert rows by key equal the oracle; assert every (event, in-trace TLC) pair of today's oracle is covered; keep the no-duplicate, sort-order (six keys), CSV rows + 1 and positive-control assertions; keep `arbSupplyDag` and `arbSupplyGraphWithRework`
    - Same file: quantity conservation, for each (event, TLC, unit) the summed Quantity of rows equals the summed line quantity (Property 2)
    - `packages/trace/src/trace.pbt.test.ts`: dropping `quantityLb` from one line of one transform makes exactly that row `unknown` with `flagged: false`, leaves every other row unchanged, and adds exactly one `mass_balance_unknown` gap (Property 3); split pounds present iff a traced transform happens at the location and equal the oracle sums (Property 5). PBT 5 stays as it is.
    - `docs/PBT_PLAN.md` row 6: rows equal, by (event, TLC, role, unit), the in-scope lines of traced lots plus input lines of in-scope transforms; every (event, traced TLC) pair covered; no duplicates; sorted by event time, CTE, TLC, event id, role, unit
    - Do not weaken, skip or loosen any other property
    - _Bug_Condition: isBugCondition_R1, R2, R3, R5 from design_
    - _Expected_Behavior: Properties 2, 3, 5, 9 from design_
    - _Preservation: 3.11, every pair required today stays required_
    - _Requirements: 2.4, 2.6, 2.7, 2.10, 3.11, 3.13 · BFA-R7 · FX-R1, FX-R2, PBT 3–9 · BFA-R2 · FX-R2.2 · BFA-R3 · TE-R3.1 · BFA-R5 · TE-R2.2_

  - [x] 3.7 Update `docs/FDA_EXPORT_COLUMNS.md` (BFA-R1, R2, R6 · FX-R1.1, FX-R2.1, FX-R1.2)
    - Replace "One row per (event, TLC)" with one row per (event, TLC, role, unit), plus the out-of-trace input lots of in-scope transforms; add Lot Role and Unit of Measure to the stated sort order
    - Column 11 applies to ship, receive, transform (outputs) and initial_pack
    - Column 15 source is `kdes.field_name` (harvest) / `kdes.harvest_location` (cool) and applies to harvest and cool; column set and header unchanged
    - _Bug_Condition: isBugCondition_R1, R2, R6 from design_
    - _Expected_Behavior: Property 6 from design_
    - _Requirements: 2.15 · BFA-R6 · FX-R1.2 · BFA-R1 · FX-R1.1 · BFA-R2 · FX-R2.1_

  - [x] 3.8 Label and order the new gap kinds in `apps/web/components/seance/Panels.tsx` (BFA-R3, R4 · GC-8)
    - `GAP_LABEL`: `missing_cte: 'Missing critical tracking event'`, `mass_balance_unknown: 'Mass balance could not be checked'` (the `Record<GapKind, string>` type enforces completeness)
    - `GAP_ORDER`: `missing_cte` after `missing_ship`, `mass_balance_unknown` after `mass_balance`, so `GapGroups` renders them
    - _Bug_Condition: isBugCondition_R3, R4 from design_
    - _Expected_Behavior: Properties 3, 4 from design (gaps visible to the user)_
    - _Preservation: 3.6, every gap labelled in both themes_
    - _Requirements: 2.7, 2.8, 3.6 · BFA-R4 · GC-8 · BFA-R3 · GC-8_

  - [x] 3.9 Add the `locationPounds()` helper in `apps/web/lib/ui/format.ts` (BFA-R5 · TE-R2.2)
    - Pure function `locationPounds(x: { quantityLb: number; inputLb?: number; outputLb?: number }): string`: "4,200 lb in · 4,824 lb out" when both split figures exist, `formatLb(quantityLb)` otherwise
    - Keep `apps/web/lib/ui/format.test.ts` (from task 1) covering both branches
    - _Bug_Condition: isBugCondition_R5 from design_
    - _Expected_Behavior: Property 5 from design_
    - _Requirements: 2.11 · BFA-R5 · TE-R2.2_

  - [x] 3.10 Show input and output pounds at transform locations in the UI (BFA-R5 · TE-R2.2)
    - `apps/web/components/seance/SupplyMap.tsx:123-126`: map label renders `locationPounds(n)`; theme tokens and classes unchanged
    - `apps/web/components/seance/Panels.tsx:206` (`AffectedTable`): Pounds cell renders `locationPounds(l)`; the `lb` sort key still sorts by `quantityLb`
    - `apps/web/components/seance/Panels.tsx:344-347` (`NodeDetail`): with split figures, say "<in> of traced lots went into transformations here and <out> came out" with both numbers in `mono`; otherwise keep the current sentence
    - No location shows the 9,024 lb sum as pounds that passed through
    - _Bug_Condition: isBugCondition_R5 from design_
    - _Expected_Behavior: Property 5 from design_
    - _Preservation: 3.7, non-transform locations display as today_
    - _Requirements: 2.11, 3.7 · BFA-R5 · TE-R2.2, UI_

  - [x] 3.11 Update the crew briefing sentence in `apps/web/lib/crew/agents.ts:125-127` (BFA-R3 · TE-R3.1, GC-8)
    - When no row is flagged but some rows are `unknown`: "Mass balance: no transformation over tolerance; n could not be checked (missing pounds)." Flagged branch unchanged; scenario 0412 text unchanged
    - Add the case to `apps/web/lib/crew/agents.test.ts`
    - _Bug_Condition: isBugCondition_R3 from design_
    - _Expected_Behavior: Property 3 from design_
    - _Preservation: scenario 0412 briefing unchanged_
    - _Requirements: 2.6, 2.7 · BFA-R3 · TE-R3.1, GC-8_

  - [x] 3.12 Add the integration tests (BFA-R1, R4, R5, R7 · FX-R1.1, GC-8, TE-R2.2)
    - `apps/web/app/api/export/fda/route.test.ts`: seed 412 CSV has 82 data rows with the four out-of-trace input rows; XLSX has the same row count
    - `apps/web/app/api/gaps/route.test.ts`: after posting a session with the confirmed fax `cool` event for TLC-ROM-0412 at Coldharbour Cooling, the `missing_cte` gap is gone (2.9)
    - `apps/web/app/api/trace/[tlc]/route.test.ts`: response parses with the extended `TraceResult`; Hollow Creek Plant 1's node has `inputLb` 4,200 and `outputLb` 4,824
    - `packages/mcp-server/src/server.test.ts`: `trace_lot` locations still equal the engine's; `list_data_gaps` count still equals `dataGaps(ds).length`
    - _Bug_Condition: isBugCondition_R1, R4, R5 from design_
    - _Expected_Behavior: Properties 1, 4, 5, 8 from design_
    - _Preservation: 3.2, routes and MCP still call `trace()` before building rows_
    - _Requirements: 2.1, 2.8, 2.9, 2.10, 3.2 · BFA-R1 · FX-R1.1 · BFA-R4 · GC-8 · BFA-R5 · TE-R2.2 · BFA-R7 · TE-R2_

  - [x] 3.13 Verify the bug condition exploration tests now pass (BFA-R1..R6 · FX-R1.1, TE-R3.1)
    - **Property 1: Expected Behavior** - Six auditor defects are fixed
    - **IMPORTANT**: re-run the SAME tests from task 1. Do not write new tests.
    - Run `pnpm vitest run packages/export/src/rows.test.ts packages/trace/src/trace.test.ts apps/web/lib/ui/format.test.ts`
    - **EXPECTED OUTCOME**: all task 1 tests PASS
    - _Requirements: 2.1–2.15 · BFA-R1 · FX-R1.1, FX-R1.2 · BFA-R2 · FX-R2.2 · BFA-R3 · TE-R3.1 · BFA-R4 · TE-R4 · BFA-R5 · TE-R2.2 · BFA-R6 · FX-R1.2_

  - [x] 3.14 Verify the preservation tests still pass (BFA-R1..R7 · FX-R1.1, TE-R2)
    - **Property 2: Preservation** - Output outside the bug conditions is unchanged
    - **IMPORTANT**: re-run the SAME tests from task 2. Do not write new tests.
    - Run `pnpm vitest run packages/export packages/trace packages/seed packages/mcp-server`
    - **EXPECTED OUTCOME**: all task 2 tests PASS (no regressions)
    - _Requirements: 3.1–3.9, 3.11 · BFA-R1..R6 · FX-R1.1, FX-R2.2, TE-R2, TE-R3.2 · BFA-R7 · PBT 3–9_

- [x] 4. Write the golden CSV hand-off note `.kiro/specs/bugfix-auditor-2026-11-30/golden-change.md` (BFA-R7, R1 · FX-9, FX-R1.1)
  - Regenerate the seed 412 export with the fixed `buildRows` (in memory or into a temp path outside `fixtures/golden/`) and diff it against `fixtures/golden/scenario-0412.csv`
  - Record: why (BFA-R1 adds the out-of-trace inputs of `ev-04274` and `ev-04475`); the expected FX-9 failure (82 rows against 78, no other cell differs); the exact 4 CSV lines from the real output and where they go; that `fixtures/golden/scenario-0412.json` needs no change and BFA-R2/BFA-R6 change no golden row; the verify command `pnpm vitest run packages/export/src/golden.test.ts`
  - If the real diff differs from the preview in `requirements.md` 3.12, record the real output and flag the difference
  - Do NOT edit, regenerate or bypass anything under `fixtures/golden/`; a human applies the change
  - _Requirements: 3.12, 3.14 · BFA-R7 · FX-9 · BFA-R1 · FX-R1.1_

- [x] 5. Checkpoint - Ensure all tests pass (BFA-R7 · FX-9, TE-R7)
  - Run `pnpm vitest run` (whole suite), `pnpm exec tsc -p tsconfig.json`, `pnpm --filter @lotzero/web typecheck`
  - The only acceptable failure is the FX-9 golden CSV comparison in `packages/export/src/golden.test.ts`, with exactly the 78 → 82 row difference recorded in `golden-change.md`
  - Confirm: nothing under `fixtures/golden/` changed, no property test weakened, no new dependency, no git commit or push, no deploy
  - Ask the user if questions arise
  - _Requirements: 3.10, 3.11, 3.12, 3.13 · BFA-R7 · FX-9, TE-R7, PBT 3–9_
