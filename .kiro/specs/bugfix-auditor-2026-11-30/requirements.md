# Requirements Document

Bugfix spec (bug condition methodology). Stored as `requirements.md` at the user's request rather than `bugfix.md`; see `.config.kiro`.

## Introduction

This spec fixes the six findings from the fda-auditor session of 2026-11-30 (`docs/kiro-evidence/01-fda-auditor-findings.md`). The trace engine's scope for scenario 0412 matched the golden fixture. The defects sit in how that scope is written out and reported:

- The FDA sheet drops transform input lots that are outside the trace (1,040 lb of carrot and green leaf in scenario 0412).
- The FDA sheet silently drops quantities when one event lists a TLC on several lines.
- Mass balance never says when it could not be computed.
- Data gaps cannot report a CTE that is missing altogether (the ROM-0412 cooling record).
- The trace counts the same mass twice at transform locations (9,024 lb at Hollow Creek Plant 1).
- Column 11 and the cooling harvest location are missing for `initial_pack` and `cool` rows.

Requirement IDs are `BFA-R1` to `BFA-R7`. Each clause names the BFA requirement it belongs to and the original requirement it relates to (`.kiro/specs/trace-engine/requirements.md`, `.kiro/specs/fda-export/requirements.md`, `docs/PBT_PLAN.md`). Clauses use EARS wording: WHEN for event-driven, IF for unwanted conditions, WHERE for optional features, and unconditional SHALL for ubiquitous requirements.

| BFA ID | Auditor finding | Relates to |
|--------|-----------------|------------|
| BFA-R1 | 1. Transform rows list only in-trace inputs | FX-R1.1, FX-R1.2, TE-R2.1, product rule 1 |
| BFA-R2 | 2. Multi-line TLC quantities dropped | FX-R1.1, FX-R2.1, FX-R2.2 |
| BFA-R3 | 3. Mass balance skipped silently | TE-R3.1, TE-R3.2, GC-8 |
| BFA-R4 | 4. Missing `cool` CTE not reported | TE-R4, GC-8 |
| BFA-R5 | 5. Transform location pounds added together | TE-R2.2 |
| BFA-R6 | 6. Column 11 and harvest location missing | FX-R1.2 |
| BFA-R7 | Constraints that apply to every fix | PBT 3–9, FX-9, TE-R7, product rules 1 and 4 |

Design decisions taken for this spec (recommended options, accepted without changes):

- The PBT 6 oracle in `packages/export/src/rows.pbt.test.ts` is made stricter, never looser. Every (event, in-trace TLC) pair it requires today stays required. On top of that, it also requires each input line of an in-scope transform, keyed by (event, TLC, role, unit).
- `TraceLocation.quantityLb` keeps its current meaning. At a transform location it still counts each traced lot once (inputs and outputs added). Separate input and output figures are added as new optional fields, and the UI shows those figures at transform locations instead of the sum. The assertion at `packages/trace/src/trace.test.ts:145` is kept unchanged.

### Bug conditions

```pascal
FUNCTION isBugCondition_R1(t, ds, e)          // e is an event in scopeEvents(t, ds, range)
  RETURN e.cteType = 'transform' AND EXISTS l IN e.lots: l.role = 'input' AND l.tlc NOT IN t.lots
END FUNCTION

FUNCTION isBugCondition_R2(t, e)
  RETURN EXISTS tlc IN t.lots: COUNT(DISTINCT (l.role, l.uom) FOR l IN e.lots WHERE l.tlc = tlc) > 1
END FUNCTION

FUNCTION isBugCondition_R3(e)
  RETURN e.cteType = 'transform' AND EXISTS l IN e.lots: l.quantityLb IS UNDEFINED
END FUNCTION

FUNCTION isBugCondition_R4(ds, r, l)          // r is a receive event, l one of its lots
  RETURN r.cteType = 'receive' AND type(r.locationId) = 'cooler'
     AND NOT EXISTS c IN ds.events: c.cteType = 'cool' AND c.locationId = r.locationId AND l.tlc IN c.lots
END FUNCTION

FUNCTION isBugCondition_R5(g, tlcs, loc)
  RETURN EXISTS e IN events of tlcs: e.cteType = 'transform' AND e.locationId = loc
END FUNCTION

FUNCTION isBugCondition_R6(e)
  RETURN (e.cteType = 'initial_pack' AND e.kdes.tlc_source IS NOT EMPTY)
      OR (e.cteType = 'cool' AND e.kdes.harvest_location IS NOT EMPTY)
END FUNCTION
```

Fix checking: for every input where `isBugCondition_Rn` holds, the fixed function F' satisfies the clause 2.x of the same BFA ID. Preservation checking: for every input where no bug condition holds, F'(X) = F(X). That covers the FDA rows, the trace result (lots, locations, `quantityLb`, mass balance `flagged`) and the data gaps.

