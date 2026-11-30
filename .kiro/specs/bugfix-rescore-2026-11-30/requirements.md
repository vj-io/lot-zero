# Requirements Document

Bugfix spec (bug condition methodology). Stored as `requirements.md` at the user's request rather than `bugfix.md`; see `.config.kiro`. Precedent: `.kiro/specs/bugfix-reaudit-2026-11-30`.

## Introduction

This spec fixes ten findings from a judge's re-score of the live app, reproduced on a production build at 1440x900. Requirement IDs are `BFS-R1` to `BFS-R10`, one per finding. Sub-clauses carry the same ID with a suffix, such as `BFS-R5.2`. Clauses use EARS wording: WHEN for event-driven, IF for unwanted conditions, unconditional SHALL for ubiquitous requirements.

| BFS ID | Finding | Area |
|--------|---------|------|
| BFS-R1 | CSV sample creates false "missing ship_to" gaps and missing source chips | `packages/ingest`, `packages/trace` |
| BFS-R2 | Scope tile pounds (stores only) read as if comparable to Who pulls what pounds | `Panels.tsx` label |
| BFS-R3 | Patient Zero has two fields of origin (Block 12 and Block 7) | `packages/seed`, golden patch |
| BFS-R4 | "Exported in 36.45 s" counts the reader's time | `ExorcisePanel.tsx` |
| BFS-R5 | Map selection detail and expanded group fall outside the viewport | map components |
| BFS-R6 | Copy polish: separators, internal ids, missing period, three-versus-four formats, intake subtitle, code-name fallback | several |
| BFS-R7 | Unlabelled timings and two rounding rules for the shrink percentage | crew, header, Panels |
| BFS-R8 | Unknown lot still requests scope and holds (404s, console errors) | workspace data loading |
| BFS-R9 | Recall Radar shows "Possible matches (0)" with no honest leads | `packages/radar`, Radar UI |
| BFS-R10 | Herald draft is one notice to all 30 locations for all 6 lots | `packages/export` holdLists, crew |

### Scope and file rules (apply to every requirement)

- Changes are limited to: `packages/ingest/**`, `packages/trace/**`, `packages/seed/**`, `packages/radar/**`, `packages/export/**` (labels only, no maths), `apps/web/components/**`, `apps/web/app/**` (not `app/kiro/**`; `app/api/**` only if BFS-R8 needs it), `apps/web/lib/**` (not `lib/server/kiro-evidence.ts`), `apps/web/e2e/**`, `.kiro/specs/bugfix-rescore-2026-11-30/**`, and `docs/kiro-evidence/25-golden-patch.diff`.
- `README.md`, `docs/*.md`, other specs and everything under `fixtures/golden/` SHALL NOT be created, edited or overwritten.
- No engine maths changes (trace, scope, mass balance, units).
- Steering rules hold: red only means affected; touch targets are at least 44 px; both themes (Haunted and Lights On) work; `prefers-reduced-motion` is respected; labels are honest; nothing implies a model ran when it did not; drafts are never presented as sent.

### Bug conditions

```pascal
FUNCTION isBugCondition_R1(e)          // an event built by csv.ts
  RETURN (e.cte = 'receive' AND e.toLocationId IS NULL)
      OR (e.cte = 'ship' AND e.fromLocationId IS NULL)
END FUNCTION

FUNCTION isBugCondition_R2(view)       // scope tile shown with hold lists in the same workspace
  RETURN tile label does not say the pounds are at stores
END FUNCTION

FUNCTION isBugCondition_R3(seed)       // any seed run
  RETURN harvest(TLC-ROM-0412).field_name <> 'Block 7'
END FUNCTION

FUNCTION isBugCondition_R4(run)        // an export run
  RETURN headline duration is measured from page load
END FUNCTION

FUNCTION isBugCondition_R5(ui)         // viewport 1440x900
  RETURN (node selected AND detail heading is below the fold AND page not scrolled)
      OR (group expanded AND some of its nodes or its Collapse control lie outside the map pane)
END FUNCTION

FUNCTION isBugCondition_R6(text)
  RETURN text has an unseparated number >= 1000 (as lb)
      OR text has an internal id (ev-*, evt-*) in a user sentence
      OR text joins two sentences without a period before "Add the cooling record"
      OR text says "four formats" while three are listed, or intake subtitle omits chat
      OR text shows a code-name fallback ("CSK products") in scope wording
END FUNCTION

FUNCTION isBugCondition_R7(view)
  RETURN two timings with different meanings carry no label of what they measure
      OR the shrink percentage is rounded by two different rules
END FUNCTION

FUNCTION isBugCondition_R8(tlc)
  RETURN trace(tlc) responds 404 AND the app still requests scope or holds for tlc
END FUNCTION

FUNCTION isBugCondition_R9(report, dataset)
  RETURN report.product_description mentions a commodity the dataset carries
     AND report is not shown anywhere
END FUNCTION

FUNCTION isBugCondition_R10(draft)
  RETURN draft is one notice listing every location and every lot
END FUNCTION
```

