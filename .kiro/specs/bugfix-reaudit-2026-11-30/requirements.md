# Requirements Document

Bugfix spec (bug condition methodology). Stored as `requirements.md` at the user's request rather than `bugfix.md`; see `.config.kiro`. Precedent: `.kiro/specs/bugfix-auditor-2026-11-30`.

## Introduction

This spec fixes the four "New findings" of the fda-auditor re-audit of 2026-11-30 (`docs/kiro-evidence/10-fda-auditor-reaudit.md`). The re-audit found the engine and export results for scenario 0412 equal to `fixtures/golden`. The defects are in edge cases the seed does not contain:

- Hold Lists count receipts per (location, TLC), not per shipment, so a shipment with no recorded receipt disappears from the list when another shipment of the same lot to the same site was received (`packages/export/src/holds.ts:60–63`).
- Chat intake stores the TLC Source as the location's name (`packages/ingest/src/chat/confirm.ts:138`). The export lookup resolves only a GLN or a location id (`packages/export/src/lookup.ts:23`), so column 11 and the template's TLC Source columns lose the GLN. Reading the code found the same defect in fax intake (`packages/ingest/src/fax.ts:240–241`).
- The template's `dated()` (`packages/export/src/template.ts:60`) falls back to the event day only when a date KDE is absent, not when it is blank, while `dataGaps` treats a blank KDE as missing (`packages/trace/src/gaps.ts:59`, `!e.kdes[k]?.trim()`).
- The rule that unconfirmed chat data never becomes a record (product rule 2) was not verified at the caller.

Requirement IDs are `BFR-R1` to `BFR-R5`. Each clause names its BFR requirement and the original requirements it relates to, from `.kiro/specs/recall-action-pack` (RA-), `chat-intake` (CHAT-), `fda-template-export` (FXT-), `fda-export` (FX-), `fax-ingest` (FAX-), `trace-engine` (TE-) and `ghost-crew-agents` (GC-). Clauses use EARS wording: WHEN for event-driven, IF for unwanted conditions, WHERE for optional features, and unconditional SHALL for ubiquitous requirements.

| BFR ID | Re-audit finding | Relates to |
|--------|------------------|------------|
| BFR-R1 | 1. Hold list counts per (location, TLC), not per shipment | RA-R2.2, RA-R2.3, RA-R9.1, FX-R6, TE-R2, product rule 1 |
| BFR-R2 | 2. Chat (and fax) TLC Source stored as a name | CHAT-R9.7, FAX-R2.1, FX-R1.2, FXT-R3.5 |
| BFR-R3 | 3. Blank date KDE written as an empty date | FXT-R4.1, FXT-R3.11, TE-R4, GC-8 |
| BFR-R4 | 4. Chat confirmation gate not verified at the caller | CHAT-R7.5, CHAT-R8.2, CHAT-R9, CHAT-R10.6, FAX-R1.3, FAX-R2.1, product rule 2 |
| BFR-R5 | Constraints that apply to every fix | RA-R9, FX-9, TE-R7, product rules 1 and 4 |

### Design decisions (recommended options, taken without asking, per the request)