### Concrete counterexamples (scenario seed 412, trace `both` of TLC-ROM-0412)

- R1: transforms `ev-04274` (BR-HC-20261124-02) and `ev-04475` (BR-HC-20261125-02) have inputs TLC-GRL-8268 (380 lb), TLC-CAR-2506 (160 lb), TLC-GRL-0990 (340 lb) and TLC-CAR-7073 (160 lb). None of them is in the trace, so none appears in the 78-row export.
- R4: receive `ev-04243` brings TLC-ROM-0412 into Coldharbour Cooling, and no `cool` event for it exists in the seed. This is the only such case in the seed.
- R5: Hollow Creek Plant 1 reports `quantityLb` 9,024. That is 4,200 lb of traced romaine input plus 4,824 lb of traced kit output.
- R2, R3 and R6 have no instance in the scenario 0412 export. Seed 412 has no transform with a pounds-less line, no multi-line TLC and no `cool` or `initial_pack` row in the trace. Their regression tests use small hand-built datasets.

## Glossary

- **Trace**: the result of `trace(g, tlc, 'both')`, the engine's affected and source lots. It is the only source of recall scope.
- **In-scope event**: an event returned by `scopeEvents` (it touches a lot of the trace and falls in the date range).
- **Out-of-trace input**: an input line of an in-scope `transform` event whose TLC is not in the trace.
- **Row key**: (event, TLC, Lot Role, Unit of Measure) for one FDA sheet row.
- **Transform location**: a location that is the `locationId` of a `transform` event involving a traced lot.
- **F / F'**: the code before and after the fix.

## Requirements

### Bug Analysis

#### Current Behavior (Defect)

1.1 [BFA-R1 · FX-R1.1, FX-R1.2] WHEN an FDA export is built and an in-scope `transform` event has an input lot whose TLC is not in the trace THEN the system emits no row for that input lot, so the sheet does not list every input TLC with its product and quantity as the glossary's transform KDEs require

1.2 [BFA-R1 · FX-R1.2] WHEN a product description is needed for a row THEN the system takes it only from the trace's lots, so it has no product for a lot outside the trace

1.3 [BFA-R2 · FX-R1.1, FX-R2.2] WHEN an in-scope event lists one in-trace TLC on several lines with different roles or units THEN the system emits a single row whose Lot Role joins every role (for example `input/output`) but whose Quantity sums only the lines matching the first line's role and unit, and drops the other quantities without a warning

1.4 [BFA-R3 · TE-R3.1, TE-R3.2] WHEN a transform event has at least one lot line with no `quantityLb` THEN the system returns a mass balance row with `flagged: false` and partial `inputLb`/`outputLb` totals that look like a computed, balanced result, and reports nothing about the skipped check

1.5 [BFA-R3 · GC-8] WHEN data gaps are listed for a dataset containing such a transform THEN the system reports no gap for it

1.6 [BFA-R4 · TE-R4, GC-8] WHEN a lot is received at a location of type `cooler` and no `cool` event at that location lists the lot THEN the system reports no data gap (scenario 0412: TLC-ROM-0412 at Coldharbour Cooling, receive `ev-04243`)

1.7 [BFA-R5 · TE-R2.2] WHEN traced lots enter and leave a transform at the same location THEN the system returns one `quantityLb` that adds the traced input pounds and the traced output pounds, and the UI shows that sum as the pounds that passed through (Hollow Creek Plant 1: 9,024 lb shown for 4,200 lb in and 4,824 lb out)

1.8 [BFA-R6 · FX-R1.2] WHEN an `initial_pack` event is exported THEN the system leaves column 11 (TLC Source Location Description / Reference) empty even when `kdes.tlc_source` is present, although the glossary names the pack location as the TLC source

1.9 [BFA-R6 · FX-R1.2] WHEN a `cool` event is exported THEN the system writes `kdes.harvest_location` to no column, and `docs/FDA_EXPORT_COLUMNS.md` defines no column for it

#### Expected Behavior (Correct)

2.1 [BFA-R1 · FX-R1.1, FX-R1.2, TE-R2.1] WHEN an FDA export is built and an in-scope `transform` event has input lots outside the trace THEN the system SHALL emit one row with Lot Role = `input` for each such input lot, with its Quantity and Unit of Measure from the event line and every other column filled by the same rules as an in-trace input row (column 11 empty for inputs)

2.2 [BFA-R1 · FX-R1.2] WHEN a row is emitted for a lot outside the trace THEN the system SHALL take its Product Description from the dataset's lot record (`ds.lots`, including orphan lots created by `buildGraph`) and SHALL leave the cell empty when no lot record exists