Fix checking: for every input where `isBugCondition_Rn` holds, the fixed behavior F' satisfies the clauses 2.x of that BFS ID. Preservation checking: for every input where no bug condition holds, F'(X) = F(X).

### Concrete counterexamples

- R1: confirming "CSV store receiving log" adds 6 rows. Data gaps shows six false "Missing key data element" entries for `ship_to`, for example "receive event evt-csv-b0b668881c561952 at Lantern Market #07 is missing ship_to". Lantern Market #07, #19 and #23 have no source chips in the trace table. Cause: `packages/ingest/src/csv.ts` (~line 199) sets only `fromLocationId` on a receive and only `toLocationId` on a ship; `packages/trace/src/gaps.ts` (~line 76) then flags `ship_to`.
- R2: with X12, fax and CSV samples added, the tile reads "Pounds in lot-level scope 2,968 lb" next to "Who pulls what: Northgate DC ... 3,429 lb". `packages/export/src/scope.ts` counts "stores that received any of them".
- R3: seed 412 gives `Block 12` for TLC-ROM-0412 (`packages/seed/src/generate.ts` ~line 306, `Block ${this.rng.int(1, 12)}`). The landing hero and `samples/fax_coa_synthetic.txt` say "Marrow Field, Block 7". The FDA CSV exported after the fax shows both.
- R4: a run showed "Exported in 3.72 s" with "Server generation: 216 ms", and another "Exported in 36.45 s". The clock starts at page load (`ExorcisePanel.tsx` ~line 86).
- R5: clicking a node puts the "Location detail" heading at y=713 and its section runs to y=1505 with the page not scrolled. "Show 24 stores" leaves 14 of 33 nodes, and the "Collapse stores" control, outside the map pane.
- R6: "produced 1734 lb from 1640 lb" (`gaps.ts` ~line 162); "2544 lb ... 76704 lb" (`apps/web/lib/crew/run.ts` ~line 254); "ev-04243", "ev-04266", "evt-csv-..." in sentences; no period before "Add the cooling record" (`gaps.ts` ~line 121, `Panels.tsx` ~line 533); `/about` says "From four formats" but step I lists three (`apps/web/app/about/page.tsx` ~lines 13 and 40); the Intake subtitle omits chat (`Intake.tsx` ~line 481); "Compared with recalling every CSK products, GDK products and SRM products lot..." right after returning from intake (`Panels.tsx` ~line 77, fallback `${c} products`).
- R7: Ghost Crew Tracer step "engine 16.36 ms" (303.84 ms on a cold server) beside the header "Traced in 11 ms on the server". The scope meter shows "96%" while the Auditor note shows "96.2%".
- R8: `/seance?tlc=TLC-NOPE-9999` renders gracefully but fires GET `/api/scope` (404) and GET `/api/export/holds` (404), with 3 console errors.
- R9: Recall Radar always shows "Possible matches (0)" live because the suppliers are synthetic.
- R10: the Herald draft is one notice to all 30 locations for all 6 lots.

## Glossary

- **Source chip**: the per-row marker in the trace table showing which intake source produced the row.
- **Hold list**: the per-location list of lots and quantities from `holdLists` in `packages/export`.
- **Category lead**: a live openFDA report whose product description mentions a commodity the dataset carries, with no claim of a supplier match.
- **Server generation time**: the duration reported by the export route for building the six files.
- **Golden files**: the protected reference outputs under `fixtures/golden/`.
- **F / F'**: the behavior before and after the fix.

