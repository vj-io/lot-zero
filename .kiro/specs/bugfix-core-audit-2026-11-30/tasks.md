# Implementation Plan

Bugfix plan for the twelve in-scope findings of the fda-auditor core audit of 2026-11-30 (`docs/kiro-evidence/15-fda-auditor-core-findings.md`). Requirements: `requirements.md` (used in place of `bugfix.md`). Design: `design.md`.

Constraints that apply to every task:

- Never edit, regenerate or bypass anything under `fixtures/golden/`, and never work around the `guard-golden-fixtures` hook (no skipped test, no alternative fixture path). No golden change is expected. If a golden comparison fails, write the exact proposed diff to `docs/kiro-evidence/16-golden-patch.diff` for a human to apply and leave the golden file as is (requirements 3.9, D9).
- Never weaken a test. Existing assertions stay. The only assertions allowed to change are the ones in the design table "Changed Existing Assertions" (requirements 3.10); each changes to the corrected value, names its BFC ID in the test name or a comment, and none is removed.
- Allowed paths only: `packages/x12`, `packages/ingest`, `packages/trace`, `packages/export`, `packages/core`, `packages/mcp-server/src`, `apps/web/app/api`, `apps/web/lib/server` (not `kiro-evidence.ts`), this spec folder, and `docs/kiro-evidence/16-golden-patch.diff`. Not `samples/`, `scripts/`, `apps/web/components`, `packages/mcp-server/package.json`, other specs. New test inputs are inline strings or built from `testDataset()`.
- No new dependencies (3.11). `packages/*` stay pure (no I/O), return `Result` where they can fail, no `any`, no non-null assertions outside tests.
- No hardcoded scenario values in production code: TLC Source values, ids, dates and mass-balance statuses are computed from the input and the dataset (3.12).
- Every new cell value still passes through the Neutraliser; model output stays pending until confirmed (3.13).
- No git commit, no git push, no deploy. No kirocrew agent or tool.
- Test names carry the BFC ID and an original ID, e.g. `BFC-R3: item inherits the lot of its pack loop (EDI-R1.1)`.
- Run tests with `pnpm vitest run <paths>`. Test files sit beside the code under `packages/*/src/` or `apps/web/{lib,app}/`.
- Every task is required. None is optional.