2.3 [BFA-R1 · TE-R2.1, product rule 1] THE system SHALL add rows for out-of-trace lots only for the input lines of `transform` events that `scopeEvents` already selected from the engine's trace and date range. It SHALL NOT add events, SHALL NOT add out-of-trace lots for any other CTE or role, and SHALL NOT change the trace's lots, locations or scope counts

2.4 [BFA-R2 · FX-R1.1, FX-R2.2] WHEN an in-scope event lists one TLC on several lines THEN the system SHALL emit one row per distinct (event, TLC, role, unit), with Quantity equal to the sum of the lines sharing that role and unit, so that every line's quantity appears in exactly one row

2.5 [BFA-R2 · FX-R2.1] THE system SHALL sort rows by event time, then CTE, then TLC, then event id, then Lot Role, then Unit of Measure, using code-unit comparison, so that rows of the same (event, TLC) have a deterministic order

2.6 [BFA-R3 · TE-R3.1, TE-R3.2] IF a transform event has any lot line without `quantityLb` THEN the system SHALL return its mass balance row in an `unknown` state that is distinct from balanced and from over-tolerance, with `flagged: false`

2.7 [BFA-R3 · GC-8] WHEN data gaps are listed and a transform's mass balance is `unknown` THEN the system SHALL report one data gap for that event. The gap SHALL name the event, its location and the TLCs whose pounds are unknown, and SHALL say that the mass balance check could not be run

2.8 [BFA-R4 · TE-R4, GC-8] WHEN data gaps are listed and a lot is received at a `cooler` location with no `cool` event at that location listing the lot THEN the system SHALL report one `missing_cte` gap. The gap SHALL carry the TLC, the receive event id, the cooler location id and the cooler's trading partner when one is known, and a message naming the missing CTE (`cool`) and the location

2.9 [BFA-R4 · GC-8] WHEN a `cool` event for that lot at that cooler is later added (for example by confirming the fax sample) THEN the system SHALL no longer report that `missing_cte` gap

2.10 [BFA-R5 · TE-R2.2] WHEN traced lots are inputs or outputs of a transform at a location THEN the system SHALL also report at that location the traced input pounds and the traced output pounds as two separate figures (Hollow Creek Plant 1 in scenario 0412: 4,200 lb in, 4,824 lb out)

2.11 [BFA-R5 · TE-R2.2] WHEN the UI shows pounds for a location that has these separate figures THEN the system SHALL show input and output pounds separately in the map label, the location table and the node detail, and SHALL NOT present their sum as the pounds that passed through

2.12 [BFA-R5 · TE-R2.2] THE system SHALL document in `packages/core` what `TraceLocation.quantityLb` and the new figures mean. New fields SHALL be optional additions to the core schema, and no existing field SHALL be removed, renamed or retyped

2.13 [BFA-R6 · FX-R1.2] WHEN an `initial_pack` event is exported THEN the system SHALL write `kdes.tlc_source` to column 11, resolved to "name (GLN …)" by the same lookup used for ship, receive and transform rows

2.14 [BFA-R6 · FX-R1.2] WHEN a `cool` event is exported THEN the system SHALL write `kdes.harvest_location` to column 15 (Farm / Field Name), resolved to "name (GLN …)" when it matches a known location and shown as given otherwise. The column set and header stay unchanged

2.15 [BFA-R6 · FX-R1.2] THE `docs/FDA_EXPORT_COLUMNS.md` table SHALL state that column 11 applies to ship, receive, transform and initial_pack, and that column 15 applies to harvest (field name) and cool (harvest location). The "One row per (event, TLC)" line SHALL read one row per (event, TLC, role, unit), plus the out-of-trace transform inputs from 2.1

#### Unchanged Behavior (Regression Prevention)

3.1 [BFA-R1 · FX-R1.1] WHEN an in-scope event is not a `transform`, or a transform's lots are all in the trace THEN the system SHALL CONTINUE TO emit exactly the rows it emits today, with identical cell values

3.2 [BFA-R1 · TE-R2, product rule 1] THE system SHALL CONTINUE TO decide recall scope only through the trace engine. Affected lots, locations, store counts and pounds from `trace()` and `scope_shrink` SHALL be unchanged, and the FDA route, the EPCIS route and the MCP server SHALL CONTINUE TO call `trace()` before building rows

3.3 [BFA-R2 · FX-R2.2] WHEN an event lists an in-trace TLC on one line, or on several lines sharing role and unit THEN the system SHALL CONTINUE TO emit one row for that (event, TLC) with the summed quantity

3.4 [BFA-R3 · TE-R3.2] WHEN every lot line of a transform has `quantityLb` THEN the system SHALL CONTINUE TO compute `inputLb`, `outputLb` and `flagged` exactly as today (flagged when output > input × (1 + tolerance), default 2%). The SQL parity checks (TE-R7) SHALL CONTINUE TO pass, and scenario 0412 SHALL CONTINUE TO flag only `ev-04266` (1,640 lb in, 1,734 lb out)