## Requirements

### Bug Analysis

#### Current Behavior (Defect)

1.1 [BFS-R1] WHEN a CSV receive event is built THEN the system sets only `fromLocationId`, and WHEN a CSV ship event is built THEN it sets only `toLocationId`, so the receiving or shipping location is not recorded on the event

1.2 [BFS-R1.2] WHEN the data gaps list is computed for those events THEN the system reports "Missing key data element" for `ship_to` (six in the sample, one per CSV row), for example on receive events at Lantern Market #07

1.3 [BFS-R1.3] WHEN the trace table shows rows from those events THEN Lantern Market #07, #19 and #23 show no source chips while other stores do

1.4 [BFS-R2] WHEN the counts strip shows the lot-level scope pounds THEN the tile label does not say the pounds are at stores, so 2,968 lb reads as inconsistent with the 3,429 lb pulled by Northgate DC

1.5 [BFS-R3] WHEN the seed is generated THEN the harvest row for TLC-ROM-0412 takes a random "Block N" (Block 12 for seed 412), which contradicts "Marrow Field, Block 7" in the landing hero and the fax sample, and the FDA CSV exported after the fax shows both blocks

1.6 [BFS-R4] WHEN the FDA export finishes THEN the headline reads "Exported in X s" where X includes the time from page load to the click

1.7 [BFS-R5.1] WHEN a map node is selected at 1440x900 THEN the Location detail renders below the fold and the page does not scroll to it

1.8 [BFS-R5.2] WHEN "Show 24 stores" is used THEN 14 of 33 nodes and the "Collapse stores" control lie outside the map pane and the view is not refitted

1.9 [BFS-R6.1] WHEN gap and crew text states pounds THEN the system writes unseparated numbers ("1734 lb", "1640 lb", "2544 lb", "76704 lb")

1.10 [BFS-R6.2] WHEN gap and crew sentences refer to events THEN the system puts internal ids ("ev-04243", "ev-04266", "evt-csv-...") in the sentence

1.11 [BFS-R6.3] WHEN the cooling-record gap text and the matching Panels text are shown THEN the sentence before "Add the cooling record" has no closing period

1.12 [BFS-R6.4] WHEN `/about` is shown THEN it says "From four formats" while step I lists three, and WHEN the Intake page is shown THEN its subtitle omits chat

1.13 [BFS-R6.5] WHEN the user returns from intake before product names are known THEN the scope text shows the code-name fallback ("CSK products, GDK products and SRM products")

1.14 [BFS-R7.1] WHEN the Ghost Crew Tracer step shows "engine 16.36 ms" (303.84 ms cold) and the header shows "Traced in 11 ms on the server" THEN neither says what it measures

1.15 [BFS-R7.2] WHEN the shrink percentage is shown THEN the scope meter shows "96%" and the Auditor note shows "96.2%"

1.16 [BFS-R8] WHEN `/seance?tlc=` names an unknown lot and the trace returns 404 THEN the page still requests `/api/scope` and `/api/export/holds`, producing two 404s and 3 console errors

1.17 [BFS-R9] WHEN Recall Radar loads live openFDA reports THEN only supplier matches are listed and "Possible matches (0)" is all the user sees, even when reports concern romaine, lettuce, salad kits or carrots that the dataset carries

1.18 [BFS-R10] WHEN the Herald drafts the notice THEN it is one notice to all 30 locations covering all 6 lots, with no per-location lots or quantities

#### Expected Behavior (Correct)

2.1 [BFS-R1.1] WHEN a CSV receive event is built THEN the system SHALL set `toLocationId` to the receiving location, and WHEN a CSV ship event is built THEN it SHALL set `fromLocationId` to the shipping location, keeping the counterpart location as today

2.2 [BFS-R1.2] WHEN the data gaps list is computed on the CSV sample added to the seed THEN it SHALL report no `ship_to` or `ship_from` key-data-element gap for any CSV sample row (the six false "missing ship_to" gaps at the Lantern Market stores disappear). Genuine gaps SHALL NOT be suppressed and MAY remain: one missing `tlc_source` on the orphan TLC-GDK-0999 row, and `missing_ship` rising by 6 because no shipment from Northgate DC to those stores is recorded

