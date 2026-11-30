# Re-audit 2026-11-30 Bugfix Design

## Overview

This design fixes the four new findings of the fda-auditor re-audit (`docs/kiro-evidence/10-fda-auditor-reaudit.md`), as specified in `requirements.md` (BFR-R1 to BFR-R5) under the accepted decisions D1 to D8.

| BFR ID | Defect | Fix in one line |
|--------|--------|-----------------|
| BFR-R1 | Hold Lists (`holds.ts`) and `scopeShrink` (`scope.ts`) choose counted events per (location, TLC), so a shipment with no receipt is hidden when another shipment of the same lot to the same site was received (RA-R2.2, FX-R6) | One shared pure helper pairs ship lines with receive lines one-to-one in time order (D1) and returns every receive line plus every unmatched ship line (D2); both callers use it (D3) |
| BFR-R2 | Chat and fax intake store `kdes.tlc_source` as the location name (CHAT-R9.7, FAX-R2.1), which `lookup().source` cannot resolve, so column 11 and the template's TLC Source cells lose the GLN (FX-R1.2, FXT-R3.5) | Store `gln`, else `id` (D5, D6) |
| BFR-R3 | Template `dated()` falls back to the event day only for an absent date KDE, not a blank one (FXT-R4.1), while `dataGaps` calls a blank KDE missing (TE-R4) | Use the `dataGaps` blank test |
| BFR-R4 | No test proves that chat data reaches the session only through `POST /api/ingest/confirm` after a Confirm click (product rule 2, CHAT-R7.5, CHAT-R8.2, CHAT-R10.6) | Add route tests and a Playwright test; fix any path they expose (2.19) |

Seed 412 has no instance of any bug condition, so the golden files, the 27 seed Hold Lists, `scopeShrink` (2,544 lb) and every seed-based export stay byte-identical (3.4, 3.11). Every change is in pure `packages/*` code or in tests, plus the spec texts named in D8. No dependency is added (3.14).

## Glossary

- **Bug_Condition (C)**: `isBugCondition_R1` to `isBugCondition_R4` in `requirements.md`, repeated below with the code they refer to.
- **Property (P)**: the Expected Behavior clauses 2.1 to 2.19 of `requirements.md` for inputs where C holds.
- **Preservation**: the Unchanged Behavior clauses 3.1 to 3.16; for inputs where no C holds, F'(X) = F(X).
- **F / F'**: the code before and after the fix.
- **Hold Location, Hold Line, listable lot**: as in `.kiro/specs/recall-action-pack/requirements.md` (RA Assumption 1). Hold Locations and listable lots come only from the trace result.
- **Ship line / receive line**: one `EventLot` of a `ship` event whose `toLocationId` is a target location, or of a `receive` event whose `locationId` is a target location, for a lot in the set being counted. Targets are Hold Locations in `holdLists` and stores in `scopeShrink`.
- **Match key** (D1): `(tlc, target, shipFrom, ref)`, where `target` is the ship's `toLocationId` or the receive's `locationId`; `shipFrom` is the receive's `fromLocationId ?? ''` and the ship's `fromLocationId ?? locationId`; `ref` is `kdes.ref_doc_number?.trim() ?? ''`. Units are not in the key.
- **Counted line**: a receive line, or a ship line that no receive line matches (D2).
- **`countedLines`**: the new shared helper in `packages/export/src/receipts.ts`.
- **`via`**: the `HoldLine` field in `packages/core/src/api.ts:200`, widened with `receive_and_ship` (D4).
- **TLC Source value**: the `kdes.tlc_source` string an intake path writes.
- **Blank KDE**: `''` or only whitespace; the test is `!value?.trim()` (`packages/trace/src/gaps.ts:59`).
- **Confirmation gate**: chat or fax data enters the session only through `POST /api/ingest/confirm` after the user clicks Confirm.

## Bug Details

### Bug Condition

**BFR-R1.** `holdLists` (`packages/export/src/holds.ts:60–63`) collects receive and ship candidates per (Hold Location, TLC), then counts `c.receive` when it is non-empty and `c.ship` otherwise. `scopeShrink` (`packages/export/src/scope.ts:50–63`, inner `side`) sums pounds per (lot, store) into `received` and `shipped` maps and takes `received.get(s) ?? shipped.get(s)`. Neither looks at individual shipments, so a second shipment with no receipt vanishes when any receipt of the lot exists at the target. The Hold List property generator (`holds.testing.ts:15–42`) never builds that case and `refHolds` (`holds.testing.ts:74–79`) encodes the same rule, so the properties pass on F (1.4).

