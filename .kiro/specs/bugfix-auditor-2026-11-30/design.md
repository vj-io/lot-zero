# fda-auditor 2026-11-30 Bugfix Design

## Overview

The fda-auditor session of 2026-11-30 found six defects in how the trace engine's scope is written out and reported (`docs/kiro-evidence/01-fda-auditor-findings.md`). The engine's scope itself matched `fixtures/golden/scenario-0412.json`, so no fix changes which lots, locations, stores or pounds are in scope. The fixes are:

| BFA | Fix | Files |
|-----|-----|-------|
| R1 | Emit FDA rows for out-of-trace input lots of in-scope transforms, product from `ds.lots` | `packages/export/src/rows.ts` |
| R2 | One FDA row per (event, TLC, role, unit); two extra sort keys | `packages/export/src/rows.ts` |
| R3 | `unknown` mass balance state and a `mass_balance_unknown` gap | `packages/core/src/api.ts`, `packages/trace/src/index.ts`, `packages/trace/src/gaps.ts` |
| R4 | `missing_cte` gap for a lot received at a cooler with no `cool` event | `packages/core/src/api.ts`, `packages/trace/src/gaps.ts` |
| R5 | Separate traced input and output pounds at transform locations, shown in the UI | `packages/core/src/api.ts`, `packages/trace/src/index.ts`, `apps/web/components/seance/{Panels,SupplyMap}.tsx`, `apps/web/lib/ui/format.ts` |
| R6 | Column 11 for `initial_pack`, column 15 for `cool` harvest location | `packages/export/src/rows.ts`, `docs/FDA_EXPORT_COLUMNS.md` |
| R7 | Cross-cutting: PBT 6 superset, golden CSV hand-off, no new dependencies | `packages/export/src/rows.pbt.test.ts`, `docs/PBT_PLAN.md`, `.kiro/specs/bugfix-auditor-2026-11-30/golden-change.md` |

Every core schema change is an optional field or a new enum member. Objects that are not in a bug condition keep exactly the keys and values they have today, so existing `toEqual` assertions (for example `packages/trace/src/trace.test.ts:175` and `packages/mcp-server/src/server.test.ts:50-51`) keep passing.

## Glossary

- **Bug_Condition (C)**: `isBugCondition_R1` to `isBugCondition_R6` in `requirements.md`. C(X) holds when any of them holds for an input X.
- **Property (P)**: the expected behavior clauses 2.1 to 2.15 of `requirements.md` for inputs where C(X) holds.
- **Preservation**: clauses 3.1 to 3.14. For inputs where C(X) does not hold, F'(X) = F(X).
- **F / F'**: the code before and after the fix.
- **Trace**: the result of `trace(g, tlc, direction)` in `packages/trace/src/index.ts:142`. The only source of recall scope.
- **In-scope event**: an event returned by `scopeEvents` (`packages/export/src/rows.ts:46`).
- **Out-of-trace input**: an input line of an in-scope `transform` event whose TLC is not in `trace.lots`.
- **Row key**: (event id, TLC, Lot Role, Unit of Measure).
- **Transform location**: a location that is the `locationId` of a `transform` event involving a traced lot.
- **`buildRows`**: `packages/export/src/rows.ts:62`, the single place FDA row logic lives. CSV and XLSX serialise its output.
- **`massBalanceRow`**: `packages/trace/src/index.ts:203`, input vs output pounds of one transform.
- **`locationsFor`**: `packages/trace/src/index.ts:178`, the trace's locations with pounds.
- **`dataGaps`**: `packages/trace/src/gaps.ts:25`, the gap list behind `list_data_gaps` and `/api/gaps`.
- **Seed 412**: `generateSeed(412)`, the scenario the golden fixtures were produced from.

## Bug Details

### Bug Condition

The defects sit in the adapters between the trace and its outputs. `buildRows` filters event lines by trace membership and folds lines per TLC (R1, R2). It also leaves out two KDEs (R6). `massBalanceRow` treats missing pounds as zero (R3). `dataGaps` only inspects events that exist (R4). `locationsFor` keeps a single pounds figure per location (R5).

**Formal Specification:**