2.3 [BFS-R1.3] WHEN the trace table shows the CSV sample rows THEN Lantern Market #07, #19 and #23 SHALL show source chips like the other stores, and a regression test SHALL check this from the mapped events

2.4 [BFS-R2] WHEN the counts strip shows the lot-level scope pounds THEN the tile label SHALL say these are pounds at stores (for example "Pounds at stores in lot-level scope"), and no scope or engine arithmetic SHALL change

2.5 [BFS-R3.1] WHEN the seed is generated THEN the harvest `field_name` of TLC-ROM-0412 SHALL be exactly "Block 7", and the generator SHALL still draw the same RNG value so every other generated value stays identical

2.6 [BFS-R3.2] WHEN the FDA CSV is exported after the fax THEN it SHALL show "Block 7" only, for the field of origin of TLC-ROM-0412

2.7 [BFS-R3.3] THE regenerated golden files SHALL be written to a temporary directory outside the repo, and the difference SHALL be saved as a unified diff with paths `a/fixtures/golden/...` and `b/fixtures/golden/...` that applies from the repo root with `git apply`, at `docs/kiro-evidence/25-golden-patch.diff`. NOTHING under `fixtures/golden/` SHALL be created, edited or overwritten

2.8 [BFS-R3.4] UNTIL the orchestrator applies the patch, `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` are EXPECTED golden failures. They SHALL NOT be edited, loosened or worked around, and the task list SHALL name them as expected golden failures

2.9 [BFS-R4.1] WHEN the FDA export finishes THEN the headline SHALL read "Six files generated in X s" where X is the server generation time

2.10 [BFS-R4.2] WHEN the FDA export finishes THEN the system SHALL also show the time since the FDA request second, with a label saying what it measures, and SHALL NOT use the page-load time as a headline

2.11 [BFS-R5.1] WHEN a map node is selected THEN the system SHALL scroll the Location detail into view, using smooth scrolling only when `prefers-reduced-motion` is not set and an instant jump otherwise

2.12 [BFS-R5.2] WHEN a group is expanded (such as "Show 24 stores") THEN the system SHALL fit the view so the expanded group and its Collapse control are inside the map pane, keeping the minimum zoom 0.6 and panning when the zoom floor prevents a full fit

2.13 [BFS-R6.1] WHEN gap or crew text states pounds THEN the system SHALL format the number with thousands separators ("1,734 lb", "1,640 lb", "2,544 lb", "76,704 lb") through one shared formatter

2.14 [BFS-R6.2] WHEN gap or crew sentences refer to events THEN the system SHALL describe them by location, product or date instead of internal ids, and SHALL keep the ids in the detail field or a tooltip

2.15 [BFS-R6.3] WHEN the cooling-record text is shown THEN the sentence before "Add the cooling record" SHALL end with a period, in both `gaps.ts` and `Panels.tsx`

2.16 [BFS-R6.4] WHEN `/about` is shown THEN it SHALL say "From four formats" and list four, adding chat to step I (lines ~13 and ~40), and WHEN the Intake page is shown THEN its subtitle SHALL name chat with the other formats

2.17 [BFS-R6.5] WHEN product names are not yet known THEN the scope text SHALL show plain wording (for example "every lot of the affected products") and SHALL NOT show a code-name fallback; once names are known it SHALL use them

2.18 [BFS-R7.1] WHEN the Tracer step and the header show timings THEN each SHALL carry a label of what it measures (for example "Tracer's own engine call, cold or warm" and "Page's trace request, on the server"), without editing README.md or `docs/*.md`