**BFR-R2.** `batchCardToEvents` (`packages/ingest/src/chat/confirm.ts:138`) writes `kdes: { tlc_source: location.name, … }`. `extractionToEvents` (`packages/ingest/src/fax.ts:240–241`) writes `kdes.tlc_source = source.name`. `lookup().source` (`packages/export/src/lookup.ts:23`) resolves by GLN then id, so `buildRows` (`rows.ts:110–114`) writes the bare name in column 11 and the template's TLC Source code (`template.ts:45–52`) writes only `src.ref = <name>`.

**BFR-R3.** `dated` (`packages/export/src/template.ts:60`) is `toFdaDate(kde ?? eventDay(e.eventTime))`; `''` and `' '` are not nullish, so they are written as the CTE date for `harvest` (line 79), `cool` (line 90) and `initial_pack` (line 100).

**BFR-R4.** Reading the code found no defect (requirements, "Concrete counterexamples", R4). The condition is the absence of tests.

**Formal Specification:**

```
FUNCTION isBugCondition_R1(trace, ds, L, tlc)
  INPUT: a trace result, its dataset, a Hold Location L (or a store L for scopeShrink), a listable lot tlc
  OUTPUT: boolean
  R := receive lines of tlc at L
  S := ship lines of tlc to L
  RETURN |R| > 0 AND EXISTS s IN S: s is unmatched after pairing (D1)
END FUNCTION

FUNCTION isBugCondition_R2(input)
  INPUT: a confirmed chat batch card or fax page, with its dataset
  OUTPUT: boolean
  src := the transformation location (chat) or ds.lots[tlc].sourceLocationId's location (fax)
  RETURN src IS DEFINED AND src.name <> (src.gln OR src.id)
END FUNCTION

FUNCTION isBugCondition_R3(e)
  INPUT: a CanonicalEvent written to the template
  OUTPUT: boolean
  k := { harvest: 'harvest_date', cool: 'cooling_date', initial_pack: 'pack_date' }[e.cteType]
  RETURN k IS DEFINED AND e.kdes[k] IS DEFINED AND trim(e.kdes[k]) = ''
END FUNCTION

FUNCTION isBugCondition_R4(path)
  INPUT: a server route or UI code path
  OUTPUT: boolean
  RETURN path adds an event or lot to the session (appendDelta) or to a server-held record
     AND the data did not come from POST /api/ingest/confirm after a Confirm click
END FUNCTION
```

### Examples

- **R1, Hold Lists.** DC `D` ships 10 CA (100 lb) of `FIN-1` to store `S` on `ASN-1` and 6 CA (60 lb) on `ASN-2`. `S` records only the receive of `ASN-1`. F: `S` has one Hold Line, 10 CA, 100 lb, `eventIds` = [receive ASN-1], `via = 'receive'`. Expected: 16 CA, 160 lb, `eventIds` = [receive ASN-1, ship ASN-2] in time order, `refDocNumber = 'ASN-1; ASN-2'`, `via = 'receive_and_ship'`.
- **R1, scopeShrink.** Same dataset, root `FIN-1`: F gives `lotLevel.lbs = 100`; expected 160, equal to the summed store pounds of the Hold Lists (FX-R6).
- **R2, chat.** The sample card (CHAT A1) at Hollow Creek Plant 1: F stores `tlc_source = 'Hollow Creek Plant 1'`; column 11 of its output rows is `Hollow Creek Plant 1`. Expected `tlc_source = '0999900000017'` and column 11 `Hollow Creek Plant 1 (GLN 0999900000017)`; the Transformation tab fills the TLC Source description cells and `src.ref = 'GLN 0999900000017'`.
- **R2, fax.** Confirming the TLC-ROM-0412 cooling record: F stores `tlc_source = 'Marrow Field'` (`fax.test.ts:84`); expected the Marrow Field GLN read from the seed dataset.
- **R3.** A `cool` event with `cooling_date = ' '` at `2026-11-03T06:10:00-08:00`: F writes `' '` as Cooling Date; expected `11/03/2026`.
- **Edge cases, not bugs.** Two ships and two receives on the same key are paired one-to-one and count as the two receives. A receive in CA matching a ship in LB is still a match (units are not in the key). A receive with no matching ship counts, as today.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Hold Lists where every ship line to a Hold Location is matched, or where a (Hold Location, TLC) has no receive line, keep exactly today's lines, fields, totals, order and `via` (3.1, 3.3). This covers the 27 seed Hold Lists and their CSV and HTML renderings (3.4).
- Hold Locations and listable lots still come only from the trace (3.2, RA-R1, TE-R2, product rule 1).
- `scopeShrink` on seed 412 returns the same lot-level and SKU-level stores, lots and pounds; PBT 8 monotonicity still holds (3.4).
- Chat and fax confirmation return the same event ids, CTEs, lots, quantities, pounds, confidence, `rawRef`, KDEs other than `tlc_source`, new lots and warnings (3.5, 3.6). Both event ids are derived from content that excludes `kdes`, so confirming twice still gives one id.
- Events whose `tlc_source` is already a GLN or id (seed, X12, CSV) export as today; `lookup().source` is unchanged and still writes an unresolved value as given (3.7). Old session events keep their stored name until the session is purged (D5).
- Non-blank date KDEs are converted or written as recorded; absent KDEs use the event day; Shipping, Receiving and Transformation dates use the event day; sortable column 14 is untouched (3.8, 3.9).
- Chat, inbox, webhook and confirm routes keep their status codes, bodies, rate limits and validation; the UI still flags low-confidence fields and requires Confirm (3.10, D7).