```
FUNCTION isBugCondition(X)
  INPUT: X = (ds: Dataset, root: TLC, direction, range?: DateRange)
  OUTPUT: boolean

  g := buildGraph(ds)
  t := trace(g, root, direction)
  E := scopeEvents(t, g.dataset, range)

  RETURN (EXISTS e IN E: isBugCondition_R1(t, g.dataset, e))
      OR (EXISTS e IN E: isBugCondition_R2(t, e))
      OR (EXISTS e IN ds.events: isBugCondition_R3(e))
      OR (EXISTS r IN ds.events, l IN r.lots: isBugCondition_R4(ds, r, l))
      OR (EXISTS loc IN t.locations: isBugCondition_R5(g, t.lots, loc.locationId))
      OR (EXISTS e IN E: isBugCondition_R6(e))
END FUNCTION

FUNCTION isBugCondition_R1(t, ds, e)
  RETURN e.cteType = 'transform'
     AND EXISTS l IN e.lots: l.role = 'input' AND l.tlc NOT IN t.lots
END FUNCTION

FUNCTION isBugCondition_R2(t, e)
  RETURN EXISTS tlc IN t.lots:
         COUNT(DISTINCT (l.role, l.uom) FOR l IN e.lots WHERE l.tlc = tlc) > 1
END FUNCTION

FUNCTION isBugCondition_R3(e)
  RETURN e.cteType = 'transform' AND EXISTS l IN e.lots: l.quantityLb IS UNDEFINED
END FUNCTION

FUNCTION isBugCondition_R4(ds, r, l)
  RETURN r.cteType = 'receive' AND type(r.locationId) = 'cooler'
     AND NOT EXISTS c IN ds.events:
         c.cteType = 'cool' AND c.locationId = r.locationId AND l.tlc IN tlcs(c.lots)
END FUNCTION

FUNCTION isBugCondition_R5(g, tlcs, loc)
  RETURN EXISTS e IN events of tlcs: e.cteType = 'transform' AND e.locationId = loc
END FUNCTION

FUNCTION isBugCondition_R6(e)
  RETURN (e.cteType = 'initial_pack' AND trim(e.kdes.tlc_source) <> '')
      OR (e.cteType = 'cool' AND trim(e.kdes.harvest_location) <> '')
END FUNCTION
```

### Examples

Seed 412, `trace(g, 'TLC-ROM-0412', 'both')`, no date range:

- **R1** (FX-R1.1, FX-R1.2, TE-R2.1): transform `ev-04274` (BR-HC-20261124-02) lists inputs TLC-GRL-8268 (380 lb) and TLC-CAR-2506 (160 lb), and `ev-04475` (BR-HC-20261125-02) lists TLC-GRL-0990 (340 lb) and TLC-CAR-7073 (160 lb). None of them is in the trace. Expected: 4 extra `input` rows (82 rows). Actual: none (78 rows).
- **R4** (TE-R4, GC-8): receive `ev-04243` brings TLC-ROM-0412 into Coldharbour Cooling and no `cool` event for it exists. Expected: one `missing_cte` gap with partner `tp-coldharbour-cooling`. Actual: no gap.
- **R5** (TE-R2.2): Hollow Creek Plant 1 has `quantityLb` 9,024 (4,200 lb romaine in + 4,824 lb kits out). Expected: `inputLb` 4,200 and `outputLb` 4,824 beside the unchanged `quantityLb`, and the UI shows "4,200 lb in · 4,824 lb out". Actual: the UI says 9,024 lb passed through.
- **R2** (FX-R1.1, FX-R2.2), hand-built: transform `e` lists `a` input 10 LB and `a` output 4 CA. Expected: rows `(e, a, input, LB, 10)` and `(e, a, output, CA, 4)`. Actual: one row, Lot Role `input/output`, Quantity 10, Unit LB; the 4 CA disappears.
- **R3** (TE-R3.1, TE-R3.2), hand-built: transform `e` with input `a` 100 lb and output `b` 5 CA without `quantityLb`. Expected: `status: 'unknown'`, `unknownLbTlcs: ['b']`, `flagged: false`, and a `mass_balance_unknown` gap. Actual: `{ inputLb: 100, outputLb: 0, flagged: false }`, which reads as balanced, and no gap.
- **R6** (FX-R1.2), hand-built: `initial_pack` with `kdes.tlc_source` = the packer's GLN, and `cool` with `kdes.harvest_location` = a farm id. Expected: column 11 "Packer (GLN …)" and column 15 "Farm (GLN …)". Actual: both cells empty.
- **Edge case (R1 and R2 together)**: an out-of-trace input listed on two lines with different units gives two input rows, one per unit.
- **Edge case (R4 and the fax)**: after the fax sample's `cool` event for TLC-ROM-0412 at Coldharbour Cooling is confirmed into the session, the `missing_cte` gap is gone (2.9).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

