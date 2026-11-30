# Implementation Plan

Bugfix plan for the four new findings of the fda-auditor re-audit of 2026-11-30 (`docs/kiro-evidence/10-fda-auditor-reaudit.md`). Requirements: `requirements.md` (used in place of `bugfix.md`). Design: `design.md`.

Constraints that apply to every task:

- Never edit, regenerate or bypass anything under `fixtures/golden/`, and never work around the `guard-golden-fixtures` hook (no skipped test, no alternative fixture path). No golden change is expected. If a golden comparison fails, write the exact expected change to `.kiro/specs/bugfix-reaudit-2026-11-30/golden-change.md` for a human to apply and leave the golden file as is (requirements 3.11).
- Never weaken a property test. Existing properties, assertions and positive controls stay. The only assertions allowed to change are those listed in requirements 3.12, and each is changed to the corrected value or rule, never removed.
- No new dependencies, including workspace dependencies (3.14). `packages/*` stay pure, return `Result` where they can fail, no `any`, no non-null assertions outside tests.
- No hardcoded scenario values: counts, pounds and GLNs in tests are read from the dataset or from `PINNED_GLNS` (3.15).
- Every new cell value passes through the Neutraliser; non-applicable cells stay empty (3.16).
- No git commit, no git push, no deploy.
- Test names carry the BFR ID and the original ID, e.g. `BFR-R1 / RA-R2.2: a shipment with no receipt is counted beside a received one`.
- Every task is required. None is optional.

- [x] 1. Write bug condition exploration tests (BEFORE the fix) (BFR-R1, BFR-R2, BFR-R3 · RA-R2.2, FX-R6, CHAT-R9.7, FAX-R2.1, FX-R1.2, FXT-R3.5, FXT-R4.1)
  - **Property 1: Bug Condition** - Partial receipts, name-valued TLC Source and blank date KDEs reproduce on the unfixed code
  - **CRITICAL**: These tests MUST FAIL on the unfixed code. Failure confirms each bug exists.
  - **DO NOT fix the tests or the code when they fail.** The tests encode the expected behavior and validate the fix in task 3.13.
  - **Scoped PBT Approach**: the bugs are deterministic, so each test is scoped to the concrete counterexample from `design.md` → Examples
  - BFR-R1 / RA-R2.2 Hold Lists test in `packages/export/src/holds.test.ts` (hand-built): DC `D` ships 10 CA (100 lb) of `FIN-1` to store `S` on `ASN-1` and 6 CA (60 lb) on `ASN-2`; `S` records only the receive of `ASN-1`. Expect the Hold Line of `S`: 16 CA, 160 lb, `eventIds` = [receive ASN-1, ship ASN-2] in time order, `refDocNumber` `ASN-1; ASN-2`, `via = 'receive_and_ship'`. isBugCondition_R1: a receive line of the lot at `S` and an unmatched ship line (D1). Expected failure: 10 CA, 100 lb, one event, `via = 'receive'`
  - BFR-R1 / FX-R6 scopeShrink test in `packages/export/src/scope.test.ts`: same dataset, root `FIN-1`. Expect `lotLevel.lbs = 160`, equal to the summed store pounds of `holdLists`. Expected failure: 100
  - BFR-R2 / CHAT-R9.7 chat test in `packages/ingest/src/chat/confirm.test.ts` (new case, the existing `:42` assertion is changed in task 3.6): the sample card (CHAT A1) through `batchCardToEvents` on seed 412 gives `kdes.tlc_source` equal to Hollow Creek Plant 1's GLN read from the dataset. Expected failure: `'Hollow Creek Plant 1'`
  - BFR-R2 / FX-R1.2, FXT-R3.5 chat-to-export test in `apps/web/lib/server/chat-export.test.ts` (new): `batchCardToEvents` → `mergeDataset` → `trace` of an output TLC → `buildRows` and `buildTemplateSheets`. Expect column 11 `Hollow Creek Plant 1 (GLN <gln>)`, and on the Transformation tab the TLC Source description cells filled from that location with `src.ref = 'GLN <gln>'`, `<gln>` read from `PINNED_GLNS`. Expected failure: bare name in column 11 and in the TLC Source Reference cell, description cells empty
  - BFR-R2 / FAX-R2.1 fax test in `packages/ingest/src/fax.test.ts` (new case beside `:84`): confirming the TLC-ROM-0412 cooling record gives `tlc_source` equal to the Marrow Field GLN read from the seed dataset, on the cool, ship and batch-card events it builds. Expected failure: `'Marrow Field'`
  - BFR-R3 / FXT-R4.1 test in `packages/export/src/template.test.ts`: `harvest_date`, `cooling_date` and `pack_date` each set to `''` and to `'  '`, event time `2026-11-03T06:10:00-08:00`. Expect the CTE date `11/03/2026`. isBugCondition_R3: date KDE defined and blank. Expected failure: the blank value is written
  - Measurement in `packages/export/src/receipts.test.ts` or a note: on seed 412, count ship lines to DCs and stores left unmatched beside a receive under D1, computed with an in-test pairing (expected 0, confirming 3.4 and 3.11)
  - Run the tests on the UNFIXED code: `pnpm vitest run packages/export/src/holds.test.ts packages/export/src/scope.test.ts packages/export/src/template.test.ts packages/ingest/src/chat/confirm.test.ts packages/ingest/src/fax.test.ts apps/web/lib/server/chat-export.test.ts`
  - **EXPECTED OUTCOME**: every new test FAILS, each for the root cause in `design.md` → Hypothesized Root Cause. If one fails for another reason, or passes, stop and revisit that root cause before changing code
  - Record the observed counterexamples in `.kiro/specs/bugfix-reaudit-2026-11-30/exploration-results.md`
  - Mark complete when the tests are written, run, and their failures documented
  - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 1.7, 1.8, 1.9, 2.8, 2.11, 2.14, 3.13 · BFR-R1 · RA-R2.2, RA-R2.1, FX-R6 · BFR-R2 · CHAT-R9.7, FAX-R2.1, FX-R1.2, FXT-R3.5 · BFR-R3 · FXT-R4.1, TE-R4_