**Scope:**
All inputs where no `isBugCondition_Rn` holds are unaffected. That includes:
- datasets whose ship lines to DCs and stores are all matched, or have no receipts (seed 412: all 2,251 ship lines are matched);
- events from the seed, X12 and CSV intake;
- template rows of events with absent or non-blank date KDEs, and every Shipping, Receiving and Transformation row;
- every request to the chat, inbox, webhook and confirm routes.

## Hypothesized Root Cause

1. **Wrong aggregation grain (BFR-R1).** The ship + receive pair rule was written per (location, TLC) as a shortcut to "count a delivery once" (RA Assumption 2). The correct grain is the shipment, which needs pairing. Both `holds.ts` and `scope.ts` carry their own copy of the shortcut.
2. **Test model mirrors the code (BFR-R1).** `refHolds` restates the per-(location, TLC) rule and the generator never makes a partial receipt, so the defect cannot surface. The base arbitraries also give every ship and receive its own `ref_doc_number` (`D-${seq}` in `packages/trace/src/testing/arbitraries.ts:80`), which the hold generator must align before D1 can match them.
3. **Display value used as a key (BFR-R2).** Chat and fax intake were written against CHAT-R9.7's wording ("the transformation location's name"), while the exporters treat `tlc_source` as a key (GLN, then id) as X12 does (`packages/x12/src/canonical.ts:87`).
4. **Nullish check used where a blank check is needed (BFR-R3).** `??` treats `''` as present; `dataGaps` uses `?.trim()`.
5. **Untested caller (BFR-R4).** `batchCardToEvents` is pure and returns a `SessionDelta`; the gate lives in the routes and the UI, where no test pins it.

## Correctness Properties

Property 1: Bug Condition - Every shipment without a receipt is counted (BFR-R1)

_For any_ trace, dataset, Hold Location L, listable lot and Unit of Measure u where `isBugCondition_R1` holds, the fixed `holdLists` SHALL return a Hold Line whose quantity equals the summed quantity in u of the lot's receive lines at L plus its unmatched ship lines (D1) to L, whose `eventIds`, ship-from, reference document fields and received time include the unmatched ships' events, whose pounds are null when any counted line lacks `quantityLb`, and whose `via` is `receive_and_ship` when both kinds are counted; and the fixed `scopeShrink` SHALL sum the same counted lines' pounds per (lot, store).

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8**

Property 2: Bug Condition - Intake stores a resolvable TLC Source (BFR-R2)

_For any_ confirmed chat batch card or fax page where `isBugCondition_R2` holds, the fixed intake SHALL store `kdes.tlc_source` as the source location's GLN, or its id when it has no GLN, so that `lookup().source` resolves it and column 11 and the template's TLC Source cells describe that location with its GLN.

**Validates: Requirements 2.9, 2.10, 2.11, 2.12**

Property 3: Bug Condition - Blank date KDEs fall back to the event day (BFR-R3)