- [x] 1. Write bug condition exploration tests (BEFORE the fix) (BFC-R1..R12 · EDI-R1.1, EDI-R3.4, EDI-R5.2, FAX-R2, FAX-R2.1, FAX-R3, FAX-R3.1, TE-R2.2, TE-R3.2, TE-R4.2, GC-R2.1)
  - **Property 1: Bug Condition** - The twelve audit findings reproduce on the unfixed code
  - **CRITICAL**: These tests MUST FAIL on the unfixed code. Failure confirms each bug exists.
  - **DO NOT fix the tests or the code when they fail.** The tests encode the expected behavior and validate the fix in task 3.14.
  - **Scoped PBT Approach**: the bugs are deterministic, so each test is scoped to the concrete counterexample from `requirements.md` → Concrete counterexamples and `design.md` → Examples. Where the design lists a property, add a small `fast-check` property scoped to the bug condition
  - New files, so no existing assertion changes yet: `packages/x12/src/bfc-core-audit.test.ts`, `packages/ingest/src/bfc-core-audit.test.ts`, `packages/trace/src/bfc-core-audit.test.ts`, `packages/mcp-server/src/bfc-core-audit.test.ts`, `apps/web/app/api/gaps/bfc-core-audit.route.test.ts`. The `.pbt.test.ts` files named in the design are written in task 3 beside each fix
  - BFC-R1 / EDI-R1.1: `asnToEvents` with ship-from DC GLN, lot `TLC-CSK-0931` whose source is the Hollow Creek plant, and `lots` passed in the context (read the plant GLN from the dataset). Expect `kdes.tlc_source` = plant `gln || id`; an unknown lot keeps the ship-from value. Expected failure: ship-from GLN
  - BFC-R2 / EDI-R5.2: two ASNs identical except ISA06 (`ZZ*OTHERSUPPLIER` vs the sample sender), same ISA13 and BSN02. Expect distinct ids, equal ids on a second mapping. Expected failure: identical ids
  - BFC-R2 / FAX-R2.1: one lot, one day, one origin, two destinations through `extractionToEvents`. Expect two distinct ship ids. Expected failure: both `evt-fax-…` equal
  - BFC-R3 / EDI-R1.1: `HL*3*2*P` with `REF*LT` and item `HL*4*3*I` with no lot. Expect one ship event with the pack lot and the item's SN1 quantity. Expected failure: `events: []`, `MISSING_LOT`
  - BFC-R3 / EDI-R3.4: item with two `REF*LT`. Expect one event and a warning `EXTRA_LOT_NOT_MAPPED` naming the second lot. Expected failure: generic `UNKNOWN_SEGMENT`
  - BFC-R4 / EDI-R1.1: `N1*ST*NORTHGATE DC*1*123456789` gives no event and `draftAck997` status `R`; `N1*ST*SOME PLANT*9*1234567890123` creates no `loc-gln-` location. Expected failure: status `E`; location created
  - BFC-R5 / FAX-R3: sample CSV receive row for `TLC-CSK-4390` through `applyMapping` on the seed dataset. Expect `tlc_source` = source `gln || id`; unknown lot has none. Expected failure: no `tlc_source`
  - BFC-R6 / FAX-R2: confirm the TLC-ROM-0412 cooling record, `dataGaps` on the merged dataset. Expect `harvest_location` set (field name, else source location name) and no `missing_kde` gap for it. Expected failure: no `harvest_location`, gap reported
  - BFC-R7 / GC-R2.1, TE-R4.2: `dataGaps(ds, 'tp-nobody')` returns `NOT_FOUND`; MCP `list_data_gaps {"partnerId":"tp-does-not-exist"}` is an error with `_meta.code = 'NOT_FOUND'`; `GET` and `POST /api/gaps` answer 404. Expected failure: `[]`, `count: 0`, 200
  - BFC-R8 / TE-R2.2: the same 54 lb receipt of `TLC-CSK-4390` in two events at one store. Expect 108 lb; one receive plus one ship of 54 lb at one location stays 54 lb. Expected failure: 54
  - BFC-R9 / EDI-R1.1: `SN1*1*0*CA` gives no event and `ZERO_QUANTITY` naming the lot; other items map as before. Expected failure: event with quantity 0
  - BFC-R10 / FAX-R3: `07:15 PM` and `7:15 pm` read as `T19:15:00-08:00`; `quarter past seven` is a `BAD_VALUE` row error with row number and text, field `eventTime`; empty time keeps `T00:00:00`. Expected failure: `00:00` stored
  - BFC-R11 / FAX-R3.1: header list with "Date Shipped" before "Date Received" and `cte: 'receive'` maps the event date to "Date Received"; two columns named `Lot` are both kept, listed in `ambiguous`, and the row value comes from the mapped column. Expected failure: ship date mapped; value from the last column
  - BFC-R12 / TE-R3.2: a transform with only an `output` line. Expect `status: 'unknown'`, `flagged: false`, `unknownReason: 'no input lots recorded'`, and a `mass_balance_unknown` gap. Expected failure: `flagged: true`, `inputLb: 0`
  - Run the tests on the UNFIXED code: `pnpm vitest run packages/x12/src/bfc-core-audit.test.ts packages/ingest/src/bfc-core-audit.test.ts packages/trace/src/bfc-core-audit.test.ts packages/mcp-server/src/bfc-core-audit.test.ts apps/web/app/api/gaps/bfc-core-audit.route.test.ts`
  - **EXPECTED OUTCOME**: every new test FAILS, each for the root cause in `design.md` → Hypothesized Root Cause. If one fails for another reason, or passes, stop and re-analyse that root cause before changing code
  - Record the observed counterexamples (input, actual output, expected output, per BFC ID) in `.kiro/specs/bugfix-core-audit-2026-11-30/exploration-results.md`
  - Mark complete when the tests are written, run, and their failures documented
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 1.14, 1.15, 1.16 · BFC-R1..R12 · EDI-R1.1, EDI-R3.4, EDI-R5.2, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1_