- [x] 2. Write preservation property tests (BEFORE the fix) (BFR-R1, BFR-R2, BFR-R3, BFR-R5 · RA-R2.2, RA-R1, FX-R6, CHAT-R9, FAX-R2, FXT-R4.2, FXT-R4.3)
  - **Property 2: Preservation** - Hold Lists, scope shrink, intake events and template dates outside the bug conditions are unchanged
  - **IMPORTANT**: follow the observation-first method. Run the UNFIXED code on inputs where no isBugCondition_R1..R3 holds, record the outputs, then assert them
  - Generator ref alignment (RA-R9.1) in `packages/export/src/holds.testing.ts`: each `receive` produced by `move` takes the `ref_doc_number` of the `ship` immediately before it with the same TLC, from and to, so ship + receive pairs match under D1 as in the seed. Keep the four existing mutations. Existing Hold List properties and positive controls must still pass unchanged
  - Independent pairing helper in `holds.testing.ts` (plain nested loops over ships and receives of one D1 key, in time-then-id order), used only by tests, independent of `holds.ts` and the future `receipts.ts`
  - Keep today's reference rule as `refHoldsLegacy` in `holds.testing.ts` (a copy of the per-(location, TLC) receives-else-ships rule) for the ¬C comparison only
  - ¬C equivalence property (BFR-R1 / RA-R2.2, 3.1) in `packages/export/src/holds.pbt.test.ts`: on `arbHoldDataset` cases where the pairing helper finds no (Hold Location, lot) with a partial receipt, `holdLists` equals `refHoldsLegacy` including `via`. Positive control: a counter of cases with at least one matched ship + receive pair must be > 0
  - Seed preservation (BFR-R1 / FX-R6, 3.4): pin the unfixed outputs on seed 412 (the 27 Hold Lists with their CSV and HTML renderings, `scopeShrink` for TLC-ROM-0412 with 2,544 lb at affected stores) as inline expectations, or confirm the existing `holdLists on seed 412` suite and `scope.test.ts` seed values cover them. `scope.pbt.test.ts` (FX-R6.2, PBT 8) runs unchanged
  - Intake preservation (BFR-R2 / CHAT-R9.4–R9.12, FAX-R2, 3.5, 3.6) in `confirm.test.ts` and `fax.test.ts`: pin every field of the confirmed events except `kdes.tlc_source` (event ids, CTE, lots, quantities, pounds, confidence, `rawRef`, other KDEs, new lots, warnings) to the unfixed values, and check that confirming twice gives one id
  - Export preservation (BFR-R2 / FX-R1.2, FXT-R3.5, 3.7) in `packages/export/src/rows.test.ts` or `template.test.ts`: events whose `tlc_source` is a GLN, a location id or an unresolved value give today's column 11 and TLC Source cells
  - Template date property (BFR-R3 / FXT-R4.2, FXT-R4.3, 3.8, 3.9) in `packages/export/src/template.pbt.test.ts`: for generated `harvest`, `cool` and `initial_pack` events with an absent or non-blank date KDE (including `YYYY-MM-DD`, other text and `' 2026-11-01'`), the date cell equals `toFdaDate(kde ?? eventDay(e.eventTime))`. Shipping, Receiving and Transformation dates equal the event day; sortable column 14 is unchanged
  - Run on the UNFIXED code: `pnpm vitest run packages/export packages/ingest packages/trace`
  - **EXPECTED OUTCOME**: all preservation tests PASS on the unfixed code
  - Mark complete when the tests are written, run, and passing on the unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.11, 3.12 · BFR-R1 · RA-R2.2, RA-R1, RA-R2.6, RA-R2.7, FX-R6, PBT 8 · BFR-R2 · CHAT-R9.4–R9.12, FAX-R2, FX-R1.2, FXT-R3.5 · BFR-R3 · FXT-R4.2, FXT-R4.3 · BFR-R5 · FX-9_