- Recall scope (3.2): `trace()`, `forward()`, `back()`, `scope_shrink` and the counts in `fixtures/golden/scenario-0412.json` (7 lots, 2 DCs, 25 stores, 2,544 lb, mass balance flag `ev-04266` 1,640 → 1,734 lb) are unchanged. The FDA route, the EPCIS route and the MCP server still call `trace()` before `buildRows`/`scopeEvents`.
- FDA rows for non-transform events and for transforms whose lots are all in the trace (3.1), and rows for TLCs listed once or on several lines with one role and unit (3.3), keep identical cell values.
- Columns 11, 14 and 15 for harvest, ship, receive and transform rows (3.8). Column 11 stays empty for transform inputs.
- `massBalanceRow` returns exactly today's object (no extra keys) when every line has `quantityLb` (3.4). `flagged` uses `output > input × (1 + tolerance)`. The SQL parity test `packages/trace/src/sql-parity.test.ts:104` compares only `input_lb`/`output_lb` and keeps passing.
- Existing gap kinds and the partner filter (3.5). No `missing_cte` gap for a cooler receive that has a `cool` event, or for a receive at a non-cooler.
- `TraceLocation.quantityLb` and `MapNode.quantityLb` keep their values at every location (3.7), including `trace.test.ts:145` (P = 220) and the golden 2,544 lb.
- Formula-injection neutralisation in the serialisers applies to every cell, including the new values (3.9). Empty cells stay empty.
- The PBT properties in `docs/PBT_PLAN.md` (3.11) and every test except the FX-9 golden CSV comparison (3.12, 3.13).

**Scope:**

All inputs where C(X) does not hold are unaffected. This includes:

- Datasets with no transform, no multi-line TLC, no pounds-less transform line, no cooler receive, and no `initial_pack` or `cool` event with the KDEs above.
- Every non-transform location of any trace (farm, cooler, packer, DC, store).
- Every API response field that exists today, other than the FDA CSV/XLSX row set and the gap list where a bug condition holds.

## Hypothesized Root Cause

1. **R1, trace-keyed row filter** (`rows.ts:63`, `rows.ts:80`). `product` is built from `trace.lots` and doubles as the membership test: `if (!product.has(l.tlc)) continue`. This drops every out-of-trace line, including transform inputs the glossary requires. Product descriptions for other lots are unavailable because the map only holds trace lots (1.2).
2. **R2, per-TLC fold** (`rows.ts:78-87`). `lines` is keyed by TLC alone. Later lines append their role to `roles` but only add their quantity when role and unit match the first line. The sort (`rows.ts:114`) has no keys after event id, so a per-role split would also need tie-breakers (2.5).
3. **R3, missing pounds read as zero** (`index.ts:203-220`). `known` only suppresses `flagged`. The returned row has no field saying the check was skipped, and `MassBalanceRow` (`packages/core/src/api.ts:42`) has nowhere to put it. `dataGaps` (`gaps.ts:106-117`) only emits `mass_balance` for flagged rows.
4. **R4, gap checks are per existing event** (`gaps.ts:57-71`). `missing_kde` iterates `ds.events` and checks KDE keys. No check relates a receive at a cooler to the `cool` CTE that should follow it, and `DataGap.kind` (`api.ts:157`) has no kind for a missing CTE.
5. **R5, one figure per location** (`index.ts:178-200`). `lbByLot` keeps the largest pounds per lot per location and sums over lots. At a transform location the input lots and the output lots are both traced, so the sum counts the mass twice. The UI reads that sum in three places: `SupplyMap.tsx:123-126` (map label), `Panels.tsx:206` (location table) and `Panels.tsx:344-346` (node detail, "passed through here").
6. **R6, column rules follow an incomplete doc** (`rows.ts:91`, `rows.ts:108`). `hasSource` covers ship, receive and transform outputs only, and column 15 reads `field_name` for harvest only. `docs/FDA_EXPORT_COLUMNS.md` lists the same applicability, so code and doc agree with each other but not with the glossary.

## Correctness Properties

Property 1: Bug Condition - FDA sheet lists every transform input of in-scope transforms (BFA-R1)

_For any_ dataset, root TLC and date range where an in-scope `transform` event has an input line whose TLC is not in the trace, the fixed `buildRows` SHALL emit one row with Lot Role `input` for each distinct (event, TLC, unit) of those lines, with Quantity and Unit of Measure from the lines, Product Description from `ds.lots` (empty when no lot record exists), column 11 empty, and every other column filled as for an in-trace input row. It SHALL emit no row for an out-of-trace lot of any other CTE or role, and SHALL NOT change the trace.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Bug Condition - One row per (event, TLC, role, unit), deterministically sorted (BFA-R2)

_For any_ in-scope event that lists a TLC on several lines, the fixed `buildRows` SHALL emit one row per distinct (event, TLC, role, unit) with Quantity equal to the sum of the lines sharing that role and unit, so the sum of Quantity over rows of a (event, TLC, unit) equals the sum over its lines. Rows SHALL be sorted by event time, CTE, TLC, event id, Lot Role and Unit of Measure with code-unit comparison.

**Validates: Requirements 2.4, 2.5**