_For any_ `harvest`, `cool` or `initial_pack` event where `isBugCondition_R3` holds, the fixed template builder SHALL write the event day in `mm/dd/yyyy` as the CTE date, agreeing with `dataGaps`, which reports the KDE missing.

**Validates: Requirements 2.13, 2.14**

Property 4: Bug Condition - Chat data reaches the session only through Confirm (BFR-R4)

_For any_ request to the chat demo, Telegram, WhatsApp or inbox routes, the response SHALL contain no `events`, `lots` or `locations`, and the browser session SHALL gain the chat event only after the user clicks Confirm and `POST /api/ingest/confirm` responds.

**Validates: Requirements 2.15, 2.16, 2.17, 2.18, 2.19**

Property 5: Preservation - Hold Lists and scope shrink outside the bug condition (BFR-R1)

_For any_ trace and dataset where `isBugCondition_R1` holds for no (location, lot), the fixed `holdLists` and `scopeShrink` SHALL produce the same result as the original functions, preserving lines, fields, `via`, totals, order, notes, CSV and HTML output, and seed 412's 27 Hold Lists and 2,544 lb.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

Property 6: Preservation - Intake events except `tlc_source` (BFR-R2)

_For any_ chat batch card or fax page, the fixed confirmation SHALL return the same result as the original, except `kdes.tlc_source`, preserving event ids, lots, quantities, pounds, confidence, other KDEs, new lots and warnings; and _for any_ event whose `tlc_source` is already a GLN or id, sortable rows and template cells SHALL be unchanged.

**Validates: Requirements 3.5, 3.6, 3.7**

Property 7: Preservation - Template dates outside the bug condition (BFR-R3)

_For any_ event where `isBugCondition_R3` does not hold, the fixed template builder SHALL write the same date cells as the original, and the sortable spreadsheet SHALL be unchanged.

**Validates: Requirements 3.8, 3.9**

Property 8: Preservation - Routes, goldens and project constraints (BFR-R4, BFR-R5)

_For any_ request to the chat and confirm routes, the fixed system SHALL return today's statuses and bodies; the golden comparisons SHALL pass with `fixtures/golden/` untouched; every existing unit, property, SQL parity and e2e test SHALL pass with only the assertions listed in 3.12 changed to the corrected value.

**Validates: Requirements 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16**

## Fix Implementation

### Changes Required

#### BFR-R1: shared shipment matching (RA-R2.2, RA-R2.3, FX-R6, D1–D4)

**File**: `packages/export/src/receipts.ts` (new, pure, not exported from `index.ts`)

**Function**: `countedLines`

```ts
export interface CountedLine {
  event: CanonicalEvent;
  line: EventLot;
  /** index of the line in event.lots, for a stable order */
  index: number;
  via: 'receive' | 'ship';
  /** the Hold Location or store the line delivers to */
  target: string;
}

/** Every receive line plus every ship line no receive line matches (D1, D2). Pure; never throws. */
export function countedLines(
  events: readonly CanonicalEvent[],
  isTarget: (locationId: string) => boolean,
  isLot: (tlc: string) => boolean,
): CountedLine[];
```

**Matching algorithm** (one-to-one, in time order):

```
FUNCTION countedLines(events, isTarget, isLot)
  groups := Map<key, { ships: CountedLine[], receives: CountedLine[] }>
  FOR EACH e IN events, FOR EACH (line, i) IN e.lots
    IF e.cteType = 'receive' THEN target := e.locationId;  from := e.fromLocationId ?? ''
    ELSE IF e.cteType = 'ship' AND e.toLocationId IS DEFINED THEN
         target := e.toLocationId; from := e.fromLocationId ?? e.locationId
    ELSE CONTINUE
    IF NOT isTarget(target) OR NOT isLot(line.tlc) THEN CONTINUE
    ref := e.kdes.ref_doc_number?.trim() ?? ''
    key := JSON.stringify([line.tlc, target, from, ref])      // no separator collisions
    append { event: e, line, index: i, via, target } to groups[key].ships or .receives

  out := []
  FOR EACH group IN groups
    order := (a, b) => Date.parse(a.event.eventTime) - Date.parse(b.event.eventTime)
                       || cmp(a.event.id, b.event.id) || a.index - b.index
    sort group.ships and group.receives by order
    k := min(|ships|, |receives|)            // ships[0..k) pair with receives[0..k)
    out += group.receives                    // every receive counts (D2)
    out += group.ships[k ..]                 // only the unmatched ships count
  RETURN out
END FUNCTION
```