- **D1 Shipment matching key.** A receive line matches a ship line when all of these hold: same TLC; the ship's `toLocationId` is the receive's `locationId`; the ship-from is equal (`fromLocationId` of the receive; `fromLocationId ?? locationId` of the ship, the rule the template uses for Shipping, FXT Assumption 8); and the reference document number is equal (`kdes.ref_doc_number`, trimmed, a missing or blank value compared as `''`). Matching is one-to-one. Ship lines and receive lines with the same key are paired in event-time order, then by event id (code-unit comparison), so the result is deterministic. Units are not part of the key, because a receipt may be recorded in another unit than the shipment.
- **D2 What counts.** Every receive line at a Hold Location counts, matched or not, as today. A ship line to a Hold Location counts only when no receive line matches it. So a ship + receive pair still counts once, and a shipment with no receipt is never hidden by another shipment's receipt.
- **D3 `scopeShrink` uses the same rule.** RA Assumption 2 states that the Hold List rule is the rule `scopeShrink` uses (FX-R6), and `packages/export/src/holds.test.ts` ("FX-R6: store count and summed store pounds equal scopeShrink lotLevel") ties them. `scopeShrink` (`packages/export/src/scope.ts:50–63`) has the same per-(lot, store) rule, so it gets the same fix through one shared pure helper in `packages/export`. Leaving it would make the hold-list pounds and the scope-shrink pounds disagree on the bug condition.
- **D4 `HoldLine.via`.** A Hold Line can now sum receive lines and unmatched ship lines. `via` (`packages/core/src/api.ts:200`) stays `receive` when every counted line is a receive and `ship` when every counted line is a ship, and gets the added value `receive_and_ship` for a mix. This widens the enum and removes, renames or retypes no other field. No UI component reads `via`; the CSV and HTML renderers do not write it.
- **D5 TLC Source value.** Intake stores `location.gln ?? location.id`, the value X12 intake already stores (`packages/x12/src/canonical.ts:87`) and the seed stores (GLN). `lookup().source` is not extended to resolve names, because names are not unique keys. Events already held in a visitor's session keep their old value until the session is purged (24 hours, security rules); no migration is written.
- **D6 Fax intake is included in BFR-R2.** `extractionToEvents` sets `kdes.tlc_source = source.name` (`packages/ingest/src/fax.ts:241`) on the cool, ship and batch-card events it builds. The defect and its fix are the same as for chat, so it is fixed in the same requirement.
- **D7 No confidence threshold at confirmation.** The re-audit noted that `batchCardToEvents` accepts unedited low-confidence values. The human confirmation is the click on Confirm after review; low-confidence fields are flagged before it (FAX-R1.4, CHAT-R8.5). No threshold is added, so the confirm behaviour for valid input is unchanged.
- **D8 Specs that encode the defect.** CHAT-R9.7 says `tlc_source` is "the transformation location's name", and RA Assumption 2 and RA-R2.2 state the per-(location, TLC) rule. These clauses SHALL be updated to the corrected behaviour as part of the fix. The tests that assert the old values are listed in 3.12 and are the only existing assertions this spec allows to change.

### Bug conditions

```pascal
FUNCTION isBugCondition_R1(trace, ds, L, tlc)     // L a Hold Location, tlc a listable lot
  RETURN EXISTS r IN receiveLines(ds, L, tlc)
     AND EXISTS s IN shipLines(ds, L, tlc): s is matched by no receive line (D1)
END FUNCTION

FUNCTION isBugCondition_R2(input)                  // a confirmed chat batch card or fax page
  RETURN the event built from input gets kdes.tlc_source
     AND the source location's name differs from its GLN ?? id
END FUNCTION

FUNCTION isBugCondition_R3(e, k)                   // k the date KDE of e's CTE: harvest_date, cooling_date, pack_date
  RETURN e.kdes[k] IS DEFINED AND trim(e.kdes[k]) = ''
END FUNCTION

FUNCTION isBugCondition_R4(path)                   // any server route or UI path
  RETURN path adds an event or lot to the session (appendDelta) or a server-held record
     AND the data did not come from POST /api/ingest/confirm after the user clicked Confirm
END FUNCTION
```

Fix checking: for every input where `isBugCondition_Rn` holds, the fixed function F' satisfies the clauses 2.x of the same BFR ID. Preservation checking: for every input where no bug condition holds, F'(X) = F(X). That covers the Hold Lists (lines, totals, order, CSV and HTML output), `scopeShrink`, the sortable rows, the template sheets, the data gaps and the confirm responses.

### Concrete counterexamples