Property 3: Bug Condition - Mass balance reports when it cannot be computed (BFA-R3)

_For any_ transform event with at least one line without `quantityLb`, the fixed `massBalanceRow` SHALL return `status: 'unknown'`, `unknownLbTlcs` equal to the sorted distinct TLCs of those lines, and `flagged: false`, and the fixed `dataGaps` SHALL return exactly one `mass_balance_unknown` gap for that event naming the event, its location and those TLCs.

**Validates: Requirements 2.6, 2.7**

Property 4: Bug Condition - Missing cooling records are reported (BFA-R4)

_For any_ dataset and any (receive event r, lot line l) where r is at a `cooler` location and no `cool` event at that location lists l.tlc, the fixed `dataGaps` SHALL return exactly one `missing_cte` gap with `tlc` = l.tlc, `eventId` = r.id, `locationId` = r.locationId, `partnerId` of the cooler's partner when one exists, and a message naming `cool` and the location. Adding such a `cool` event SHALL remove that gap.

**Validates: Requirements 2.8, 2.9**

Property 5: Bug Condition - Transform locations report input and output pounds separately (BFA-R5)

_For any_ trace and any transform location, the fixed `locationsFor` SHALL set `inputLb` to the sum of `quantityLb` of the traced input lines and `outputLb` to the sum of `quantityLb` of the traced output lines of the transform events at that location, and the same two figures SHALL appear on that location's `MapNode`. The UI SHALL show those two figures instead of `quantityLb` in the map label, the location table and the node detail.

**Validates: Requirements 2.10, 2.11, 2.12**

Property 6: Bug Condition - Column 11 for initial_pack, column 15 for cool (BFA-R6)

_For any_ in-scope `initial_pack` event with a non-empty `kdes.tlc_source`, the fixed `buildRows` SHALL write it to column 11 resolved by GLN or location id to "name (GLN …)", and _for any_ in-scope `cool` event with a non-empty `kdes.harvest_location`, it SHALL write it to column 15 resolved the same way, or as given when it matches no location.

**Validates: Requirements 2.13, 2.14, 2.15**

Property 7: Preservation - Unchanged output outside the bug conditions (BFA-R1 to R6)

_For any_ input where no bug condition holds, the fixed code SHALL produce the same result as the original code: identical FDA rows and order, identical `TraceResult` (lots, locations, nodes, edges, mass balance rows with no new keys), and identical data gaps.

**Validates: Requirements 3.1, 3.3, 3.4, 3.5, 3.7, 3.8**

Property 8: Preservation - Scope comes only from the engine (BFA-R7)

_For any_ input, the fixed code SHALL return the same trace lots, locations' `quantityLb`, scope counts and pounds as the original code, and every TLC in the FDA rows SHALL be either in the trace or an input line of a transform that `scopeEvents` selected.

**Validates: Requirements 3.2, 3.14**

Property 9: Preservation - PBT 6 export completeness as a strict superset (BFA-R7)

_For any_ generated supply graph (`arbSupplyDag`, `arbSupplyGraphWithRework`), root and date range, the FDA rows SHALL equal, by row key, the oracle set of every in-range (event, in-trace TLC, role, unit) plus every in-range out-of-trace input (event, TLC, input, unit) of transforms; every (event, in-trace TLC) pair of today's oracle SHALL be covered; there SHALL be no duplicate rows; rows SHALL be sorted by the six keys; the CSV SHALL carry rows + 1 lines; and the positive control SHALL see non-empty exports.

**Validates: Requirements 3.9, 3.10, 3.11, 3.13**

## Fix Implementation

### Changes Required

**File**: `packages/core/src/api.ts`

**Schemas**: `TraceLocation`, `MapNode`, `MassBalanceRow`, `DataGap` (BFA-R3, R4, R5; 2.12)

1. `TraceLocation`: add `inputLb: z.number().nonnegative().optional()` and `outputLb: z.number().nonnegative().optional()`. Doc comments: `quantityLb` counts each traced lot once at the location, so at a transform location it is traced inputs plus traced outputs; `inputLb`/`outputLb` are present only at transform locations and give the traced pounds that went into and came out of transformations there.
2. `MapNode`: the same two optional fields, copied from the traced location, so `SupplyMap` can label the node without a second lookup.
3. `MassBalanceRow`: add `status: z.literal('unknown').optional()` and `unknownLbTlcs: z.array(z.string()).optional()`. Absent `status` means the balance was computed. Both are present only in the unknown state.
4. `DataGap.kind`: add `'missing_cte'` and `'mass_balance_unknown'`. No existing member changes.

**File**: `packages/export/src/rows.ts`

**Function**: `buildRows` (BFA-R1, R2, R6; FX-R1.1, FX-R1.2, FX-R2.1, FX-R2.2)