Pairing the i-th ship with the i-th receive of the same key is a one-to-one matching whose result depends only on the data (event time, then event id by `cmp`, then line index). A receive is allowed to precede its ship in time; D1 does not order them. Under D2 only which ships are left over matters, and with this order the latest ships of a key are the unmatched ones. Cost is O(n log n) in the number of lines.

On ¬C input the helper returns exactly today's counted set: if a (target, TLC) has receives and every ship is matched, it returns the receives; if it has no receives, every ship is unmatched and it returns the ships.

**File**: `packages/export/src/holds.ts`

**Function**: `holdLists`

1. Replace step 3 (the `acc` loop, lines 40–53) and step 4 (lines 60–63) with one call: `countedLines(ds.events, (id) => hold.has(id), (t) => listable.has(t))`, grouped into `Map<locationId, Map<tlc, CountedLine[]>>` in first-seen order.
2. Keep step 5 (one Hold Line per Unit of Measure) and the field rules unchanged: `quantity` sums the counted lines in that unit; `lb` is null when any lacks `quantityLb` (RA-R2.4); `events` are the distinct counted events sorted by `byTimeThenId`; `receivedAt`, `shipFrom` (`fromLocationId` resolved to a name, as today), `refDocType`, `refDocNumber` and `eventIds` come from them (2.3).
3. Set `via` per Hold Line from its counted lines: all receives → `'receive'`, all ships → `'ship'`, both → `'receive_and_ship'` (2.4, D4). On ¬C input every line of a (location, TLC) has the same kind, so `via` equals today's per-(location, TLC) value.
4. Remove the `Entry` and `Candidates` interfaces. Steps 6 to 8 (totals, empty-list note, ordering) are unchanged (3.3). Locations and lots still come only from `trace` (3.2).

**File**: `packages/export/src/scope.ts`

**Function**: `scopeShrink` (inner `side`)

1. Keep the `reached` computation (any receive at, or ship to, a store of the lot), so the store sets are unchanged (3.4).
2. Replace the `received` / `shipped` maps and the `received.get(s) ?? shipped.get(s)` sum with `for (const c of countedLines(g.eventsByTlc.get(t) ?? [], (id) => stores.has(id), (x) => x === t)) lbs += c.line.quantityLb ?? 0;` (2.6). Missing pounds still count as 0, as `lbOf` does today. Remove `lbOf`.
3. Update the doc comment to describe the per-shipment rule.

**File**: `packages/core/src/api.ts:200`

`via: z.enum(['receive', 'ship', 'receive_and_ship'])`, comment: "which event types the quantity came from". No other `HoldLine` field changes. Nothing in `apps/web` or `packages/mcp-server/src` reads `via`; `holds-csv.ts` and `holds-html.ts` do not write it. The MCP bundle (`packages/mcp-server/dist`) picks the enum up on its next build.

**Spec texts** (D8, 3.12): `.kiro/specs/recall-action-pack/requirements.md` Assumption 2 (line 26) and RA-R2.2 are reworded to "every receive, plus every ship that no receive matches on (TLC, ship-from, reference document number), paired one-to-one in time order"; the `HoldLine` schema in `.kiro/specs/recall-action-pack/design.md:375` gets the widened enum. The `scopeShrink` comment and FX-R6 wording that restate the rule are updated the same way.

#### BFR-R2: TLC Source as a key (CHAT-R9.7, FAX-R2.1, FX-R1.2, FXT-R3.5, D5, D6, D8)

**File**: `packages/ingest/src/chat/confirm.ts:138`, **Function**: `batchCardToEvents`
- `kdes: { tlc_source: location.gln || location.id, … }`. `||` rather than `??` so an empty GLN falls back to the id, matching the truthiness `lookup()` uses (`l.gln ? …`). The event id content (lines 122–126) does not include `kdes`, so ids are unchanged (3.5).

**File**: `packages/ingest/src/fax.ts:241`, **Function**: `extractionToEvents`
- `if (source) kdes.tlc_source = source.gln || source.id;`. The fax event id (`${tlc}|${cteType}|${eventTime}|${locationId}|${suffix}`) excludes `kdes` (3.6).

No exporter change: `lookup().source`, `rows.ts:110–114` and `template.ts:45–52` already resolve a GLN or id (3.7). No migration of old session events (D5).