- [x] 2. Write preservation property tests (BEFORE the fix) (BFC-R1..R12 · EDI-R1.1, EDI-R3.2, EDI-R4.1, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, TE-R4.2, FX-9)
  - **Property 12: Preservation** - Everything outside the twelve bug conditions is unchanged
  - **IMPORTANT**: follow the observation-first method. Run the UNFIXED code on inputs where no `isBugCondition_R1..R12` holds, record the outputs, then assert them. Tests carry the BFC ID of the fix they guard
  - New files: `packages/x12/src/bfc-core-audit.preservation.test.ts`, `packages/ingest/src/bfc-core-audit.preservation.test.ts`, `packages/trace/src/bfc-core-audit.preservation.test.ts`, `packages/mcp-server/src/bfc-core-audit.preservation.test.ts`, `apps/web/app/api/gaps/bfc-core-audit.preservation.route.test.ts`
  - BFC-R1, R2, R3, R9 / EDI-R1.1 (3.1): `samples/asn_856_synthetic.edi` read at test time gives three ship events: TLC-CSK-0931 (120 CA, 1080 lb), TLC-GDK-0644 (80 CA, 600 lb), TLC-SRM-0277 (600 LB, 600 lb), the same ship-from and ship-to GLNs, reference document, time, `rawRef` indexes and 997 status `A`. Compare every field except `id`; for `tlc_source` assert it equals the plant GLN the sample already carries, so the value holds before and after
  - BFC-R3 / EDI-R3.2 (3.2): item with its own `REF*LT` and a pack `REF*LT` keeps its own lot; wrong SE or CTT counts, an unknown segment, a missing HL parent and a repeated lot keep today's events, warnings and errors (pin the observed values)
  - BFC-R4 / EDI-R1.1 (3.3): N103 `UL` + 13 digits and absent N103 + 13 digits stay GLNs; a GLN not in the dataset creates `loc-gln-<gln>`; `N1` with no N103 and no GLN keeps `NO_GLN`. Draft 997 for a clean ASN stays `A`; with `MISSING_LOT` stays `E`
  - BFC-R1 / EDI-R4.1 (3.4): an 850 gives `kind: 850`, no events, the PO as reference document
  - BFC-R2 / FAX-R2.1, BFC-R5, R6, R10 (3.5): sample CSV and sample fax events equal the observed unfixed values for every field except those the fix changes. Pin the observed ids of fax cool, initial_pack and transform events and of CSV events (`evt-csv-<sha256(fileName|row|tlc)>`), which must not change. CSV rows with a readable 24-hour time or an empty time give the same ISO time. Files with no duplicate header give the same `headers` and `rows`
  - BFC-R7 / TE-R4.2 (3.6): `dataGaps(ds)` and `dataGaps` for each existing partner give today's gaps (read from the seed at test time and compared against the unfiltered result); a clean partner returns `count: 0`; `trace_lot` and `scope_shrink` return `NOT_FOUND` for an unknown TLC; `/api/gaps` without a partner id returns 200
  - BFC-R8 / TE-R2.2 (3.7): on seed 412 the location pounds of every (lot, location) pair, store counts, `scopeShrink` (2,544 lb at 25 stores for TLC-ROM-0412, 810 lb at 7 stores for TLC-GDK-3089) and the Hold Lists equal the unfixed values (inline expectations for the named figures, a serialized-output digest for the full tables). Harvest 4,200 and ship 4,200 at one farm stays 4,200; one receive and one ship at one location stays at the larger value
  - BFC-R12 / TE-R3.2 (3.8): seed mass-balance rows (ev-04266 flagged at 1,640 in and 1,734 out, the rest unflagged, same keys) and seed `dataGaps(ds)` equal the unfixed values; a transform with inputs flags exactly when output pounds exceed input by more than the tolerance
  - BFC-R13 / FX-9 (3.9): the existing golden comparison (`golden.test.ts`) is part of the run and `fixtures/golden/` is untouched
  - Property-based: `fast-check` properties over `arbAsn856` (parser totality and round trip unchanged), `arbSupplyDag` for trace results on datasets whose lots never repeat a CTE type at one location, and generated CSV rows with valid 24-hour times. Existing `x12.pbt.test.ts`, `trace.pbt.test.ts` and `x12-997.pbt.test.ts` run unchanged in this step
  - Run on the UNFIXED code: `pnpm vitest run packages/x12 packages/ingest packages/trace packages/export packages/core packages/mcp-server apps/web/app/api`
  - **EXPECTED OUTCOME**: all preservation tests PASS on the unfixed code (the new bug-condition tests from task 1 still fail, which is expected)
  - Mark complete when the tests are written, run, and passing on the unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.12 · BFC-R1..R12 · EDI-R1.1, EDI-R3.2, EDI-R4.1, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, TE-R4.2, FX-9_