1. **Membership and product split** (R1): keep `inTrace = new Map(trace.lots → productName)` for in-trace lots. Add `lotProduct = new Map(ds.lots → productName)` (first record per TLC, as `buildGraph` does). Product for a row is `inTrace.get(tlc) ?? lotProduct.get(tlc) ?? ''`. In-trace rows keep today's value.
2. **Line selection** (R1): a line is kept when its TLC is in the trace, or when `e.cteType === 'transform' && l.role === 'input'`. Scope still comes from `scopeEvents`, so no event is added (2.3).
3. **Row key** (R2): key `lines` by `${tlc}\u0000${role}\u0000${uom}`, sum `quantity` per key, set Lot Role to the single role. When every TLC has one (role, unit), the output is identical to today's.
4. **Column 11** (R6): `hasSource = moves || e.cteType === 'initial_pack' || (e.cteType === 'transform' && role !== 'input')`, using the existing `source()` lookup.
5. **Column 15** (R6): `harvest` → `kdes.field_name ?? ''`; `cool` → `source(kdes.harvest_location)`; otherwise `''`.
6. **Sort** (R2, 2.5): append `cmp(a.row['Lot Role'], b.row['Lot Role']) || cmp(a.row['Unit of Measure'], b.row['Unit of Measure'])` after the event id key. Out-of-trace rows sort among in-trace rows by TLC, which gives the order in `requirements.md` 3.12.
7. Update the `buildRows` doc comment to the new row rule.

**File**: `packages/trace/src/index.ts`

**Function**: `massBalanceRow` (BFA-R3; TE-R3.1, TE-R3.2)

1. Collect the TLCs of lines with `quantityLb === undefined` into a set. If it is empty, return exactly today's object. Otherwise return today's fields with `flagged: false`, `status: 'unknown'` and `unknownLbTlcs` sorted with code-unit comparison.

**Function**: `locationsFor` (BFA-R5; TE-R2.2)

1. In the accumulator add `inLb` and `outLb` and a `hasTransform` flag. For each traced lot's event with `e.cteType === 'transform' && e.locationId === loc`, add the `quantityLb` of that lot's `input` lines to `inLb` and of its `output` lines to `outLb`, once per event (the existing `new Set(...)` over location ids already visits each location once per event; `eventsByTlc` lists each event once per TLC).
2. Emit `inputLb: roundLb(inLb), outputLb: roundLb(outLb)` only when `hasTransform`. `quantityLb` computation is untouched.

**Function**: `toMapGraph` (BFA-R5)

1. Copy `inputLb`/`outputLb` from the traced location onto the node when present (same conditional-spread style as `parentId`).

**File**: `packages/trace/src/gaps.ts`

**Function**: `dataGaps` (BFA-R3, R4; GC-8, TE-R4)

1. **`missing_cte`** (R4): build `cooled = Set of tlc\u0000locationId` from `cool` events, and `typeOf` from `g.dataset.locations`. For each `receive` event whose `locationId` is a `cooler`, for each distinct TLC in its lots not in `cooled`, push `{ kind: 'missing_cte', tlc, eventId, locationId, ...pid(partnerAt.get(locationId)), message: \`${where(loc)} received ${tlc} (${e.id}), but no cool record for it at ${where(loc)} exists\` }`. Place this block after `missing_ship`.
2. **`mass_balance_unknown`** (R3): in the transform loop, when `row.status === 'unknown'` push `{ kind: 'mass_balance_unknown', eventId, locationId, tlc: first unknown TLC, ...pid(partnerAt.get(locationId)), message: \`Mass balance of transformation ${id} at ${where(loc)} could not be checked: no pounds for ${tlcs}\` }`. The flagged branch is unchanged.
3. Update the file header comment to list the two new kinds.

**File**: `apps/web/lib/ui/format.ts` (BFA-R5; 2.11)

1. Add a pure helper `locationPounds(x: { quantityLb: number; inputLb?: number; outputLb?: number }): string` that returns `"4,200 lb in · 4,824 lb out"` when both split figures are present and `formatLb(quantityLb)` otherwise. All three UI places use it so they cannot drift.

**File**: `apps/web/components/seance/Panels.tsx` (BFA-R4, R5; 2.11, 3.6)

1. `AffectedTable` (line 206): render `locationPounds(l)` in the Pounds cell. The `lb` sort key keeps sorting by `quantityLb`.
2. `NodeDetail` (lines 344-347): when the location has `inputLb`/`outputLb`, show "<in> of traced lots went into transformations here and <out> came out", with both numbers in `mono`. Otherwise keep the current sentence.
3. `GAP_LABEL`: add `missing_cte: 'Missing critical tracking event'` and `mass_balance_unknown: 'Mass balance could not be checked'`. The `Record<GapKind, string>` type makes a missing label a compile error.
4. `GAP_ORDER`: insert `missing_cte` after `missing_ship` and `mass_balance_unknown` after `mass_balance`. Without this, `GapGroups` would never render the new kinds.