**Spec text**: CHAT-R9.7 in `.kiro/specs/chat-intake/requirements.md:189` becomes "`tlc_source` (the transformation location's GLN, or its id when it has no GLN)" (2.12). The FAX design text that names the location name, if any, is updated the same way.

#### BFR-R3: blank date KDE (FXT-R4.1, TE-R4)

**File**: `packages/export/src/template.ts:60`, **Function**: `dated`

```ts
const dated = (kde: string | undefined, e: CanonicalEvent): string =>
  toFdaDate(kde?.trim() ? kde : eventDay(e.eventTime));
```

A non-blank KDE is passed unchanged, so `toFdaDate` converts `YYYY-MM-DD` and keeps any other value as recorded (3.8). Calls with `undefined` (Shipping, Receiving, Transformation) behave as today. `rows.ts` column 14 is not touched (3.9). The cell still passes through `neutralise` in `template-xlsx.ts` (3.16).

#### BFR-R4: confirmation gate (CHAT-R7.5, CHAT-R8.2, CHAT-R9, CHAT-R10.6, product rule 2)

Tests only (see Testing Strategy). Paths read and expected to pass: `apps/web/app/api/ingest/chat/demo/route.ts:22–27`, `apps/web/lib/server/chat-webhook.ts:37–49`, `apps/web/app/api/ingest/chat/inbox/route.ts:15`, `apps/web/app/api/ingest/confirm/route.ts:39` (returns the delta, stores nothing), and the `appendDelta` call sites in `apps/web/components/intake/ChatIntake.tsx:100–126` and `apps/web/components/intake/Intake.tsx:139`, `173–178`, `289–302`, all inside click handlers. If a test fails, the offending path is changed to keep the data pending and the fix is written to `.kiro/specs/bugfix-reaudit-2026-11-30/gate-findings.md` (2.19).

#### BFR-R5: constraints

- `fixtures/golden/` is not edited, regenerated or bypassed. No change is expected. If `golden.test.ts` fails, the exact diff goes to `.kiro/specs/bugfix-reaudit-2026-11-30/golden-change.md` and the golden file stays as is (3.11).
- No dependency is added, including workspace dependencies: the chat-to-export regression test lives in `apps/web`, which already depends on `@lotzero/ingest`, `@lotzero/export`, `@lotzero/trace` and `@lotzero/seed`.
- `packages/*` stay pure; no `any`; no non-null assertions outside tests; no hardcoded scenario values (counts and GLNs in tests are read from the dataset or from `PINNED_GLNS`); no commit or push (3.14–3.16).

## Testing Strategy

### Validation Approach

First run exploration tests on F to show each counterexample and confirm the root causes. Then apply the fixes and run fix checks (Properties 1–4) and preservation checks (Properties 5–8). Test names cite the BFR and original IDs, for example `BFR-R1 / RA-R2.2: a shipment with no receipt is counted beside a received one`.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples on the UNFIXED code and confirm the hypotheses. Results go to `.kiro/specs/bugfix-reaudit-2026-11-30/exploration-results.md`.

**Test Plan**: Add the regression tests below before changing production code and record which fail on F and why.

**Test Cases**:
1. **Partial receipt, Hold Lists** (`holds.test.ts`): the hand-built `D` / `S` / `FIN-1` dataset from Examples; expect 16 CA, 160 lb, two event ids, `via = 'receive_and_ship'` (fails on F: 10 CA, 100 lb, `'receive'`; the enum value does not exist yet).
2. **Partial receipt, scopeShrink** (`scope.test.ts`): same dataset; expect `lotLevel.lbs = 160` and equal to the summed store pounds of `holdLists` (fails on F: 100).
3. **Chat column 11** (`apps/web/lib/server/chat-export.test.ts`, new): confirm the sample card through `batchCardToEvents` on seed 412, merge the delta with `mergeDataset`, trace an output TLC, run `buildRows` and `buildTemplateSheets`; expect column 11 `Hollow Creek Plant 1 (GLN <PINNED_GLNS[LOC.plant]>)` and Transformation `src.ref = 'GLN …'` with the TLC Source description cells filled (fails on F: bare name).
4. **Fax `tlc_source`** (`fax.test.ts:84`, assertion changed per 3.12): expect the Marrow Field GLN read from the seed dataset (fails on F: `'Marrow Field'`).
5. **Blank date KDE** (`template.test.ts`): `harvest_date`, `cooling_date`, `pack_date` each `''` and `'  '`; expect the event day in `mm/dd/yyyy` (fails on F: the blank is written).
6. **Gate tests** (route tests and Playwright, see Integration Tests): expected to pass on F, which confirms that BFR-R4 has no defect.
7. **Measurements**: on seed 412, count ship lines to DCs and stores left unmatched beside a receive under D1 (expected 0, confirming 3.4 and 3.11); on `arbHoldDataset` after ref alignment, report the share of cases with a partial receipt.