- R1 (hand-built): DC `D` ships 10 CA of `FIN-1` to store `S` on `ASN-1` and 6 CA of `FIN-1` to `S` on `ASN-2`. `S` records only the receive of `ASN-1` (10 CA). Today the Hold List of `S` shows 10 CA from 1 event; the 6 CA of `ASN-2` are left on the shelf. Expected: 16 CA from 2 events, `via = receive_and_ship`. Seed 412 has no instance: all 2,251 ship lines to a DC or store have a matching receive line under D1 (one receive line has no ship). Hold Lists, `scopeShrink` (2,544 lb at affected stores) and the golden files are therefore unchanged.
- R2: the sample batch card (CHAT A1) at Hollow Creek Plant 1 gives `tlc_source = 'Hollow Creek Plant 1'`. Column 11 of its output rows shows `Hollow Creek Plant 1`, not `Hollow Creek Plant 1 (GLN 0999900000017)`. On the template's Transformation tab the name lands in the TLC Source Reference column and the TLC Source description columns stay empty. Fax: confirming the TLC-ROM-0412 cooling record gives `tlc_source = 'Marrow Field'` (asserted today at `packages/ingest/src/fax.test.ts:84`), not the Marrow Field GLN `0999900000121`.
- R3: a `cool` event with `kdes.cooling_date = ' '` is written to the template's Cooling Date as `' '` (an empty-looking cell), while `dataGaps` reports `cooling_date` missing. Expected: the event day in `mm/dd/yyyy`.
- R4: no counterexample found by reading the code. `POST /api/ingest/chat/demo` returns a pending extraction with no `events` or `lots` (`apps/web/app/api/ingest/chat/demo/route.ts:22–27`). The Telegram and WhatsApp routes only queue pending entries (`apps/web/lib/server/chat-webhook.ts:37–49`). The inbox route only lists entries (`apps/web/app/api/ingest/chat/inbox/route.ts:15`). In the UI, `appendDelta` is called only in confirm handlers bound to a button click (`apps/web/components/intake/ChatIntake.tsx:100–126`, button at line 283; `apps/web/components/intake/Intake.tsx:139`, `173–178`, `289–302`, buttons at lines 260 and 365). No test proves this; BFR-R4 adds the tests.

## Glossary

- **Hold Location, Hold Line, Counted Event**: as in `.kiro/specs/recall-action-pack/requirements.md`.
- **Ship line / receive line**: one `EventLot` of a `ship` event whose `toLocationId` is a Hold Location, or of a `receive` event whose `locationId` is a Hold Location, for a listable lot.
- **Matched ship line**: a ship line paired with a receive line under D1.
- **Partial receipt**: a (Hold Location, TLC) with at least one receive line and at least one unmatched ship line.
- **TLC Source value**: the `kdes.tlc_source` string an intake path writes on an event.
- **Blank KDE**: a KDE whose value is `''` or only whitespace.
- **Confirmation gate**: the rule that an event or lot from chat or fax intake enters the session only through `POST /api/ingest/confirm` after the user clicks Confirm.
- **F / F'**: the code before and after the fix.

## Requirements

### Bug Analysis

#### Current Behavior (Defect)

1.1 [BFR-R1 · RA-R2.2, FX-R6] WHEN Hold Lists are built and a Hold Location has at least one receive line of a listable lot and also a ship line of that lot that no receive matches THEN the system counts only the receive lines and drops the unmatched shipment's quantity and pounds, because the counted events are chosen per (location, TLC) (`packages/export/src/holds.ts:60–63`)

1.2 [BFR-R1 · RA-R2.1] WHEN that happens THEN the Hold Line's event ids, ship-from, reference document type and number, received date/time and the Hold List totals omit the unmatched shipment

1.3 [BFR-R1 · FX-R6] WHEN `scopeShrink` computes pounds per (lot, store) for a store with a partial receipt THEN the system takes the receive pounds and drops the unmatched shipment's pounds (`packages/export/src/scope.ts:63`)

1.4 [BFR-R1 · RA-R9.1] WHEN the Hold List properties run THEN the generator (`packages/export/src/holds.testing.ts:15–42`) never makes two shipments of one lot to one location with only some receipts, and the reference model (`holds.testing.ts:74–79`) encodes the per-(location, TLC) rule, so the defect passes every property

1.5 [BFR-R2 · CHAT-R9.7, FX-R1.2] WHEN a chat batch card is confirmed THEN the system stores `kdes.tlc_source` as the location's name (`packages/ingest/src/chat/confirm.ts:138`), and the sortable export's column 11 shows the name without its GLN

1.6 [BFR-R2 · FXT-R3.5] WHEN such an event is written to the FDA template THEN the TLC Source description columns stay empty and the TLC Source Reference column holds the location name, because `lookup().source` resolves only a GLN or a location id