2.19 [BFS-R7.2] WHEN the shrink percentage is shown anywhere (scope meter, Auditor note, crew text, exports' labels) THEN the system SHALL use one rounding rule through one shared formatter, so the same value is shown everywhere

2.20 [BFS-R8] WHEN the trace for a TLC returns 404 THEN the system SHALL NOT request `/api/scope` or `/api/export/holds` for it, and the page SHALL produce no 404 for those routes and no console error from them, while still showing the existing graceful message

2.21 [BFS-R9.1] THE system SHALL provide a pure function in `packages/radar` that takes openFDA reports and the dataset's products and returns category leads: reports whose product description mentions a commodity derived from the dataset's products (romaine, lettuce, salad kit, carrots and the like), with the matched commodity named

2.22 [BFS-R9.2] WHEN Recall Radar shows live reports THEN the system SHALL list category leads in their own section labelled "Category lead — not a supplier match", separate from supplier matches, and SHALL keep the existing labels, the cached or live labelling and the rate limits

2.23 [BFS-R9.3] THE category-lead function SHALL have unit tests on fixture reports (matching, non-matching, case and plural handling, empty input) that never call the live openFDA API

2.24 [BFS-R10.1] WHEN the Herald drafts the notice THEN it SHALL build one draft per location from the hold lists (`packages/export` `holdLists`), each containing only that location's own lots and quantities

2.25 [BFS-R10.2] WHEN a draft is shown THEN it SHALL be labelled as a draft that is not sent, and the lots and quantities SHALL be copied by code from engine results, never written by a model

#### Unchanged Behavior (Regression Prevention)

3.1 [BFS-R1] WHEN CSV events already carry both locations, or the event is not a CSV receive or ship THEN the system SHALL CONTINUE TO produce the same event ids, quantities, pounds, KDEs and counterpart locations as today, and X12, fax and chat events SHALL CONTINUE TO be unchanged

3.2 [BFS-R1] WHEN the data gaps list is computed for the seed alone THEN it SHALL CONTINUE TO return the same gaps, and genuine gaps SHALL CONTINUE TO be reported, including a genuinely missing `ship_to` or `ship_from`, a missing `tlc_source` (such as on the TLC-GDK-0999 CSV row) and a receive with no matching ship record

3.3 [BFS-R2] WHEN the counts strip is computed THEN the tile values, the scope numbers and the Who pulls what numbers SHALL CONTINUE TO be identical; only the label changes

3.4 [BFS-R3] WHEN the seed is generated for seed 412 THEN every generated value other than the TLC-ROM-0412 harvest `field_name` SHALL CONTINUE TO be identical, and the same seed SHALL CONTINUE TO be deterministic. Other lots SHALL CONTINUE TO get their "Block N" from the RNG

3.5 [BFS-R4] WHEN the export runs THEN the six files, their content and the server generation time measurement SHALL CONTINUE TO be unchanged, and the disclaimer SHALL CONTINUE TO be visible on the export screen

3.6 [BFS-R5] WHEN the user pans, zooms, drags nodes or selects a node with the keyboard THEN the map SHALL CONTINUE TO behave as today, and WHEN the detail is already in view THEN selection SHALL CONTINUE TO leave the scroll position unchanged. Touch targets SHALL CONTINUE TO be at least 44 px and both themes SHALL CONTINUE TO work

3.7 [BFS-R6] WHEN numbers under 1,000, percentages, dates, or details and tooltips show ids THEN the system SHALL CONTINUE TO show them as today, and all other copy SHALL CONTINUE TO be unchanged

3.8 [BFS-R7] WHEN timings and the shrink percentage are shown THEN their measured values SHALL CONTINUE TO be computed at runtime and never hardcoded, and the engine's numbers SHALL CONTINUE TO be unchanged

3.9 [BFS-R8] WHEN the trace for a known TLC returns 200 THEN the system SHALL CONTINUE TO request scope and holds, and the graceful unknown-lot UI SHALL CONTINUE TO appear for unknown lots

3.10 [BFS-R9] WHEN supplier matches exist THEN they SHALL CONTINUE TO be listed with the existing labels, the cached or live label and the rate limits, and category leads SHALL NOT be counted as supplier matches nor change the "Possible matches" number

3.11 [BFS-R10] WHEN hold lists are computed THEN `holdLists` results SHALL CONTINUE TO be unchanged, the draft SHALL CONTINUE TO be a draft that is not sent, and no tool SHALL send messages or contact third parties

3.12 [BFS-R1–R10] WHEN any of the fixes is applied THEN files outside the allowed paths, `README.md`, `docs/*.md`, other specs and `fixtures/golden/` SHALL CONTINUE TO be unchanged, and the only tests allowed to fail until the golden patch is applied are the two golden tests named in 2.8