**Expected Counterexamples**:
- Hold Line and scope pounds short by exactly the unmatched shipment (60 lb); cause: per-(location, TLC) choice in `holds.ts:60–63` and `scope.ts:63`.
- Column 11 without the GLN; cause: `location.name` / `source.name` stored as `tlc_source`.
- Template date cell blank; cause: `??` in `dated`.
If a case fails for another reason, the root cause is re-examined before fixing.

### Fix Checking

**Goal**: For every input where a bug condition holds, F' satisfies the matching 2.x clauses.

**Pseudocode:**
```
FOR ALL (trace, ds) FROM arbHoldDataset, FOR ALL (L, tlc, uom) WHERE isBugCondition_R1 DO
  line := holdLists'(trace, ds)[L].lines[tlc, uom]
  ASSERT line.quantity = SUM qty(receiveLines(L, tlc, uom)) + SUM qty(refUnmatchedShips(L, tlc, uom))
  ASSERT line.via = 'receive_and_ship' WHEN both kinds are counted in uom
END FOR
FOR ALL card WHERE isBugCondition_R2 DO
  ASSERT event.kdes.tlc_source = (src.gln OR src.id) AND lookup.source(it) = src
END FOR
FOR ALL e WHERE isBugCondition_R3 DO
  ASSERT templateDate'(e) = toFdaDate(eventDay(e.eventTime))
END FOR
```

### Preservation Checking

**Goal**: For every input where no bug condition holds, F'(X) = F(X).

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition_R1..R3(input) DO
  ASSERT holdLists(input) = holdLists'(input) AND scopeShrink(input) = scopeShrink'(input)
  ASSERT buildRows(input) = buildRows'(input) AND buildTemplateSheets(input) = buildTemplateSheets'(input)
  ASSERT confirm(input) = confirm'(input) except kdes.tlc_source