1.7 [BFR-R2 · FAX-R2.1, FX-R1.2] WHEN a fax page is confirmed and its lot has a source location THEN the system stores `kdes.tlc_source` as that location's name (`packages/ingest/src/fax.ts:241`) on the cool, ship and batch-card events it creates, with the same effect on column 11 and the template

1.8 [BFR-R3 · FXT-R4.1] WHEN a template row is written for a `harvest`, `cool` or `initial_pack` event whose date KDE (`harvest_date`, `cooling_date`, `pack_date`) is blank THEN the system writes the blank value as the CTE date instead of the event day (`packages/export/src/template.ts:60`, `kde ?? eventDay(...)`)

1.9 [BFR-R3 · TE-R4, GC-8] WHEN the same event is checked by `dataGaps` THEN the system reports the KDE as missing (`packages/trace/src/gaps.ts:59`), so the gaps list and the template disagree

1.10 [BFR-R4 · CHAT-R7.5, CHAT-R8.2, product rule 2] WHEN chat data is sent to the demo, Telegram or WhatsApp route, or read from the inbox route THEN no test proves that no event or lot is returned or merged, and no UI test proves that the session gains no event before the user clicks Confirm

#### Expected Behavior (Correct)

2.1 [BFR-R1 · RA-R2.2, FX-R6] WHEN Hold Lists are built THEN the system SHALL count, for each Hold Location and listable lot, every receive line and every ship line that no receive line matches under D1, and SHALL NOT count a matched ship line

2.2 [BFR-R1 · RA-R2.2] FOR ALL traces and datasets and for every Hold Location, listable lot and Unit of Measure, THE Hold Line quantity SHALL equal the sum of that lot's receive-line quantities in that unit at that location plus the sum of its unmatched ship-line quantities in that unit to that location (conservation property). On the counterexample the Hold Line of `S` SHALL be 16 CA from 2 events

2.3 [BFR-R1 · RA-R2.1, RA-R2.4] WHEN a Hold Line counts an unmatched ship line THEN the system SHALL include that ship's event id, ship-from, reference document type and number, and event time in the Hold Line fields by the existing rules, and SHALL mark the pounds unknown when any counted line lacks `quantityLb`

2.4 [BFR-R1 · RA-R2.1] WHEN a Hold Line counts both receive lines and unmatched ship lines THEN the system SHALL set `via` to `receive_and_ship` (D4)

2.5 [BFR-R1 · RA-R2.3] THE set of (location, TLC) pairs of the Hold Lines SHALL CONTINUE TO equal the set of (Hold Location, listable lot) pairs with at least one receive line or ship line, because every such pair has at least one counted line under 2.1

2.6 [BFR-R1 · FX-R6] WHEN `scopeShrink` computes pounds per (lot, store) THEN the system SHALL apply the same counting as 2.1 through one shared pure helper, so that the summed store pounds of the Hold Lists equal `scopeShrink` lot-level pounds on every dataset

2.7 [BFR-R1 · RA-R9.1] THE Hold List property generator SHALL also produce partial receipts: some ship + receive pairs duplicated with a new reference document number whose receive is then dropped. The reference model SHALL implement D1 and D2 with plain loops, independent of `holds.ts`. A new conservation property SHALL check 2.2 directly, with a positive control that at least one generated case had a partial receipt. Every existing property, assertion and positive control SHALL stay

2.8 [BFR-R1 · RA-R9.3] THE system SHALL have a unit test with two shipments of one lot to one store and one receipt (the counterexample) that fails on F and passes on F', for the Hold Lists and for `scopeShrink`

2.9 [BFR-R2 · CHAT-R9.7, FX-R1.2] WHEN a chat batch card is confirmed THEN the system SHALL store `kdes.tlc_source` as the transformation location's GLN, or its id when it has no GLN, and never its name (D5)

2.10 [BFR-R2 · FAX-R2.1, FX-R1.2] WHEN a fax page is confirmed and its lot has a source location THEN the system SHALL store `kdes.tlc_source` as that location's GLN, or its id when it has no GLN (D6)