3.5 [BFA-R4 · GC-8] WHEN a lot received at a cooler has a `cool` event there, or a lot is received at a location that is not a cooler THEN the system SHALL CONTINUE TO report no `missing_cte` gap. The existing gap kinds (`orphan_lot`, `missing_kde`, `missing_ship`, `no_upstream_events`, `mass_balance`) and the partner filter SHALL CONTINUE TO behave as today

3.6 [BFA-R4 · UI] WHEN the gaps panel lists the new gap kinds THEN the system SHALL CONTINUE TO show every gap with a plain-language label in both themes (`GAP_LABEL` in `apps/web/components/seance/Panels.tsx` covers every `DataGap` kind)

3.7 [BFA-R5 · TE-R2.2] WHEN a location has no transform of traced lots (farm, cooler, DC, store) THEN the system SHALL CONTINUE TO report `quantityLb` as today. `quantityLb` at every location, including transform locations, SHALL keep its current value, so `packages/trace/src/trace.test.ts:145` and the golden `receivedAtAffectedStores` (2,544 lb) SHALL CONTINUE TO pass unchanged

3.8 [BFA-R6 · FX-R1.2] WHEN a harvest, ship, receive or transform row is exported THEN the system SHALL CONTINUE TO fill columns 11, 14 and 15 as today. Column 11 SHALL CONTINUE TO stay empty for transform input rows

3.9 [BFA-R7 · FX-R3.2] THE system SHALL CONTINUE TO neutralise formula injection in every cell, including the new product, column 11 and column 15 values, and SHALL CONTINUE TO leave cells that do not apply empty rather than "N/A"

3.10 [BFA-R7 · all] WHEN a fix is implemented THEN the system SHALL have at least one regression test for that BFA requirement that fails on the code before the fix and passes after it, named with its BFA and original requirement IDs

3.11 [BFA-R7 · PBT 3–9] THE properties in `docs/PBT_PLAN.md` SHALL CONTINUE TO pass and SHALL NOT be weakened. The only permitted change is to PBT 6 (FX-R1, FX-R2). Its oracle becomes a superset: every (event, in-trace TLC) pair it requires today stays required, the key becomes (event, TLC, role, unit), the out-of-trace input lines of in-scope transforms are added, and the no-duplicate, sort-order and CSV row-count assertions and the positive control stay. The PBT 6 statement in `docs/PBT_PLAN.md` SHALL be updated to match

3.12 [BFA-R7 · FX-9] THE files under `fixtures/golden/` SHALL NOT be edited, regenerated or bypassed (no skipped test, no alternative fixture path, no workaround for the `guard-golden-fixtures` hook). `fixtures/golden/scenario-0412.json` is expected to stay valid. `fixtures/golden/scenario-0412.csv` is expected to need the exact change below, and a human SHALL make that change. Until then the FX-9 golden test is expected to fail with only this difference: 78 rows become 82, with no other cell changed. The 4 rows below are inserted, and the existing rows at 2026-11-24T11:40 and 2026-11-25T11:30 keep their content but move into the shown order:

```
transform,TLC-CAR-2506,input,Shredded carrot,160,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
transform,TLC-GDK-3089,output,Garden Kit 10 oz,108,CA,... (existing line 9, unchanged)
transform,TLC-GRL-8268,input,Green leaf lettuce,380,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
transform,TLC-ROM-0412,input,"Romaine, whole head",405,LB,... (existing line 10, unchanged)
...
transform,TLC-CAR-7073,input,Shredded carrot,160,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
transform,TLC-GDK-0644,output,Garden Kit 10 oz,80,CA,... (existing line 22, unchanged)
transform,TLC-GRL-0990,input,Green leaf lettuce,340,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
transform,TLC-ROM-0412,input,"Romaine, whole head",200,LB,... (existing line 23, unchanged)
```

The implementation SHALL record this expected change in `docs/` for the human. BFA-R2 and BFA-R6 change no golden row, because scenario 0412 has no multi-line TLC and no `cool` or `initial_pack` row.

3.13 [BFA-R7 · tech rules] THE fixes SHALL add no new dependency. They SHALL keep `packages/*` pure (no I/O), return `Result` instead of throwing where they can fail, and use no `any` and no non-null assertions outside tests. Every existing unit, property, SQL parity and e2e test SHALL CONTINUE TO pass, except the FX-9 golden comparison described in 3.12

3.14 [BFA-R7 · product rule 4] THE new figures (out-of-trace input rows, `unknown` mass balance, `missing_cte` gaps, separate input and output pounds) SHALL be computed at runtime from the dataset and SHALL NOT be hardcoded for scenario 0412