END FOR
```

**Testing Approach**: Property-based testing suits preservation because the conditions are structural (a partial receipt, a name-valued source, a blank KDE) and the generators produce many cases on both sides. F is not kept after the fix, so preservation is checked against the independent reference model and against values pinned from F before the change.

**Test Plan**: Before changing code, capture F's output on seed 412 (27 Hold Lists, CSV and HTML, `scopeShrink` for TLC-ROM-0412) as inline expectations or reuse the existing seed tests; then confirm they still pass on F'.

**Test Cases**:
1. **Seed Hold Lists and scope**: the existing `holdLists on seed 412` suite (27 lists, ordering, FX-R6 equality with `scopeShrink`) and `scope.test.ts` seed values pass unchanged; golden tests pass with `fixtures/golden/` untouched.
2. **¬C equivalence property** (`holds.pbt.test.ts`, new): on generated cases where no (L, tlc) has a partial receipt, `holdLists` equals the pre-fix reference rule (per-(location, TLC) receives-else-ships, kept in `holds.testing.ts` as `refHoldsLegacy` for this comparison only) with `via` mapped one-to-one.
3. **Chat and fax confirmation**: existing `confirm.test.ts`, `confirm.pbt.test.ts` and `fax.test.ts` pass with only the `tlc_source` assertions changed (3.12); an added assertion compares every other field of the event to F's pinned value and checks that confirming twice gives one id.
4. **Template dates**: existing `template.test.ts` and `template.pbt.test.ts` pass; a property generates non-blank and absent date KDEs and asserts the cell equals `toFdaDate(kde ?? eventDay)` (F's rule on ¬C).

### Unit Tests

- `packages/export/src/receipts.test.ts` (new; every public function has a unit test): empty input; one ship + one receive on the same key → the receive only; two ships, one receive, different refs → receive + the unreceived ship; two ships, one receive, same ref → receive + the later ship; receive in CA matching ship in LB → receive only; receive before ship in time still matches; ship with no `toLocationId` ignored; non-target and non-listed lots ignored; `ref_doc_number` `' ASN-1 '` matches `'ASN-1'`; missing ref matches missing ref; ship-from from `locationId` when `fromLocationId` is absent; deterministic order on shuffled input.
- `holds.test.ts`: the partial-receipt counterexample (2.8); a mixed-unit partial receipt giving two Hold Lines with their own `via`; unknown pounds on an unmatched ship → `lb: null` (2.3); existing tests unchanged.
- `scope.test.ts`: the counterexample (2.8); existing tests unchanged.
- `template.test.ts`: blank date KDEs for each of the three CTEs (2.14); a non-blank `' 2026-11-01'` kept as recorded (3.8).
- `confirm.test.ts:42`, `confirm.pbt.test.ts:43`, `fax.test.ts:84`: assertion changed to the GLN (or id) (3.12); a new case for a location without a GLN expects its id.
- `packages/core` schema test: `HoldLine` accepts `receive_and_ship` and still rejects other values.

### Property-Based Tests

- **Generator** (`packages/export/src/holds.testing.ts`, `arbHoldDataset`): keep the four existing mutations; add (a) ref alignment: each `receive` produced by `move` takes the `ref_doc_number` of the `ship` immediately before it with the same TLC, from and to, so ship + receive pairs match as in the seed; (b) a `dup: fc.nat(255)` mask: selected ship events are copied with id `${id}-dup`, `ref_doc_number` `${ref}-B`, and event time one minute later, with no copied receive, producing partial receipts when the original receive survives (2.7).
- **Reference model** (`refHolds`): rewritten with plain loops and its own pairing (nested loops over ships and receives of a key, in time-then-id order), independent of `receipts.ts` and `holds.ts`; `via` per Hold Line as in D4 (2.7, 3.12).
- **Conservation property** (`holds.pbt.test.ts`, new, 2.2): for every Hold Location, listable lot and unit, Hold Line quantity = summed receive-line quantity + summed unmatched ship-line quantity from the reference pairing; in LB-only cases, also `sum receives ≤ quantity ≤ sum receives + sum ships`. Positive control: a counter of cases with a partial receipt must be > 0 after the run.
- **Existing properties** (RA-R1.3/R1.4, RA-R1.5/R1.6/R2.3, RA-R2.1/R2.2/R2.4, RA-R1.7/R2.7, RA-R2.6) and their positive controls stay as they are; they now run against the updated model and generator (3.12). `scope.pbt.test.ts` (FX-R6.2, PBT 8) stays unchanged and must pass.
- **¬C equivalence** (Preservation Test 2) and **template date** properties as above.
- **Intake** (`confirm.pbt.test.ts`): for generated valid cards, `tlc_source` equals the location's `gln || id` and resolves through `lookup().source`.

### Integration Tests

- **`POST /api/ingest/chat/demo`** (`apps/web/app/api/ingest/chat/demo/route.test.ts`, 2.15): the sample card responds 200 with a pending extraction; assert the body has no `events`, `lots` or `locations` key and `listInbox` is unchanged. Extends the existing CHAT-R8.1 test.
- **`POST /api/ingest/confirm`** (`apps/web/app/api/ingest/confirm/route.test.ts`, 2.16): the same extraction sent with `kind: 'chat'`, `cteChoice: 'transform'` and explicit fields and lots returns one Transformation event and its new lots, with `tlc_source` equal to the plant's GLN.
- **Telegram, WhatsApp, inbox** (their `route.test.ts`, 2.17): a verified delivery responds only `{ accepted }`; the inbox responds only `{ entries }`; neither body has an event or lot.
- **Chat to export** (`apps/web/lib/server/chat-export.test.ts`, 2.11): the full path `batchCardToEvents` → `mergeDataset` → `trace` → `buildRows` and `buildTemplateSheets`, asserting column 11 and the Transformation TLC Source cells.
- **Playwright** (`apps/web/e2e/chat-intake.spec.ts`, 2.18): send the sample card, wait for the review form, read the session tenant from `localStorage` (`apps/web/lib/ui/session.ts`) and assert it has no event with the card's output TLCs; click Confirm, wait for the confirm response, and assert the session now holds exactly that Transformation. The existing CHAT-R10 tests stay.
- **Full suites**: `pnpm test`, `pnpm test:pbt`, the SQL parity tests (TE-R7) and `pnpm test:e2e` pass; `golden.test.ts` passes with `fixtures/golden/` unchanged (3.11, 3.14).