2.11 [BFR-R2 · FX-R1.2, FXT-R3.5] WHEN a chat-confirmed transform is exported THEN column 11 of its output rows SHALL read `Hollow Creek Plant 1 (GLN 0999900000017)` for the sample card, and the template's Transformation tab SHALL fill the TLC Source description columns from that location and put `GLN 0999900000017` in the TLC Source Reference column. A regression test SHALL build this through `batchCardToEvents`, `buildRows` and the template builder

2.12 [BFR-R2 · CHAT-R9.7] THE text of CHAT-R9.7 SHALL be updated to say `tlc_source` is the transformation location's GLN, or its id when it has no GLN (D8)

2.13 [BFR-R3 · FXT-R4.1] WHEN a template row is written and the CTE's date KDE is absent or blank THEN the system SHALL write the event day as the FDA Date, using the same blank test as `dataGaps` (`!value?.trim()`)

2.14 [BFR-R3 · FXT-R4.1] THE system SHALL have a regression test with an empty-string and a whitespace-only `harvest_date`, `cooling_date` and `pack_date`, each expecting the event day in `mm/dd/yyyy`

2.15 [BFR-R4 · CHAT-R8.1, CHAT-R8.2] THE system SHALL have a route test showing that `POST /api/ingest/chat/demo` with the sample card responds with a pending extraction that has no `events`, `lots` or `locations` key, and leaves the inbox unchanged

2.16 [BFR-R4 · CHAT-R9.4, FAX-R2.1] THE system SHALL have a route test showing that the same extraction, sent to `POST /api/ingest/confirm` with `kind: 'chat'`, `cteChoice` and the fields and lots given explicitly, is what returns the Transformation event and its new lots

2.17 [BFR-R4 · CHAT-R6.7, CHAT-R7.5] THE system SHALL have route tests showing that a verified Telegram or WhatsApp delivery responds only `{ accepted }` and that the inbox route responds only `{ entries }`, with no event or lot in either body

2.18 [BFR-R4 · CHAT-R10.6, product rule 2] THE system SHALL have a Playwright test in `apps/web/e2e/chat-intake.spec.ts` showing that after the sample card is sent and the review form is shown, the browser session holds no new event until Confirm is clicked, and holds the Transformation after it

2.19 [BFR-R4 · product rule 2] IF any of these tests, or reading the routes and the UI, finds a path where chat or fax data reaches the session or a server-held record without the confirm route and a Confirm click, THEN that path SHALL be fixed so the data stays pending until confirmed, and the fix SHALL be recorded in the spec folder

#### Unchanged Behavior (Regression Prevention)

3.1 [BFR-R1 · RA-R2.2] WHEN every ship line to a Hold Location is matched by a receive line, or a (Hold Location, TLC) has no receive line THEN the system SHALL CONTINUE TO return exactly the Hold Lines it returns today (receives only, or ships only), with identical fields and `via` values

3.2 [BFR-R1 · RA-R1, TE-R2, product rule 1] THE system SHALL CONTINUE TO take Hold Locations and listable lots only from the trace result. The fix SHALL change which ship and receive lines count, never which locations or lots are in scope

3.3 [BFR-R1 · RA-R1.6, RA-R1.7, RA-R2.6, RA-R2.7, RA-R3, RA-R4] THE system SHALL CONTINUE TO give empty lists the no-receipt note, order lists and lines as today, compute totals from the list's own lines, be deterministic, and render CSV and HTML with the same columns and layout

3.4 [BFR-R1 · FX-R6, PBT 8] WHEN `scopeShrink` runs on seed 412 THEN the system SHALL CONTINUE TO return the same `lotLevel` and `skuLevel` stores, lots and pounds (2,544 lb received at affected stores), and scope monotonicity (PBT 8) SHALL CONTINUE TO hold. The 27 seed Hold Lists SHALL CONTINUE TO be identical

3.5 [BFR-R2 · CHAT-R9.4–R9.12] WHEN a chat batch card is confirmed THEN the system SHALL CONTINUE TO return the same event id, CTE, lots, quantities, pounds, confidence, `rawRef`, reference document KDEs, new lots and warnings as today. Only the value of `kdes.tlc_source` changes. The event id SHALL CONTINUE TO be derived from content that excludes `tlc_source`, so confirming twice still gives the same id