- [x] 3. Fix the twelve core audit findings (BFC-R1..R13 · EDI-R1.1, EDI-R3.4, EDI-R5.2, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1)

  - [x] 3.1 Add warning codes and ST provenance, then map pack-level and extra lots in `asn856.ts` (BFC-R3 · EDI-R1.1, EDI-R3.4)
    - `packages/x12/src/types.ts`: add `'EXTRA_LOT_NOT_MAPPED'` and `'ZERO_QUANTITY'` to `X12WarningCode`; add `stControlNumber?: string` (ST02) to `Asn856`; extend `testing/arbAsn856.ts` `stripProvenance` to drop it so the round trip (PBT 1) still compares equal
    - `packages/x12/src/asn856.ts`: set `asn.stControlNumber = tx.st.el[1]`; add the pre-pass that gives each item with no own `REF*LT` the nearest ancestor's (`P`, then `O`, then `S`) and records used segment indexes; the three ancestor `skip` sites skip a segment only when it is not used; `readItem` takes the inherited segment, `lot = own ?? inherited`, `srcIndex` unchanged; a second `REF*LT` goes to `skip` with an `EXTRA_LOT_NOT_MAPPED` message naming the lot and the first lot, still recorded in `unknownSegments`
    - Add `packages/x12/src/bfc-core-audit.pbt.test.ts` (Property 3): lot on a random ancestor level, items without own lots, events equal the items with positive quantity with the ancestor's lot and own quantity. Unit cases: inheritance from `P`, `O` and `S`; own lot wins; extra-lot warning text; unused ancestor `REF*LT` still `UNKNOWN_SEGMENT`; items under an ignored shipment loop do not inherit; no lot anywhere keeps `MISSING_LOT`
    - _Bug_Condition: isBugCondition_R3(item) — no own lot and an ancestor lot, or more than one `REF*LT`_
    - _Expected_Behavior: Property 3 — inherited lot with own SN1 quantity; each extra lot warned with its code; `MISSING_LOT` kept when no lot exists_
    - _Preservation: Property 12 — items with own lots, count errors, unknown segments, missing parents, repeated lots (3.2)_
    - _Requirements: 2.6, 2.7, 2.8, 3.2 · BFC-R3 · EDI-R1.1, EDI-R3.2, EDI-R3.4_

  - [x] 3.2 Resolve TLC Source from the known lot and make X12 ids unique in `canonical.ts` (BFC-R1, BFC-R2 · EDI-R1.1, EDI-R5.2)
    - `AsnContext` gets optional `lots?: Lot[]`; build once `sourceOf: Map<tlc, string>` from lots whose `sourceLocationId` resolves, value `src.gln || src.id`; `kdes.tlc_source = sourceOf.get(item.lot) ?? (from.gln ?? from.id)` (D1)
    - Event id: `x12:` + `[ic.senderId, ic.controlNumber, asn.stControlNumber ?? '', asn.shipmentNumber, item.hlId].map(encodeURIComponent).join(':')`; no clock, no random value (D2). An over-long id keeps the existing `INVALID_EVENT` path
    - Update the doc comment above `asnToEvents`
    - Extend `bfc-core-audit.pbt.test.ts` (Properties 1 X12 half and 2): known lots get `gln || id`, unknown get the ship-from value; ids pairwise distinct, equal on re-mapping, different when ISA06, ISA13, ST02, BSN02 or an HL id changes
    - _Bug_Condition: isBugCondition_R1(asn, ds) and isBugCondition_R2(a, b)_
    - _Expected_Behavior: Property 1 and Property 2 — TLC Source of the known lot; ids identify the real event and are deterministic_
    - _Preservation: Property 12 — sample ASN output equal except `id` (3.1); mapper stays pure (2.2)_
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 3.1 · BFC-R1, BFC-R2 · EDI-R1.1, EDI-R5.2_

  - [x] 3.3 Emit no event for a zero SN1 quantity (BFC-R9 · EDI-R1.1)
    - `canonical.ts`: after the `MISSING_LOT` check, `item.quantity === 0` pushes `ZERO_QUANTITY` (message `<lot>: SN102 quantity is 0; no event produced`, positioned at the item's segment) and `continue`s
    - Extend `bfc-core-audit.pbt.test.ts` (Property 8): inserting zero-quantity items into a valid ASN leaves the other events equal when compared by lot
    - _Bug_Condition: isBugCondition_R9(item) — SN1 quantity 0_
    - _Expected_Behavior: Property 8 — no event, `ZERO_QUANTITY` naming the lot, other items unchanged_
    - _Preservation: Property 12 — positive quantities map as today (3.1)_
    - _Requirements: 2.16, 3.1 · BFC-R9 · EDI-R1.1_

  - [x] 3.4 Read N104 as a GLN only for N103 `UL` or none; reject an ASN with no usable GLN (BFC-R4 · EDI-R1.1)
    - `canonical.ts` `glnOf`: return `undefined` when `p.qualifier` is present and not `UL`; otherwise today's 13-digit test. The `NO_GLN` message names the qualifier when that is the reason
    - `packages/x12/src/ack997.ts` `build997`: a set with a `NO_GLN` warning has status `R` (it is only emitted on the early return that emits no event); group status and `ack997Status` follow from the existing rules
    - Update `packages/x12/src/ack-draft.test.ts` "extra warnings make it E": the `NO_GLN` case expects `R` (BFC-R4); keep the `E` case using `MISSING_LOT` as the extra warning; assert the 997 text still parses with `parse997`
    - Extend `bfc-core-audit.pbt.test.ts` (Property 4): any N103 other than `UL` with a 13-digit N104 never creates `loc-gln-` and gives no events
    - _Bug_Condition: isBugCondition_R4(party) — N103 present, not `UL`, N104 13 digits_
    - _Expected_Behavior: Property 4 — no GLN from N104, no `loc-gln-` location, draft 997 `R`_
    - _Preservation: Property 12 — `UL` and unqualified 13-digit N104 stay GLNs; unknown GLN still creates `loc-gln-<gln>` (3.3); existing "no GLN on N1" test unchanged_
    - _Requirements: 2.9, 2.10, 3.3, 3.10 · BFC-R4 · EDI-R1.1_

  - [x] 3.5 Pass the dataset's lots to the mapper in the MCP tool and the X12 route (BFC-R1 · EDI-R1.1)
    - `packages/mcp-server/src/index.ts` and `apps/web/app/api/ingest/x12/route.ts`: both `asnToEvents` calls pass `lots: ds.lots` next to `locations` and `products`
    - Add cases: `ingest_edi` still returns `ack997` and now returns the lot's TLC Source; the x12 route response for an ASN whose ship-from differs from the lot source carries the lot's `tlc_source`; a pack-level lot yields events and a 997 `A` or `E`; a DUNS ship-to yields no events and a 997 `R`
    - _Bug_Condition: isBugCondition_R1(asn, ds) at the callers_
    - _Expected_Behavior: Property 1 — callers supply the lot-to-source information_
    - _Preservation: Property 12 — existing route statuses, bodies and rate limits (3.5)_
    - _Requirements: 2.1, 2.2, 3.5 · BFC-R1 · EDI-R1.1_

  - [x] 3.6 Add `parseClock` and make `toIso` reject an unreadable time (BFC-R10 · FAX-R3)
    - `packages/ingest/src/common.ts`: `parseClock(text): Result<{h, m}, string>` for `H:mm`, `HH:mm` (h 0–23) and `h:mm AM/PM` (h 1–12, case-insensitive, optional space; 12 AM is 0, 12 PM is 12); other text is `err('time "<text>" is not a time I can read (use H:mm, HH:mm or h:mm AM/PM)')`
    - `toIso`: a non-empty trimmed `timeText` must pass `parseClock`, else `err`; empty or missing keeps the fallback to the time in the date text, then `defaultTime`. `fax.ts`, which never passes `timeText`, is unaffected
    - Unit table (`common.test.ts` or `bfc-core-audit.test.ts`): `0:00`, `23:59`, `24:00` error, `12:00 AM`, `12:30 pm`, `1:05PM`, `13:00 PM` error, `7:5` error, `07:30:15` error; `toIso` with and without `timeText`
    - _Bug_Condition: isBugCondition_R10(row) — non-empty time not matching the three forms_
    - _Expected_Behavior: Property 9 — readable forms read, others error, never midnight_
    - _Preservation: Property 12 — empty time keeps `00:00`; date forms, calendar check and ISO input unchanged (3.5)_
    - _Requirements: 2.17, 3.5 · BFC-R10 · FAX-R3_

  - [x] 3.7 Fix CSV TLC Source, time errors, CTE-aware mapping and duplicate headers (BFC-R5, BFC-R10, BFC-R11 · FAX-R3, FAX-R3.1)
    - `packages/ingest/src/csv.ts`: `ParsedCsv.duplicates: { header, key }[]`; `parseCsv` keeps the first column under its trimmed name, later duplicates get `<name> #<n>` (extended until unused), blank repeated header gets `Column <i+1>`, `headers` lists unique keys, rows built from them
    - `proposeMapping(headers, opts?: { cte?, duplicates? })` returns `{ mapping, unmapped, ambiguous }`; with `cte` the receive date headers (`daterecvd`, `datereceived`, `receiveddate`, `recvddate`) or ship date headers (`shipdate`, `dateshipped`) win over another CTE's date header, which moves to `unmapped`; no `cte` or no matching header keeps first-wins; `ambiguous` lists the original duplicate names
    - `applyMapping`: build `sourceOfLot` once per call from `ds.lots` and `ds.locations`; known lot sets `kdes.tlc_source = gln || id` merged with the reference document KDEs, unknown lot leaves it unset; parse `eventTime` with `parseClock` first and return `bad('BAD_VALUE', 'Row <n>: <message>', 'eventTime')`. The CSV event id stays `evt-csv-<sha256(fileName|row|tlc)>` (D3)
    - `apps/web/app/api/ingest/csv/route.ts`: call `proposeMapping(headers, { cte, duplicates: parsed.value.duplicates })` and return `ambiguous` in the preview JSON next to `unmapped`
    - Update `packages/ingest/src/csv.test.ts` "FAX-R3.4 …": the `kdes` expectation adds `tlc_source: 'loc-hollow-creek-plant-1'` (BFC-R5, comment cites it)
    - Add `packages/ingest/src/bfc-core-audit.pbt.test.ts` (Properties 1 CSV half, 9, 10): valid clocks in the three forms equal the 24-hour ISO; strings matching none give the row error; empty time gives `T00:00:00`; shuffled headers with both date columns always map receive to the received header; repeated headers keep every column and the value read is the mapped column's. Route test: preview with duplicate headers lists `ambiguous` and the CTE date header; `07:15 PM` row event time
    - _Bug_Condition: isBugCondition_R5(row, ds), isBugCondition_R10(row), isBugCondition_R11(file, cte)_
    - _Expected_Behavior: Properties 1, 9 and 10_
    - _Preservation: Property 12 — files without duplicates give the same `headers` and `rows`; CSV ids unchanged; no-CTE and no-match mapping unchanged (3.5)_
    - _Requirements: 2.11, 2.17, 2.18, 2.19, 3.5, 3.10 · BFC-R5, BFC-R10, BFC-R11 · FAX-R3, FAX-R3.1_

  - [x] 3.8 Add `harvest_location` to the fax cool event and make fax ship ids unique (BFC-R2, BFC-R6 · FAX-R2, FAX-R2.1)
    - `packages/ingest/src/fax.ts`: cool event KDEs gain `harvest_location = val('fieldName') || source?.name`, omitted when both are empty; not added to the ship event of the same page
    - `build(...)` hash stays `${tlc}|${cteType}|${eventTime}|${locationId}|${suffix}` and, only when `extra.toLocationId` or a reference document number exists, appends `|${toLocationId ?? ''}|${refNumber}`. Cool, initial_pack and transform ids are unchanged; every ship id changes once (D3)
    - Update `apps/web/app/api/gaps/route.test.ts` "BFA-R4 / GC-8 … confirmed fax cool event": the fixture `faxCool.kdes` gains `harvest_location: 'Marrow Field, Block 7'`; `coolKde` is `[]`, `after.length` is `before.length - 2`, `cooler` is `[]` (BFC-R6)
    - Extend `packages/ingest/src/bfc-core-audit.pbt.test.ts` (Properties 2 fax half and 5): two destinations always give two ids and the same input the same id; field name, source name or neither for `harvest_location`. End to end: confirm the sample fax on the seed dataset, merge into a session, run `dataGaps`, the cool-event gap is gone
    - _Bug_Condition: isBugCondition_R6(page, ds) and isBugCondition_R2(a, b) for fax ship events_
    - _Expected_Behavior: Property 5 and Property 2 — `harvest_location` set; one id per destination_
    - _Preservation: Property 12 — cool, pack and transform ids and all other KDEs, lots and warnings unchanged (3.5)_
    - _Requirements: 2.4, 2.5, 2.12, 3.5, 3.10 · BFC-R2, BFC-R6 · FAX-R2, FAX-R2.1_

  - [x] 3.9 Sum repeated same-CTE events in `locationsFor` (BFC-R8 · TE-R2.2)
    - `packages/trace/src/index.ts`: replace `lbByLot: Map<tlc, number>` by `Map<tlc, Map<CteType, number>>`; add `lbOf(e, t)` per CTE type; a lot's pounds at a location are the maximum over CTE types of the per-CTE sums. Update the doc comment (harvest 4,200 + ship 4,200 at a farm is 4,200; two 54 lb receipts at a store are 108)
    - Update `packages/trace/src/trace.pbt.test.ts` "BFA-R5 / TE-R2 … today's formula": the oracle `m.set(tlc, Math.max(m.get(tlc) ?? 0, lb))` becomes per-CTE sum then max across CTE types; a comment names BFC-R8
    - Add `packages/trace/src/bfc-core-audit.pbt.test.ts` (Property 7): adding a copy (new id) of a receive event of a traced lot at its location raises that location's pounds by the copy's pounds whenever receives dominate and never lowers it
    - If the generated oracle exposes a case the seed lacks, record it in `exploration-results.md` under a "Post-fix findings" heading
    - _Bug_Condition: isBugCondition_R8(trace, L, tlc) — two same-CTE events at one location for one lot_
    - _Expected_Behavior: Property 7 — sum within a CTE type, maximum across CTE types_
    - _Preservation: Property 12 — seed location pounds, store counts, `scopeShrink` and Hold Lists identical (3.7); `trace.test.ts` "harvest and ship of the same pounds is not doubled" unchanged_
    - _Requirements: 2.15, 3.7, 3.10 · BFC-R8 · TE-R2.2_

  - [x] 3.10 Report a transform with no inputs as unknown (BFC-R12 · TE-R3.2)
    - `packages/core/src/api.ts`: `MassBalanceRow` gets `unknownReason: z.string().optional()`; existing `api.test.ts` cases still parse
    - `packages/trace/src/index.ts` `massBalanceRow`: when `!e.lots.some(l => l.role === 'input')` return `{ ...row, flagged: false, status: 'unknown', unknownLbTlcs: [...unknown], unknownReason: 'no input lots recorded' }`, before the pounds check (D8); rows of transforms with inputs keep today's keys
    - `packages/trace/src/gaps.ts`: the `mass_balance_unknown` message uses `row.unknownReason` when present (`Mass balance of transformation <id> at <where> could not be checked: no input lots recorded`), else today's text
    - Extend `packages/trace/src/bfc-core-audit.pbt.test.ts` (Property 11): removing every input line of a transform gives `unknown` and `flagged: false`; transforms with inputs and pounds keep the existing flag property
    - _Bug_Condition: isBugCondition_R12(e) — transform with no input line_
    - _Expected_Behavior: Property 11 — `unknown`, not flagged, reason "no input lots recorded", listed as a gap_
    - _Preservation: Property 12 — seed mass-balance rows (ev-04266 flagged at 1,640 in, 1,734 out) and seed gaps identical (3.8); gain above tolerance still flags (2.21)_
    - _Requirements: 2.20, 2.21, 3.8 · BFC-R12 · TE-R3.2_

  - [x] 3.11 Return `NOT_FOUND` for an unknown partner from `dataGaps`, the MCP tool and `/api/gaps` (BFC-R7 · GC-R2.1, TE-R4.2)
    - `packages/trace/src/gaps.ts`: overloads `dataGaps(ds): DataGap[]` and `dataGaps(ds, partnerId): Result<DataGap[], TraceError>`; unknown partner is `err({ code: 'NOT_FOUND', message: 'No trading partner <id>' })`, a clean partner is `ok([])`
    - `packages/mcp-server/src/index.ts` `list_data_gaps`: no partner id calls `dataGaps(ds)`; with one it returns `fail(r.error.message, { code: r.error.code })` on error, the shape `trace_lot` uses. The tool description is not edited
    - `apps/web/app/api/gaps/route.ts`: `GET` and `POST` branch on `partnerId === undefined`; an error becomes `jsonError(404, 'NOT_FOUND', r.error.message)`. No other caller passes a partner id (`apps/web/lib/crew/run.ts:209` passes `{}`)
    - Update existing assertions (BFC-R7): `trace.test.ts` "filters to one partner" unwraps the `Result` with the same expectations and `dataGaps(gapsDs(), 'tp-unknown')` expects `{ ok: false, error: { code: 'NOT_FOUND' } }`; `packages/mcp-server/src/server.test.ts` "GC-8: list_data_gaps …" unwraps `dataGaps(ds, 'tp-fernhollow-root-co')`; `apps/web/app/api/gaps/route.test.ts` `GET …?partnerId=tp-nobody` expects 404 and `error.code = 'NOT_FOUND'`
    - Extend `packages/trace/src/bfc-core-audit.pbt.test.ts` (Property 6): ids outside `ds.partners` give `NOT_FOUND`, each seed partner gives `ok`. Add POST with an unknown partner to the route test
    - _Bug_Condition: isBugCondition_R7(partnerId, ds) — partner id given and not in the dataset_
    - _Expected_Behavior: Property 6 — `NOT_FOUND` from `dataGaps`, the MCP tool and both route methods_
    - _Preservation: Property 12 — no partner id, existing partner and clean partner give today's results; `trace_lot` and `scope_shrink` keep `NOT_FOUND` for an unknown TLC (3.6)_
    - _Requirements: 2.13, 2.14, 3.6, 3.10 · BFC-R7 · GC-R2.1, TE-R4.2_

  - [x] 3.12 Check the golden files and the constraints (BFC-R13 · FX-9, TE-R7)
    - Run `golden.test.ts` with `fixtures/golden/` untouched. IF it fails, THEN write the exact proposed diff to `docs/kiro-evidence/16-golden-patch.diff` and leave the golden file as is
    - Confirm no dependency was added (`package.json` files and `pnpm-lock.yaml` unchanged), no `any`, no non-null assertions outside tests, `packages/*` free of I/O, no file edited outside the allowed paths, no assertion removed
    - _Preservation: Property 12_
    - _Requirements: 3.9, 3.10, 3.11, 3.12, 3.13 · BFC-R13 · FX-9, TE-R7, product rules 1 and 4_

  - [x] 3.13 Run the full tests of the changed packages (BFC-R1..R12 · EDI-R1.1, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1)
    - Run `pnpm vitest run packages/x12 packages/ingest packages/trace packages/export packages/core packages/mcp-server apps/web` and fix any failure in the production code, not in the tests (the only test edits are the ones listed in the sub-tasks above)
    - _Requirements: 3.10, 3.11 · BFC-R1..R12 · EDI-R1.1, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1_

  - [x] 3.14 Verify the bug condition exploration tests now pass (BFC-R1..R12 · EDI-R1.1, EDI-R3.4, EDI-R5.2, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1)
    - **Property 1: Expected Behavior** - The twelve audit findings are fixed
    - **IMPORTANT**: re-run the SAME tests from task 1. Do NOT write new tests
    - Run `pnpm vitest run packages/x12/src/bfc-core-audit.test.ts packages/ingest/src/bfc-core-audit.test.ts packages/trace/src/bfc-core-audit.test.ts packages/mcp-server/src/bfc-core-audit.test.ts apps/web/app/api/gaps/bfc-core-audit.route.test.ts`
    - **EXPECTED OUTCOME**: every test PASSES (confirms the bugs are fixed)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.15, 2.16, 2.17, 2.18, 2.19, 2.20, 2.21 · BFC-R1..R12 · EDI-R1.1, EDI-R3.4, EDI-R5.2, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1_

  - [x] 3.15 Verify the preservation tests still pass (BFC-R1..R12 · EDI-R1.1, EDI-R3.2, EDI-R4.1, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, TE-R4.2, FX-9)
    - **Property 12: Preservation** - Everything outside the twelve bug conditions is unchanged
    - **IMPORTANT**: re-run the SAME tests from task 2. Do NOT write new tests
    - Run `pnpm vitest run packages/x12/src/bfc-core-audit.preservation.test.ts packages/ingest/src/bfc-core-audit.preservation.test.ts packages/trace/src/bfc-core-audit.preservation.test.ts packages/mcp-server/src/bfc-core-audit.preservation.test.ts apps/web/app/api/gaps/bfc-core-audit.preservation.route.test.ts` and `pnpm vitest run packages/export`
    - **EXPECTED OUTCOME**: every test PASSES (confirms no regressions, seed outputs and golden comparison unchanged)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9 · BFC-R1..R12 · EDI-R1.1, EDI-R3.2, EDI-R4.1, FAX-R2, FAX-R3, TE-R2.2, TE-R3.2, TE-R4.2, FX-9_

- [x] 4. Re-run everything (BFC-R13 · EDI-R1.1, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1)
  - Run, in order, from the workspace root: `pnpm vitest run` (all unit, property, golden and SQL parity tests, TE-R7), then the e2e suite `cd apps/web && pnpm exec playwright test --reporter=line` if the environment allows it. Report any test that could not run and why
  - Confirm the final list of edited existing assertions equals the design table "Changed Existing Assertions" and nothing else
  - Update `exploration-results.md` with a "After the fix" section: each BFC ID, the task 1 counterexample, and the now-passing result
  - _Requirements: 3.9, 3.10, 3.11, 3.12, 3.13 · BFC-R13 · EDI-R1.1, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1_

- [x] 5. Checkpoint - Ensure all tests pass (BFC-R13 · EDI-R1.1, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1)
  - Run `pnpm typecheck`, then `pnpm test`
  - Every command passes, including `golden.test.ts` with `fixtures/golden/` unchanged. IF a golden comparison fails, THEN write `docs/kiro-evidence/16-golden-patch.diff` and leave the golden file as is. Never weaken a test to make a run pass. No new dependencies. No git commit or push
  - Ask the user if questions arise
  - _Requirements: 3.9, 3.10, 3.11, 3.12, 3.13 · BFC-R13 · EDI-R1.1, FAX-R3, TE-R2.2, TE-R3.2, GC-R2.1, product rules 1 and 4_

- [x] 6. Fix the NO_GLN qualifier message and reject every no-event warning in the draft 997 (BFC-R4 · EDI-R1.1)
  - `packages/x12/src/canonical.ts`: the NO_GLN message tested the id with `/^\\d{13}$/` inside the template literal, which matches a backslash and a `d`; use `/^\d{13}$/` so a qualifier-9 party gets `N103 is "9", not UL`
  - `packages/x12/src/ack997.ts`: `NO_GLN` and `BAD_DATE` are the only warnings `asnToEvents` emits on its early return with no event, so both make the set `R` (AK5 R). Per-item drops (`MISSING_LOT`, `ZERO_QUANTITY`, `EXTRA_LOT_NOT_MAPPED`) leave other items mapped and stay `E`
  - Tests (`bfc-core-audit.test.ts`, `ack-draft.test.ts`): the message names the N103 qualifier (fails on the previous code), the generic message for a non-13-digit N104, `BAD_DATE` gives `R`, per-item drops stay `E`
  - Run `pnpm vitest run packages/x12 apps/web/app/api/ingest/x12 packages/mcp-server`, `pnpm typecheck`, `pnpm test`
  - _Requirements: 2.9, 2.10 · BFC-R4 · EDI-R1.1_