**File**: `apps/web/components/seance/SupplyMap.tsx` (BFA-R5; 2.11)

1. Lines 123-126: render `locationPounds(n)` instead of `formatLb(n.quantityLb)`. Theme tokens and classes are unchanged, so both themes keep their contrast.

**File**: `apps/web/lib/crew/agents.ts` (BFA-R3)

1. Line 125-127: when no row is flagged but some rows have `status: 'unknown'`, say "Mass balance: no transformation over tolerance; n could not be checked (missing pounds)." instead of "every transformation on this path is within tolerance". The flagged branch is unchanged. Scenario 0412 has no unknown row, so its text does not change.

**File**: `docs/FDA_EXPORT_COLUMNS.md` (BFA-R6; 2.15)

1. Replace "One row per (event, TLC)." with one row per (event, TLC, role, unit) plus the out-of-trace input lots of in-scope transforms, and add Lot Role and Unit of Measure to the stated sort order.
2. Row 11 applies to ship, receive, transform (outputs) and initial_pack. Row 15 source becomes `kdes.field_name` (harvest) / `kdes.harvest_location` (cool) and applies to harvest and cool.

**File**: `docs/PBT_PLAN.md` (BFA-R7; 3.11)

1. Row 6: "FDA sheet rows equal, by (event, TLC, role, unit), the in-scope lines of traced lots plus the input lines of in-scope transforms; every (event, traced TLC) pair is covered; no duplicates; sorted by event time, CTE, TLC, event id, role, unit".

**File**: `.kiro/specs/bugfix-auditor-2026-11-30/golden-change.md` (new; BFA-R7; 3.12)

The hand-off note for the human who maintains `fixtures/golden/`. The implementation writes it; nobody edits the fixture by agent. Contents:

1. Why: BFA-R1 adds the out-of-trace inputs of transforms `ev-04274` and `ev-04475`.
2. The expected failure: `packages/export/src/golden.test.ts` (FX-9) fails with 82 rows against 78, and no other cell differs.
3. The 4 exact CSV lines to insert and where, as in `requirements.md` 3.12, regenerated by running the fixed `buildRows` on seed 412 and diffed against the current fixture so the note matches real output, not the hand-written preview.
4. A statement that `fixtures/golden/scenario-0412.json` needs no change, and that BFA-R2 and BFA-R6 change no golden row.
5. The command to verify after the human applies the change: `pnpm vitest run packages/export/src/golden.test.ts`.

**File**: `apps/web/app/api/gaps/route.test.ts` (BFA-R4; conflict with 3.13)

1. Line 38 asserts that the Coldharbour partner filter returns exactly `[['missing_ship', 'TLC-ROM-0412']]`. Requirement 2.8 makes that filter also return `['missing_cte', 'TLC-ROM-0412']`, so the assertion cannot stay as written while 2.8 holds. The design extends the expected list to both gaps (stricter: it still requires the `missing_ship` gap and pins the new one). This is the only existing assertion that changes, and it needs the user's approval because 3.13 says every existing test passes unchanged.

## Testing Strategy

### Validation Approach

First, write the regression tests and run them on the unfixed code to confirm each counterexample fails for the hypothesised reason. Then apply the fixes and run the same tests plus the preservation checks. Verification commands: `pnpm vitest run`, `pnpm exec tsc -p tsconfig.json`, `pnpm --filter @lotzero/web typecheck`. The only acceptable failure is `packages/export/src/golden.test.ts` (FX-9), with the 78 → 82 row difference recorded in `golden-change.md`.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples on the unfixed code and confirm or refute the root causes.

**Test Plan**: Add the tests below beside the code, named with BFA and original IDs, and run them before changing any source file.

**Test Cases**:

1. **BFA-R1 / FX-R1.1 seed 412** (`packages/export/src/rows.test.ts`): `buildRows(trace(buildGraph(generateSeed(412)), 'TLC-ROM-0412', 'both'))` contains input rows for TLC-GRL-8268 (380 LB), TLC-CAR-2506 (160 LB) on `BR-HC-20261124-02` and TLC-GRL-0990 (340 LB), TLC-CAR-7073 (160 LB) on `BR-HC-20261125-02`, with products "Green leaf lettuce" / "Shredded carrot", and 82 rows in total (will fail: 78 rows).
2. **BFA-R2 / FX-R2.2 hand-built** (`rows.test.ts`): transform lists `a` input 10 LB and `a` output 4 CA; expect two rows, `input` 10 LB and `output` 4 CA, in that order (will fail: one `input/output` row).
3. **BFA-R3 / TE-R3.1 hand-built** (`packages/trace/src/trace.test.ts`): input 100 lb, output 5 CA without pounds; expect `status: 'unknown'`, `unknownLbTlcs: ['b']`, and one `mass_balance_unknown` gap (will fail: no status, no gap).
4. **BFA-R4 / GC-8 seed 412** (`trace.test.ts` or `packages/seed/src/seed.test.ts`): `dataGaps(generateSeed(412))` contains exactly one `missing_cte` gap: TLC-ROM-0412, `ev-04243`, Coldharbour Cooling's location id, `tp-coldharbour-cooling` (will fail: none).
5. **BFA-R5 / TE-R2.2 seed 412** (`trace.test.ts`): Hollow Creek Plant 1 in the trace has `quantityLb` 9,024, `inputLb` 4,200, `outputLb` 4,824, and its `MapNode` has the same split (will fail: fields absent).
6. **BFA-R6 / FX-R1.2 hand-built** (`rows.test.ts`): `initial_pack` with `tlc_source` = a packer GLN and `cool` with `harvest_location` = a farm id; expect column 11 and column 15 resolved to "name (GLN …)", and an unknown `harvest_location` shown as given (will fail: empty cells).
7. **BFA-R5 / UI-R table twin** (`apps/web/lib/ui/format.test.ts`, new): `locationPounds` returns the split text when both figures exist and `formatLb(quantityLb)` otherwise (will fail: helper missing).

**Expected Counterexamples**:

- 78 rows instead of 82 for seed 412, caused by the trace-keyed filter at `rows.ts:80`.
- One joined-role row with a dropped quantity, caused by the per-TLC fold at `rows.ts:78-87`.
- A mass balance row indistinguishable from a balanced one; no gap.
- No gap for TLC-ROM-0412 at Coldharbour Cooling.
- A single 9,024 lb figure at Hollow Creek Plant 1.

If a test passes on the unfixed code, the root cause for that BFA is refuted and the hypothesis is revisited before changing code.

### Fix Checking

**Goal**: For every input where the bug condition holds, F' satisfies Properties 1 to 6.

**Pseudocode:**

```
FOR ALL X WHERE isBugCondition(X) DO
  g := buildGraph(X.ds); t := trace'(g, X.root, X.direction)
  rows := buildRows'(t, g.dataset, X.range)
  ASSERT rowKeys(rows) = oracleKeys(t, g.dataset, X.range)           // Properties 1, 2, 9
  ASSERT FOR ALL (e, tlc, uom): SUM(rows.Quantity) = SUM(lines.quantity)  // Property 2
  ASSERT FOR ALL transform e WITH a pounds-less line:
         massBalanceRow'(e).status = 'unknown' AND NOT flagged
         AND COUNT(gaps' WHERE kind = 'mass_balance_unknown' AND eventId = e.id) = 1   // Property 3
  ASSERT FOR ALL (r, l) WHERE isBugCondition_R4: COUNT(missing_cte gaps for (l.tlc, r.id)) = 1   // Property 4
  ASSERT FOR ALL transform locations loc:
         loc.inputLb = SUM traced input lb AND loc.outputLb = SUM traced output lb   // Property 5
  ASSERT column 11 / 15 resolved for initial_pack / cool rows                 // Property 6
END FOR
```

### Preservation Checking

**Goal**: For every input where the bug condition does not hold, F'(X) = F(X).

**Pseudocode:**

```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT buildRows(X) = buildRows'(X)
  ASSERT trace(X) = trace'(X)            // including massBalance rows with no new keys
  ASSERT dataGaps(X.ds) = dataGaps'(X.ds)
END FOR
FOR ALL X DO
  ASSERT trace(X).lots = trace'(X).lots
  ASSERT MAP quantityLb OVER trace(X).locations = MAP quantityLb OVER trace'(X).locations
END FOR
```

**Testing Approach**: Property-based testing fits preservation because the bug conditions are structural (transform present, multi-line TLC, pounds-less line, cooler receive) and generators can produce many graphs on both sides of them. The original F is not kept in the code after the fix, so the preservation properties compare F' against an independent oracle that encodes today's behavior on ¬C inputs, and the example tests below pin today's values captured from the unfixed code.

**Test Plan**: Before the fix, record today's outputs for the preservation examples. After the fix, assert they are unchanged.

**Test Cases**:

1. **Row preservation** (3.1, 3.3, 3.8): on a hand-built dataset with ship, receive, harvest and an all-in-trace transform, capture the rows from the unfixed code and assert `toEqual` after the fix.
2. **Mass balance preservation** (3.4): existing `trace.test.ts:167-176` keeps passing unchanged, including the exact `toEqual` at line 175; seed 412 still flags only `ev-04266` (1,640 → 1,734); `sql-parity.test.ts` keeps passing.
3. **Gap preservation** (3.5): existing `trace.test.ts:264-290`, `seed.test.ts:124` and `seed.test.ts:219`, `server.test.ts:79-86` keep passing; a cooler receive followed by a `cool` event at the same cooler gives no `missing_cte`; a receive at a DC gives none.
4. **Location preservation** (3.7): `trace.test.ts:145-157` and `:159-165` keep passing; non-transform locations have no `inputLb`/`outputLb` keys.
5. **Scope preservation** (3.2): the golden JSON comparison and the scope route tests keep passing; e2e `flow-a`/`flow-b` count checks are unaffected (they read counts, not location pounds).

### Unit Tests

- `packages/export/src/rows.test.ts`: BFA-R1 seed 412 rows (test case 1), BFA-R1 out-of-trace input with no lot record gets an empty product, BFA-R1 out-of-trace outputs and non-transform lines stay excluded (2.3), BFA-R2 split rows and their order (2.4, 2.5), BFA-R6 columns 11 and 15 (2.13, 2.14), formula injection in a new product / column 15 value starting with `=` via `toCsv` (3.9).
- `packages/trace/src/trace.test.ts`: BFA-R3 unknown state and gap (2.6, 2.7), BFA-R4 `missing_cte` on a hand-built cooler and its removal once a `cool` event is added (2.8, 2.9), BFA-R4 partner filter returns the gap for the cooler's partner, BFA-R5 split figures on the `network()` fixture (P: `inputLb` 75, `outputLb` 120, `quantityLb` 220) and on seed 412.
- `apps/web/lib/ui/format.test.ts`: `locationPounds` both branches.
- `apps/web/lib/crew/agents.test.ts`: the briefing line with an unknown mass balance row.
- Typecheck covers `GAP_LABEL` completeness for the new `DataGap` kinds (3.6).

### Property-Based Tests

- **PBT 6 superset** (`packages/export/src/rows.pbt.test.ts`, Property 9): the oracle walks every in-range event and collects `(event id, TLC, role, uom)` for lines of in-trace TLCs, plus `(event id, TLC, 'input', uom)` for input lines of transforms that touch the trace. Assert rows by key equal the oracle; assert every `(event id, in-trace TLC)` pair from today's oracle is covered by at least one row; keep the no-duplicate, sort-order (now six keys) and CSV row-count assertions and the positive control. The arbitraries stay `arbSupplyDag` and `arbSupplyGraphWithRework`.
- **Quantity conservation** (Property 2, `rows.pbt.test.ts`): on the same arbitraries, for each (event, TLC, unit) the summed Quantity of its rows equals the summed quantity of the matching lines.
- **Mass balance unknown** (Property 3, `packages/trace/src/trace.pbt.test.ts`): on `arbSupplyDag`, drop `quantityLb` from one random line of one transform; exactly that transform becomes `unknown` with `flagged: false`, every other row is unchanged, and `dataGaps` gains exactly one `mass_balance_unknown` gap. PBT 5 stays as it is.
- **Split pounds** (Property 5, `trace.pbt.test.ts`): on `arbSupplyDag`, for every traced location, `inputLb`/`outputLb` are present iff a transform of a traced lot happens there, and equal the oracle sums; `quantityLb` equals the value of the pre-fix formula (re-implemented in the test as the oracle).
- **Scope unchanged** (Property 8): PBT 3, 4, 8 and 9 in `docs/PBT_PLAN.md` keep passing unchanged.

### Integration Tests

- `apps/web/app/api/export/fda/route.test.ts`: the seed 412 CSV has 82 data rows and contains the four out-of-trace input rows; the XLSX has the same row count.
- `apps/web/app/api/gaps/route.test.ts`: the Coldharbour filter returns `missing_ship` and `missing_cte` for TLC-ROM-0412 (the one assertion change, pending approval); after posting a session that contains the confirmed fax `cool` event for TLC-ROM-0412, the `missing_cte` gap is gone (2.9).
- `apps/web/app/api/trace/[tlc]/route.test.ts`: the response parses with the extended `TraceResult` and Hollow Creek Plant 1's node carries `inputLb` 4,200 / `outputLb` 4,824.
- `packages/mcp-server/src/server.test.ts`: `trace_lot` locations still equal the engine's (now with the split fields) and `list_data_gaps` count still equals `dataGaps(ds).length`.
- Manual check in both themes (Haunted and Lights On): the Hollow Creek Plant 1 map label, table cell and detail show "4,200 lb in · 4,824 lb out", and the gaps panel lists "Missing critical tracking event" with the TLC-ROM-0412 message.