3.6 [BFR-R2 · FAX-R2, CHAT-R9.2] WHEN a fax page is confirmed THEN the system SHALL CONTINUE TO return the same events, ids, KDEs other than `tlc_source`, lots and warnings as today

3.7 [BFR-R2 · FX-R1.2, FXT-R3.5] WHEN an event already carries a GLN or a location id as `tlc_source` (seed, X12, CSV) THEN the sortable rows and template cells SHALL CONTINUE TO be written as today. `lookup().source` SHALL CONTINUE TO resolve by GLN, then by id, and SHALL CONTINUE TO write an unresolved value as given

3.8 [BFR-R3 · FXT-R4.2, FXT-R4.3] WHEN a date KDE is a non-blank value THEN the template SHALL CONTINUE TO convert a `YYYY-MM-DD` value to `mm/dd/yyyy` and write any other value as recorded, and WHEN the KDE is absent THEN the template SHALL CONTINUE TO write the event day. Shipping, Receiving and Transformation dates SHALL CONTINUE TO use the event day

3.9 [BFR-R3 · FX-R1.2] THE sortable spreadsheet's column 14 SHALL CONTINUE TO be written as today; this spec does not change it

3.10 [BFR-R4 · CHAT-R6, CHAT-R7, CHAT-R8, CHAT-R9] WHEN chat routes and the confirm route receive valid or invalid input THEN they SHALL CONTINUE TO return today's status codes, bodies, rate limits and validation, and the UI SHALL CONTINUE TO flag low-confidence fields and require the Confirm click (D7)

3.11 [BFR-R5 · FX-9] THE files under `fixtures/golden/` SHALL NOT be edited, regenerated or bypassed (no skipped test, no alternative fixture path, no workaround for the `guard-golden-fixtures` hook). No golden change is expected: seed 412 has no partial receipt, no chat- or fax-confirmed event and no blank date KDE. IF a golden comparison fails after a fix, THEN the implementation SHALL write the exact expected change to `.kiro/specs/bugfix-reaudit-2026-11-30/golden-change.md` for a human to apply, and SHALL leave the golden file as is

3.12 [BFR-R5 · RA-R9, CHAT-R12] THE existing tests and properties SHALL CONTINUE TO pass and SHALL NOT be weakened. The only assertions allowed to change are those that encode the defect: `packages/ingest/src/chat/confirm.test.ts:42` and `packages/ingest/src/chat/confirm.pbt.test.ts:43` (`tlc_source` equals the location name), `packages/ingest/src/fax.test.ts:84` (`tlc_source: 'Marrow Field'`), and the per-(location, TLC) rule in the reference model `refHolds` (`packages/export/src/holds.testing.ts:74–79`). Each SHALL be changed to the corrected value or rule, never removed. RA Assumption 2, RA-R2.2 and the `HoldLine` schema in the recall-action-pack design SHALL be updated to match (D8)

3.13 [BFR-R5 · all] WHEN a fix is implemented THEN the system SHALL have at least one regression test for that BFR requirement that fails on F and passes on F', named with its BFR and original requirement IDs (BFR-R4 adds tests for behaviour that already holds, so its tests pass on F as well)

3.14 [BFR-R5 · tech rules] THE fixes SHALL add no dependency. They SHALL keep `packages/*` pure (no I/O), return `Result` instead of throwing where they can fail, and use no `any` and no non-null assertions outside tests. Every existing unit, property, SQL parity (TE-R7) and e2e test SHALL CONTINUE TO pass

3.15 [BFR-R5 · product rules 1 and 4] THE counted shipments, TLC Source values and fallback dates SHALL be computed at runtime from the dataset and SHALL NOT be hardcoded for scenario 0412. Recall scope SHALL CONTINUE TO come only from the trace engine

3.16 [BFR-R5 · security] THE fixes SHALL CONTINUE TO pass every new cell value (hold-list fields, column 11, template TLC Source cells and dates) through the Neutraliser, SHALL CONTINUE TO leave non-applicable cells empty rather than "N/A", and SHALL make no git commit or push