- [x] 3. Fix the four re-audit findings (BFR-R1..R5 · RA-R2.2, FX-R6, CHAT-R9.7, FAX-R2.1, FXT-R4.1, CHAT-R10.6)

  - [x] 3.1 Add the shared shipment-matching helper `packages/export/src/receipts.ts` (BFR-R1 · RA-R2.2, RA-R2.3, FX-R6)
    - New pure module, not exported from `index.ts`: `CountedLine { event, line, index, via, target }` and `countedLines(events, isTarget, isLot): CountedLine[]`, never throws
    - Classify lines: `receive` → target `locationId`, from `fromLocationId ?? ''`; `ship` with `toLocationId` → target `toLocationId`, from `fromLocationId ?? locationId`; others skipped; skip non-target locations and non-listed lots
    - Key `JSON.stringify([tlc, target, from, ref])` with `ref = kdes.ref_doc_number?.trim() ?? ''`; units not in the key (D1)
    - Per key, sort ships and receives by `Date.parse(eventTime)`, then event id by `cmp`, then line index; `k = min(|ships|, |receives|)`; emit every receive and `ships[k..]` (D2)
    - Unit tests in `packages/export/src/receipts.test.ts`: empty input; one ship + one receive → receive only; two ships, one receive, different refs → receive + the unreceived ship; same ref → receive + the later ship; receive in CA matching ship in LB → receive only; receive before ship in time still matches; ship without `toLocationId` ignored; non-target and non-listed lots ignored; `' ASN-1 '` matches `'ASN-1'`; missing ref matches missing ref; ship-from from `locationId` when `fromLocationId` is absent; deterministic output on shuffled input
    - _Bug_Condition: isBugCondition_R1(trace, ds, L, tlc) — a receive line of tlc at L and a ship line of tlc to L unmatched under D1_
    - _Expected_Behavior: Property 1 from design — every receive line plus every unmatched ship line is counted_
    - _Preservation: on ¬C input returns exactly today's counted set (receives when every ship is matched, ships when there are no receives) — Property 5_
    - _Requirements: 2.1, 2.5, 2.6 · BFR-R1 · RA-R2.2, RA-R2.3, FX-R6_

  - [x] 3.2 Widen `HoldLine.via` in `packages/core/src/api.ts:200` (BFR-R1 · RA-R2.1)
    - `via: z.enum(['receive', 'ship', 'receive_and_ship'])`, comment "which event types the quantity came from"; no other `HoldLine` field changes (D4)
    - Schema test in `packages/core`: accepts `receive_and_ship`, still rejects other values
    - _Bug_Condition: isBugCondition_R1 with both kinds counted on one Hold Line_
    - _Expected_Behavior: Property 1 — `via = 'receive_and_ship'` for a mix (2.4)_
    - _Preservation: existing values `receive` and `ship` parse as today (3.1)_
    - _Requirements: 2.4, 3.1 · BFR-R1 · RA-R2.1_

  - [x] 3.3 Use `countedLines` in `holdLists` (`packages/export/src/holds.ts`) (BFR-R1 · RA-R2.1, RA-R2.2, RA-R2.3, RA-R2.4)
    - Replace step 3 (the `acc` loop, lines 40–53) and step 4 (lines 60–63) with `countedLines(ds.events, (id) => hold.has(id), (t) => listable.has(t))`, grouped into `Map<locationId, Map<tlc, CountedLine[]>>` in first-seen order
    - Keep step 5 (one Hold Line per Unit of Measure) and the field rules: quantity sums counted lines in that unit; `lb` null when any counted line lacks `quantityLb` (RA-R2.4); events are the distinct counted events sorted by `byTimeThenId`; `receivedAt`, `shipFrom`, `refDocType`, `refDocNumber`, `eventIds` come from them
    - `via` per Hold Line: all receives → `receive`, all ships → `ship`, both → `receive_and_ship`
    - Remove the `Entry` and `Candidates` interfaces; steps 6 to 8 (totals, empty-list note, ordering) unchanged; Hold Locations and listable lots still come only from `trace`
    - Add to `holds.test.ts`: a mixed-unit partial receipt giving two Hold Lines with their own `via`; unknown pounds on an unmatched ship → `lb: null`
    - _Bug_Condition: isBugCondition_R1 from design_
    - _Expected_Behavior: Property 1 — quantity, events, ship-from, reference document fields and received time include the unmatched ships_
    - _Preservation: Property 5 — lines, fields, `via`, totals, order, notes, CSV and HTML unchanged on ¬C; scope only from the trace (product rule 1)_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3 · BFR-R1 · RA-R2.1, RA-R2.2, RA-R2.3, RA-R2.4, RA-R1, TE-R2_

  - [x] 3.4 Use `countedLines` in `scopeShrink` (`packages/export/src/scope.ts`) (BFR-R1 · FX-R6)
    - Keep the `reached` computation so the store sets are unchanged
    - Replace the `received` / `shipped` maps and `received.get(s) ?? shipped.get(s)` with a sum of `c.line.quantityLb ?? 0` over `countedLines(g.eventsByTlc.get(t) ?? [], (id) => stores.has(id), (x) => x === t)`; remove `lbOf`
    - Update the doc comment to describe the per-shipment rule
    - _Bug_Condition: isBugCondition_R1 with L a store_
    - _Expected_Behavior: Property 1 — summed store pounds of the Hold Lists equal `scopeShrink` lot-level pounds on every dataset (2.6)_
    - _Preservation: Property 5 — seed 412 lot-level and SKU-level stores, lots and pounds (2,544 lb) unchanged; PBT 8 holds_
    - _Requirements: 2.6, 3.4 · BFR-R1 · FX-R6, PBT 8_

  - [x] 3.5 Extend the Hold List generator, rewrite the reference model and add the conservation property (BFR-R1 · RA-R9.1, RA-R2.2)
    - `arbHoldDataset` in `holds.testing.ts`: add a `dup: fc.nat(255)` mask; selected ship events are copied with id `${id}-dup`, `ref_doc_number` `${ref}-B` and event time one minute later, with no copied receive, so partial receipts occur when the original receive survives
    - Rewrite `refHolds` (`holds.testing.ts:74–79`) to implement D1 and D2 with the plain-loop pairing helper from task 2, independent of `receipts.ts` and `holds.ts`, with `via` per Hold Line as in D4. This is the reference-model change allowed by 3.12; do not remove or loosen any existing property, assertion or positive control
    - New conservation property in `holds.pbt.test.ts`: for every Hold Location, listable lot and unit, Hold Line quantity = summed receive-line quantity + summed unmatched ship-line quantity from the reference pairing; in LB-only cases also `sum receives ≤ quantity ≤ sum receives + sum ships`. Positive control: the number of cases with a partial receipt is > 0 after the run
    - Existing properties (RA-R1.3/R1.4, RA-R1.5/R1.6/R2.3, RA-R2.1/R2.2/R2.4, RA-R1.7/R2.7, RA-R2.6) and `scope.pbt.test.ts` (FX-R6.2, PBT 8) still pass
    - _Bug_Condition: isBugCondition_R1 generated by the `dup` mask_
    - _Expected_Behavior: Property 1 — conservation (2.2)_
    - _Preservation: Property 5 — the ¬C equivalence property from task 2 still passes_
    - _Requirements: 1.4, 2.2, 2.7, 3.12 · BFR-R1 · RA-R9.1, RA-R2.2, FX-R6_

  - [x] 3.6 Store a resolvable TLC Source in chat intake (`packages/ingest/src/chat/confirm.ts:138`) (BFR-R2 · CHAT-R9.7, FX-R1.2)
    - `kdes: { tlc_source: location.gln || location.id, … }` (`||` so an empty GLN falls back to the id, matching `lookup()`); event id content still excludes `kdes`
    - Change `confirm.test.ts:42` and `confirm.pbt.test.ts:43` from the location name to `gln || id` (allowed by 3.12); add a case for a location without a GLN expecting its id
    - Add to `confirm.pbt.test.ts`: for generated valid cards, `tlc_source` equals the location's `gln || id` and resolves through `lookup().source`
    - _Bug_Condition: isBugCondition_R2(input) — chat card whose location name differs from its GLN or id_
    - _Expected_Behavior: Property 2 from design — `tlc_source` = GLN, else id; column 11 and the template's TLC Source cells describe the location with its GLN_
    - _Preservation: Property 6 — every other field and the event id unchanged_
    - _Requirements: 2.9, 2.11, 3.5, 3.7, 3.12 · BFR-R2 · CHAT-R9.7, CHAT-R9.4–R9.12, FX-R1.2, FXT-R3.5_

  - [x] 3.7 Store a resolvable TLC Source in fax intake (`packages/ingest/src/fax.ts:241`) (BFR-R2 · FAX-R2.1, FX-R1.2)
    - `if (source) kdes.tlc_source = source.gln || source.id;` on the cool, ship and batch-card events; the fax event id excludes `kdes`
    - Change `fax.test.ts:84` from `'Marrow Field'` to the Marrow Field GLN read from the seed dataset (allowed by 3.12)
    - _Bug_Condition: isBugCondition_R2(input) — fax page whose lot source location name differs from its GLN or id_
    - _Expected_Behavior: Property 2 from design_
    - _Preservation: Property 6 — same events, ids, other KDEs, lots and warnings (3.6)_
    - _Requirements: 2.10, 3.6, 3.12 · BFR-R2 · FAX-R2.1, FAX-R2, FX-R1.2_

  - [x] 3.8 Treat a blank date KDE as absent in `dated()` (`packages/export/src/template.ts:60`) (BFR-R3 · FXT-R4.1, TE-R4)
    - `const dated = (kde: string | undefined, e: CanonicalEvent): string => toFdaDate(kde?.trim() ? kde : eventDay(e.eventTime));`
    - A non-blank KDE is passed unchanged; calls with `undefined` behave as today; `rows.ts` column 14 untouched; the cell still passes through `neutralise` in `template-xlsx.ts`
    - _Bug_Condition: isBugCondition_R3(e) — `harvest_date`, `cooling_date` or `pack_date` defined and blank_
    - _Expected_Behavior: Property 3 from design — the event day in `mm/dd/yyyy`, agreeing with `dataGaps`_
    - _Preservation: Property 7 — non-blank and absent KDEs, other CTE dates and the sortable spreadsheet unchanged_
    - _Requirements: 2.13, 2.14, 3.8, 3.9, 3.16 · BFR-R3 · FXT-R4.1, FXT-R4.2, FXT-R4.3, FXT-R3.11, TE-R4, GC-8_

  - [x] 3.9 Add confirmation-gate route tests (BFR-R4 · CHAT-R8.1, CHAT-R8.2, CHAT-R9.4, CHAT-R6.7, CHAT-R7.5, FAX-R2.1)
    - `apps/web/app/api/ingest/chat/demo/route.test.ts` (extend the CHAT-R8.1 test): the sample card responds 200 with a pending extraction; the body has no `events`, `lots` or `locations` key; `listInbox` is unchanged (2.15)
    - `apps/web/app/api/ingest/confirm/route.test.ts`: the same extraction sent with `kind: 'chat'`, `cteChoice: 'transform'` and explicit fields and lots returns one Transformation event and its new lots, with `tlc_source` equal to the plant's GLN read from the dataset (2.16)
    - Telegram and WhatsApp `route.test.ts`: a verified delivery responds only `{ accepted }`; inbox `route.test.ts`: responds only `{ entries }`; no event or lot in either body (2.17)
    - These tests are expected to pass on F (no defect found by reading, design → Bug Details R4). IF one fails, THEN change the offending path so the data stays pending until confirmed and record the fix in `.kiro/specs/bugfix-reaudit-2026-11-30/gate-findings.md` (2.19)
    - _Bug_Condition: isBugCondition_R4(path) — a path that adds an event or lot without the confirm route and a Confirm click_
    - _Expected_Behavior: Property 4 from design_
    - _Preservation: Property 8 — today's statuses, bodies, rate limits and validation (3.10)_
    - _Requirements: 1.10, 2.15, 2.16, 2.17, 2.19, 3.10 · BFR-R4 · CHAT-R6.7, CHAT-R7.5, CHAT-R8.1, CHAT-R8.2, CHAT-R9.4, FAX-R2.1, product rule 2_

  - [x] 3.10 Add the Playwright confirmation-gate test (BFR-R4 · CHAT-R10.6, product rule 2)
    - In `apps/web/e2e/chat-intake.spec.ts`: send the sample card, wait for the review form, read the session tenant from `localStorage` (`apps/web/lib/ui/session.ts`) and assert it has no event with the card's output TLCs; click Confirm, wait for the `POST /api/ingest/confirm` response, assert the session now holds exactly that Transformation
    - Existing CHAT-R10 tests stay unchanged
    - IF the test exposes a path that adds data before Confirm, THEN fix it and record it in `gate-findings.md` (2.19)
    - _Bug_Condition: isBugCondition_R4(path) in the UI (`ChatIntake.tsx:100–126`, `Intake.tsx:139`, `173–178`, `289–302`)_
    - _Expected_Behavior: Property 4 — the session gains the chat event only after Confirm_
    - _Preservation: Property 8 — the UI still flags low-confidence fields and requires Confirm (D7)_
    - _Requirements: 1.10, 2.18, 2.19, 3.10 · BFR-R4 · CHAT-R10.6, CHAT-R8.5, product rule 2_

  - [x] 3.11 Check the golden files and constraints (BFR-R5 · FX-9, TE-R7)
    - Run `golden.test.ts` with `fixtures/golden/` untouched. IF it fails, THEN write the exact diff to `.kiro/specs/bugfix-reaudit-2026-11-30/golden-change.md` and leave the golden file as is
    - Confirm no dependency was added (`package.json` files and `pnpm-lock.yaml` unchanged), no `any`, no non-null assertions outside tests, `packages/*` free of I/O
    - _Preservation: Property 8 from design_
    - _Requirements: 3.11, 3.14, 3.15, 3.16 · BFR-R5 · FX-9, TE-R7, product rules 1 and 4_

  - [x] 3.12 Verify the fixes with the full test runs of the changed packages (BFR-R1..R4 · RA-R2.2, FX-R6, CHAT-R9.7, FAX-R2.1, FXT-R4.1)
    - Run `pnpm vitest run packages/core packages/export packages/ingest packages/trace apps/web` and fix any failure in the production code, not in the tests
    - _Requirements: 3.12, 3.13, 3.14 · BFR-R5 · RA-R9, CHAT-R12_

  - [x] 3.13 Verify the bug condition exploration tests now pass (BFR-R1, BFR-R2, BFR-R3 · RA-R2.2, FX-R6, CHAT-R9.7, FAX-R2.1, FX-R1.2, FXT-R3.5, FXT-R4.1)
    - **Property 1: Expected Behavior** - Partial receipts counted, TLC Source resolvable, blank date KDEs fall back to the event day
    - **IMPORTANT**: re-run the SAME tests from task 1. Do NOT write new tests
    - Run `pnpm vitest run packages/export/src/holds.test.ts packages/export/src/scope.test.ts packages/export/src/template.test.ts packages/ingest/src/chat/confirm.test.ts packages/ingest/src/fax.test.ts apps/web/lib/server/chat-export.test.ts`
    - **EXPECTED OUTCOME**: every test PASSES (confirms the bugs are fixed)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6, 2.8, 2.9, 2.10, 2.11, 2.13, 2.14 · BFR-R1 · RA-R2.2, FX-R6 · BFR-R2 · CHAT-R9.7, FAX-R2.1, FX-R1.2, FXT-R3.5 · BFR-R3 · FXT-R4.1_

  - [x] 3.14 Verify the preservation tests still pass (BFR-R1, BFR-R2, BFR-R3, BFR-R5 · RA-R2.2, FX-R6, CHAT-R9, FAX-R2, FXT-R4.2)
    - **Property 2: Preservation** - Hold Lists, scope shrink, intake events and template dates outside the bug conditions are unchanged
    - **IMPORTANT**: re-run the SAME tests from task 2. Do NOT write new tests
    - Run `pnpm vitest run packages/export packages/ingest packages/trace`
    - **EXPECTED OUTCOME**: every test PASSES (confirms no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9 · BFR-R1 · RA-R2.2, RA-R1, FX-R6, PBT 8 · BFR-R2 · CHAT-R9, FAX-R2, FX-R1.2 · BFR-R3 · FXT-R4.2, FXT-R4.3_

- [x] 4. Update the spec texts that encode the defects (D8) (BFR-R1, BFR-R2 · RA-R2.2, FX-R6, CHAT-R9.7, FAX-R2.1)
  - `.kiro/specs/recall-action-pack/requirements.md`: reword Assumption 2 (line 26) and RA-R2.2 to "every receive, plus every ship that no receive matches on (TLC, ship-from, reference document number), paired one-to-one in time order"
  - `.kiro/specs/recall-action-pack/design.md:375`: `HoldLine.via` enum widened with `receive_and_ship`
  - FX-R6 wording in `.kiro/specs/fda-export` that restates the per-(lot, store) rule: same rewording
  - `.kiro/specs/chat-intake/requirements.md:189` (CHAT-R9.7): `tlc_source` is "the transformation location's GLN, or its id when it has no GLN"
  - `.kiro/specs/fax-ingest` design or requirements text that names the location name as `tlc_source`, if any: same rewording
  - Change only the clauses named here; touch no other spec text and nothing under `fixtures/golden/`
  - _Requirements: 2.12, 3.12 · BFR-R1 · RA-R2.2, FX-R6 · BFR-R2 · CHAT-R9.7, FAX-R2.1_

- [x] 5. Checkpoint - Ensure all tests pass (BFR-R5 · RA-R9, FX-9, TE-R7, CHAT-R12)
  - Run, in order, from the workspace root unless stated:
    - `pnpm vitest run`
    - `pnpm exec tsc -p tsconfig.json`
    - `pnpm --filter @lotzero/web typecheck`
    - `pnpm --filter @lotzero/web lint`
    - `cd apps/web && pnpm exec playwright test --reporter=line`
  - Every command passes, including `golden.test.ts` with `fixtures/golden/` unchanged and the SQL parity tests (TE-R7)
  - IF a golden comparison fails, THEN write `golden-change.md` in this spec folder and leave the golden file as is. Never weaken a property test to make a run pass. No new dependencies. No git commit or push
  - Ask the user if questions arise
  - _Requirements: 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16 · BFR-R5 · RA-R9, FX-9, TE-R7, CHAT-R12, product rules 1 and 4_
