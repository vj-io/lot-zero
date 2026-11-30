# Core Audit 2026-11-30 Bugfix Design

## Overview

This design fixes the twelve in-scope findings of the fda-auditor core audit (`docs/kiro-evidence/15-fda-auditor-core-findings.md`), as specified in `requirements.md` (BFC-R1 to BFC-R13) under decisions D1 to D9. Every change sits in `packages/x12`, `packages/ingest`, `packages/trace`, `packages/core`, `packages/mcp-server/src` or `apps/web/app/api`. No dependency is added, no `fixtures/golden` file changes, and no file outside the allowed paths is needed for any in-scope fix. The one place where a fix is weaker than the requirement wording asks for is recorded under "Known limitations".

| BFC ID | Defect | Fix in one line |
|--------|--------|-----------------|
| BFC-R1 | X12 `tlc_source` is always the ship-from GLN (`canonical.ts:87`) | `AsnContext` gets an optional `lots`; a known lot's TLC Source is its source location's `gln \|\| id`, else the ship-from value as today |
| BFC-R2 | X12 and fax event ids collide (`canonical.ts:89`, `fax.ts:250`) | X12 id adds ISA06, ST02 and URI-encodes each part; fax ship id adds `toLocationId` and the reference document number |
| BFC-R3 | Lot on a pack loop lost; extra lots only a generic warning (`asn856.ts:140`, `:167`) | An item with no own `REF*LT` inherits the nearest ancestor's; a second `REF*LT` gets `EXTRA_LOT_NOT_MAPPED` naming the lot |
| BFC-R4 | N104 read as a GLN whatever N103 says (`canonical.ts:39`) | `glnOf` accepts N104 only when N103 is absent or `UL`; `NO_GLN` makes the draft 997 `R` |
| BFC-R5 | CSV events never set `tlc_source` (`csv.ts:136`) | Same known-lot rule as BFC-R1, built once per `applyMapping` call |
| BFC-R6 | Fax cooling record has no `harvest_location` (`fax.ts:275`) | Cool event gets `harvest_location` = field name, else source location name |
| BFC-R7 | Unknown partner id gives `count: 0` (`gaps.ts:154`) | `dataGaps(ds, partnerId)` returns `Result` with `NOT_FOUND`; MCP tool and `/api/gaps` answer with the error |
| BFC-R8 | `locationsFor` takes the maximum of one event per lot (`index.ts:194`) | Sum within a CTE type, then the maximum across CTE types |
| BFC-R9 | `SN1*…*0` makes a ship event (`canonical.ts` item loop) | New warning `ZERO_QUANTITY`, no event |
| BFC-R10 | Unreadable CSV time becomes 00:00 (`common.ts:72`) | New `parseClock`; `toIso` and `applyMapping` return an error for a non-empty time that is not `H:mm`, `HH:mm` or `h:mm AM/PM` |
| BFC-R11 | CSV mapping ignores the CTE; duplicate headers collapse (`csv.ts:41`, `:51`, `:68`) | `proposeMapping` takes the CTE and the duplicate list; `parseCsv` gives later duplicates a unique key and reports them |
| BFC-R12 | Transform with no inputs reported as a mass gain (`index.ts:244`) | `massBalanceRow` returns `status: 'unknown'` with a reason; the data gap says so |

Verified before design (scratch tests on seed 412, deleted afterwards):

- BFC-R8: for all 2,768 (lot, location) pairs of the seed, the old formula and the new one give the same pounds. 265 (location, lot, CTE type) groups hold several events, so the check was needed. The scenario trace, `scopeShrink` and the Hold Lists are therefore unchanged (3.7).
- BFC-R12: the seed has no transform event without an input line (3.8).
- `fixtures/golden` holds only `scenario-0412.csv` and `scenario-0412.json`. No fix changes seed output, so no golden diff is needed and `docs/kiro-evidence/16-golden-patch.diff` is not written.

## Glossary

- **Bug_Condition (C)**: `isBugCondition_R1` to `isBugCondition_R12` in `requirements.md`. The formal summary is under "Bug Details".
- **Property (P)**: the Expected Behavior clauses 2.1 to 2.21 for inputs where C holds.
- **Preservation**: the Unchanged Behavior clauses 3.1 to 3.13; for inputs where no C holds, F'(X) = F(X).
- **F / F'**: the code before and after the fix.
- **Known lot (D1)**: a lot in the dataset passed to the mapper whose `sourceLocationId` resolves to a location.
- **TLC Source value**: `location.gln || location.id`. `fax.ts:240` and the seed already store this.
- **`asnToEvents`**: `packages/x12/src/canonical.ts`. **`parse856`**: `packages/x12/src/asn856.ts`.
- **`applyMapping`, `proposeMapping`, `parseCsv`**: `packages/ingest/src/csv.ts`. **`toIso`**: `packages/ingest/src/common.ts`. **`extractionToEvents`**: `packages/ingest/src/fax.ts`.
- **`locationsFor`, `massBalanceRow`**: `packages/trace/src/index.ts`. **`dataGaps`**: `packages/trace/src/gaps.ts`.
- **Own lot / inherited lot**: the `REF*LT` in an item loop, or the `REF*LT` of the nearest enclosing `P`, `O` or `S` loop (D4).

## Bug Details

### Bug Condition

Each defect has its own condition; they are independent. The full list is in `requirements.md` ("Bug conditions"). This design uses them unchanged, plus one precise form for the three conditions whose code location decides the fix.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type { asn?, csvRow?, faxPage?, dataset, partnerId?, trace?, transformEvent? }
  OUTPUT: boolean

  RETURN isBugCondition_R1(input.asn, input.dataset)         // known lot named, source != ship-from
      OR isBugCondition_R2(input.a, input.b)                 // two real events, one id
      OR isBugCondition_R3(input.asn.item)                   // inherited or extra lot
      OR isBugCondition_R4(input.asn.party)                  // N103 present and not UL, N104 13 digits
      OR isBugCondition_R5(input.csvRow, input.dataset)      // known lot on a CSV receive or ship row
      OR isBugCondition_R6(input.faxPage, input.dataset)     // confirmed cooling record
      OR isBugCondition_R7(input.partnerId, input.dataset)   // partner id not in dataset
      OR isBugCondition_R8(input.trace, L, tlc)              // two events, same CTE type, same location, same lot
      OR isBugCondition_R9(input.asn.item)                   // SN1 quantity 0
      OR isBugCondition_R10(input.csvRow)                    // non-empty unreadable time
      OR isBugCondition_R11(input.csvFile, input.cte)        // CTE header not first, or duplicate header names
      OR isBugCondition_R12(input.transformEvent)            // no input line
END FUNCTION

FUNCTION expectedBehavior(result, input)
  RETURN tlcSource(result) = sourceOfKnownLot(input)                       // R1, R5
     AND ids(result) distinct across distinct real events, equal on re-map // R2
     AND lotOf(item) = nearestAncestorLot(item) AND extraLots warned       // R3
     AND (party has no GLN IMPLIES no loc-gln created AND ack status R)    // R4
     AND hasKde(coolEvent, 'harvest_location')                             // R6
     AND (partnerId unknown IMPLIES result = err NOT_FOUND)                // R7
     AND locationLb(L, tlc) = max over CTE types of sum over events        // R8
     AND (qty = 0 IMPLIES no event AND ZERO_QUANTITY warning)              // R9
     AND (unreadable time IMPLIES row error, never 00:00)                  // R10
     AND eventDateHeader = CTE-matching header AND no column collapsed     // R11
     AND (no input line IMPLIES status = 'unknown' AND flagged = false)    // R12
END FUNCTION
```

### Examples

- R1: base ASN with ship-from DC GLN 0999900000031 and lot `TLC-CSK-0931` (source `loc-hollow-creek-plant-1`, GLN 0999900000017). Before: `tlc_source = "0999900000031"`. After: `"0999900000017"`. With a dataset that does not know the lot: `"0999900000031"` as before.
- R2: sender `ZZ*OTHERSUPPLIER`, ISA13 `000000412`, BSN02 `ASN-HC-20261126-07`. Before: `x12:000000412:ASN-HC-20261126-07:3` for both senders. After: `x12:OTHERSUPPLIER:000000412:0001:ASN-HC-20261126-07:3` for the second sender and `x12:HOLLOWCREEK:000000412:0001:ASN-HC-20261126-07:3` for the sample's sender, so they differ.
- R3: `HL*3*2*P` with `REF*LT*TLC-CSK-0931`, item `HL*4*3*I` with no lot. Before: `events: []`, `MISSING_LOT`. After: one ship event for `TLC-CSK-0931` with the item's SN1 quantity. An item with two `REF*LT` gives one event and `EXTRA_LOT_NOT_MAPPED` naming `TLC-CSK-0932`.
- R4: `N1*ST*NORTHGATE DC*1*123456789` (DUNS). Before: 997 status E. After: `NO_GLN`, no event, status R. `N1*ST*SOME PLANT*9*1234567890123` creates no `loc-gln-` location.
- R7: `list_data_gaps {"partnerId":"tp-does-not-exist"}`. Before: `{"count":0,"gaps":[]}`. After: tool error with `_meta.code = "NOT_FOUND"`. `GET /api/gaps?partnerId=tp-nobody`: 404.
- R8: a 54 lb receipt of `TLC-CSK-4390` recorded in two events at one store. Before 54 lb. After 108 lb. One receive plus one ship of 54 lb at one location stays 54 lb (different CTE types).
- R10: CSV time `07:15 PM` is `T19:15:00-08:00`. `7:15 pm` likewise. `quarter past seven` is a row error `Row 3: time "quarter past seven" is not a time I can read (use H:mm, HH:mm or h:mm AM/PM)`, field `eventTime`.
- R12: a fax batch card chosen as `transform` with no input lot. Before: `{inputLb: 0, outputLb: 500, flagged: true}`. After: `{inputLb: 0, outputLb: 500, flagged: false, status: 'unknown', unknownLbTlcs: [], unknownReason: 'no input lots recorded'}`.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- `samples/asn_856_synthetic.edi` still maps to three ship events with the same lots, quantities, pounds, GLNs, reference document, time, `rawRef` and 997 status A. Only `id` changes (3.1), because the sample's `tlc_source` already equals the plant GLN.
- Items with their own `REF*LT`, wrong SE or CTT counts, unknown segments, missing HL parents and repeated lots keep today's events, warnings and errors (3.2).
- `UL`-qualified and unqualified 13-digit N104 stay GLNs; an unknown GLN still creates `loc-gln-<gln>` (3.3). An 850 is parsed as before (3.4).
- CSV rows and fax pages with no bug condition give the same events, KDEs, lots, pounds and warnings. CSV ids and fax cool, pack and transform ids do not change; fax ship ids do (see Fix Implementation) (3.5).
- `dataGaps(ds)` and an existing partner id give today's gaps; a clean partner still returns `count: 0`; `trace_lot` and `scope_shrink` still return `NOT_FOUND` for an unknown TLC (3.6).
- The seed trace, location pounds, `scopeShrink` (2,544 lb at 25 stores for TLC-ROM-0412, 810 lb at 7 stores for TLC-GDK-3089), Hold Lists, mass-balance rows (ev-04266 flagged at 1,640 in and 1,734 out) and data gaps are identical (3.7, 3.8).
- `fixtures/golden` is not touched (3.9). All other tests keep passing; the changed assertions are the ones in "Changed Existing Assertions" below (3.10).

**Scope:**
All inputs where none of `isBugCondition_R1` to `isBugCondition_R12` holds are unaffected. That covers every input of the seed generator, the three sample files, and every export.

## Hypothesized Root Cause

Confirmed by reading the code at the lines cited in `requirements.md`:

1. **R1, R5, R6: a value is taken from the nearest convenient object, not from the lot.** `canonical.ts:87` uses `from.gln ?? from.id` because the mapper has no lot data. `csv.ts` builds `kdes` from the reference document only. `fax.ts:275` builds the cool event's KDEs from `kdes` plus `cooling_date` and never adds `harvest_location` although `REQUIRED_KDES.cool` needs it.
2. **R2: the id omits the discriminating input.** X12 ids use only ISA13, BSN02 and HL id, all of which restart per partner. The fax hash covers `tlc|cteType|eventTime|locationId|suffix` and not the destination or reference document.
3. **R3, R9: the parser and mapper assume the lot and quantity are always valid at item level.** `readItem` reads `REF*LT` only from the item's own segments; pack, order and shipment loops send theirs to `skip`. A second `REF*LT` falls through to the same generic `skip`. `asnToEvents` checks `item.lot` but not `item.quantity`.
4. **R4: `glnOf` looks only at the shape of N104.** The qualifier N103 is stored in `Party.qualifier` and never read. `build997` marks any warning as `E`, and `NO_GLN` is only a warning there.
5. **R7: the partner filter returns `[]` for the not-found case.** `gaps.ts:154` is `if (!partner) return []`, indistinguishable from a clean partner.
6. **R8: `locationsFor` uses `Math.max` across all events of a lot at a location.** That was right for one event per CTE (harvest 4,200 and ship 4,200) and wrong for repeated events of the same CTE.
7. **R10: `toIso` falls back silently.** `tm = regex(timeText) ?? (parts.h ? ... : regex(defaultTime))`: an unmatched non-empty time takes the default.
8. **R11: header handling is first-wins and key-collapsing.** `proposeMapping` has no CTE input, and `parseCsv` builds row objects with `Object.fromEntries(headers.map(...))`, so duplicate header names collapse to the last column while `headers` keeps both.
9. **R12: `massBalanceRow` sums zero input lines and compares.** `outputLb > 0 * 1.02` is true for any output.

## Correctness Properties

Property 1: Bug Condition - TLC Source of a known lot

_For any_ X12 856 item or CSV receive or ship row that names a known lot (D1), whatever the ship-from, ship-to or CSV location columns are, the fixed `asnToEvents` and `applyMapping` SHALL set `kdes.tlc_source` to the lot's source location's `gln || id`, and for an 856 item whose lot the dataset does not know SHALL set it to the ship-from `gln ?? id` as before, and for an unknown CSV lot SHALL leave it unset.

**Validates: Requirements 2.1, 2.2, 2.11**

Property 2: Bug Condition - Event ids identify the real event

_For any_ two distinct ASN shipments that differ in sender (ISA06), ISA13, ST02, BSN02 or HL id, and _for any_ two fax ship records of one lot, time and origin that differ in destination or reference document, the fixed mappers SHALL produce different event ids, and _for any_ input mapped twice SHALL produce the same ids both times.

**Validates: Requirements 2.3, 2.4, 2.5**

Property 3: Bug Condition - Lot inheritance and extra lots

_For any_ 856 whose item has no own `REF*LT` and whose nearest ancestor loop has one, the fixed `parse856` and `asnToEvents` SHALL emit that item's event with the ancestor's lot and the item's own SN1 quantity; _for any_ item with several `REF*LT` SHALL map the first and report each other with `EXTRA_LOT_NOT_MAPPED` naming its lot code; _for any_ item with no lot anywhere up the tree SHALL still report `MISSING_LOT` and emit nothing.

**Validates: Requirements 2.6, 2.7, 2.8**

Property 4: Bug Condition - A party without a GLN

_For any_ `N1` party whose N103 is present and is not `UL`, the fixed `asnToEvents` SHALL NOT read N104 as a GLN and SHALL NOT create a `loc-gln-` location from it, and the draft 997 of an ASN with such a party and no mapped event SHALL have status `R`.

**Validates: Requirements 2.9, 2.10**

Property 5: Bug Condition - Harvest location on a cooling record

_For any_ confirmed `cooling_record` page, the fixed `extractionToEvents` SHALL set `kdes.harvest_location` on the cool event to the page's field name when present, else to the source location's name when the lot has one, and SHALL leave it unset when neither exists; and `dataGaps` on a dataset holding the sample's cool event SHALL not report `harvest_location` as missing.

**Validates: Requirements 2.12**

Property 6: Bug Condition - Unknown partner is an error

_For any_ partner id not in `ds.partners`, the fixed `dataGaps(ds, partnerId)` SHALL return `err({ code: 'NOT_FOUND' })`, the MCP tool `list_data_gaps` SHALL return an error result with `_meta.code = 'NOT_FOUND'`, and `GET` and `POST /api/gaps` SHALL answer 404 `NOT_FOUND`; _for any_ partner id in `ds.partners` the result SHALL be the gaps list as before.

**Validates: Requirements 2.13, 2.14**

Property 7: Bug Condition - Location pounds sum repeated events

_For any_ trace, location and lot, the fixed `locationsFor` SHALL count the lot at the location as the maximum over CTE types of the sum of the lot's pounds in that CTE type's events whose `locationId` is the location, so a second event of the same CTE type adds its pounds.

**Validates: Requirements 2.15**

Property 8: Bug Condition - Zero quantity makes no event

_For any_ 856 with an item whose SN1 quantity is 0, the fixed `asnToEvents` SHALL emit no event for that item, SHALL report `ZERO_QUANTITY` naming its lot, and SHALL map every other item exactly as if the zero item were absent.

**Validates: Requirements 2.16**

Property 9: Bug Condition - Unreadable CSV time is an error

_For any_ non-empty CSV time, `applyMapping` SHALL read `H:mm`, `HH:mm` and `h:mm AM/PM` (12 AM is 00, 12 PM is 12), and SHALL return a `BAD_VALUE` row error with the row number and the text for any other time, and SHALL NOT store `T00:00:00` for an unreadable time; an empty time SHALL keep today's `00:00`.

**Validates: Requirements 2.17**

Property 10: Bug Condition - CSV mapping follows the CTE and keeps every column

_For any_ header list and CTE, `proposeMapping` SHALL map the event date to the header that names that CTE's date whatever its position, and keep today's first-header choice when no header names the CTE; _for any_ file with duplicate header names `parseCsv` SHALL keep every column under a unique key, `proposeMapping` SHALL list the duplicates in `ambiguous`, and the row value read through the mapping SHALL be the value of the mapped column.

**Validates: Requirements 2.18, 2.19**

Property 11: Bug Condition - Transform without inputs is unknown, not a gain

_For any_ transformation event with no input line, the fixed `massBalanceRow` SHALL return `status: 'unknown'`, `flagged: false` and `unknownReason: 'no input lots recorded'`, and `dataGaps` SHALL list it as `mass_balance_unknown`; _for any_ transformation with at least one input line and pounds on every line SHALL flag exactly when output pounds exceed input pounds by more than the tolerance.

**Validates: Requirements 2.20, 2.21**

Property 12: Preservation - Everything outside the bug conditions

_For any_ input where none of `isBugCondition_R1` to `isBugCondition_R12` holds, the fixed code SHALL produce the same result as the original code, preserving the sample ASN output, the seed trace, location pounds, mass-balance rows, data gaps, `scopeShrink`, Hold Lists, exports and `fixtures/golden`, with the single exceptions that `id` of X12 events and fax ship events follows Property 2 and a known-lot CSV or X12 `tlc_source` follows Property 1.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13**

## Fix Implementation

### Changes Required

All paths are relative to the workspace root and all lie inside the allowed paths. Every fix is pure (no I/O), returns `Result` where it can fail, and uses no `any` or non-null assertion (3.11).

**File**: `packages/x12/src/types.ts`

1. Add `'EXTRA_LOT_NOT_MAPPED'` and `'ZERO_QUANTITY'` to `X12WarningCode`. The MCP output schema types `code` as `z.string()` and no switch over the union exists in the allowed paths (checked by grep), so nothing else needs the new members.
2. Add `stControlNumber?: string` to `Asn856`, documented as provenance (ST02). `testing/arbAsn856.ts` `stripProvenance` removes it so the round trip test (PBT 1) still compares equal.

**File**: `packages/x12/src/asn856.ts` (BFC-R3)

1. Set `asn.stControlNumber = tx.st.el[1]` when building the result (`opt` applied).
2. Add a pre-pass after the "more than one shipment" warning and before the shipment loop:
   ```
   isLot(s) = s.id = 'REF' AND s.el[0] = 'LT' AND opt(s.el[1]) defined
   inherited = Map<HlNode, Segment>; used = Set<segment index>
   FOR n IN order WHERE NOT n.ignored AND n.level = 'I':
     IF NOT n.segs.some(isLot):
       FOR a = n.up; a; a = a.up:            // nearest P, then O, then S
         s = a.segs.find(isLot)
         IF s: inherited.set(n, s); used.add(s.index); BREAK
   ```
3. The three `skip(s)` sites that handle ancestor segments (shipment loop `else` branch, order loop `else`, and the `P` and other level loop) skip a segment only when `!used.has(s.index)`. A used ancestor `REF*LT` is mapped, so it produces no `UNKNOWN_SEGMENT`; an unused one keeps today's warning (3.2).
4. `readItem` gets the inherited segment as a parameter. `lot = opt(own?.el[1]) ?? opt(inherited?.el[1])`. `srcIndex` stays `(own ?? n.seg).index`, so an inherited lot points at the item loop, which is the loop the event comes from.
5. `readItem`'s generic `skip` becomes two branches. A `REF*LT` with a value after the first goes to `skip(s, { code: 'EXTRA_LOT_NOT_MAPPED', message })` where the message reads `Item HL <id> has more than one REF*LT; lot <code> is not mapped because the segment carries no per-lot quantity (first lot <first> was mapped)`. The `skip` helper takes an optional warning override; it still records the raw segment in `unknownSegments`, so nothing is dropped silently.

**File**: `packages/x12/src/canonical.ts` (BFC-R1, R2, R4, R9)

1. `AsnContext` gets `lots?: Lot[]` (optional, so existing callers and the PBT that passes `locations: [], products: []` compile). Before the item loop build once:
   ```
   locById = Map(ctx.locations by id); sourceOf = Map<tlc, string>
   FOR lot IN ctx.lots ?? []: IF NOT sourceOf.has(lot.tlc) AND lot.sourceLocationId AND locById.has(it):
     src = locById.get(lot.sourceLocationId); sourceOf.set(lot.tlc, src.gln || src.id)
   ```
   The event sets `kdes.tlc_source = sourceOf.get(item.lot) ?? (from.gln ?? from.id)` (D1, 2.1, 2.2).
2. `glnOf(p)`: `p.qualifier !== undefined && p.qualifier !== 'UL'` returns `undefined`; otherwise today's 13-digit test. The `NO_GLN` message names the qualifier when it is the reason: `… has no GLN: N103 is "1", not UL`.
3. After the `MISSING_LOT` check add: `if (item.quantity === 0) { warnings.push({ code: 'ZERO_QUANTITY', ...at(item.srcIndex), message: `${item.lot}: SN102 quantity is 0; no event produced` }); continue; }`.
4. Event id: `x12:` + `[ic.senderId, ic.controlNumber, asn.stControlNumber ?? '', asn.shipmentNumber, item.hlId].map(encodeURIComponent).join(':')`. `encodeURIComponent` escapes `:`, so two different tuples cannot join to the same string. All parts come from the input (D2). The id schema allows 200 characters; a longer id fails `CanonicalEvent.safeParse` and takes the existing `INVALID_EVENT` warning path, which is the same behaviour as for any over-long id today.
5. Update the doc comment above `asnToEvents`.

**File**: `packages/x12/src/ack997.ts` (BFC-R4)

1. In `build997`, the set status line `failure || mine.some(w => w.code === 'EXTRA_TRANSACTION_SET') ? 'R' : …` also yields `R` for `mine.some(w => w.code === 'NO_GLN')`. `asnToEvents` emits `NO_GLN` only on its early return, which emits no event, so `R` is exactly "no usable GLN and no event" (2.10). The group status follows from the existing `accepted === 0 ? 'R'` rule, and `ack997Status` gives `R`.

**File**: `packages/mcp-server/src/index.ts` and `apps/web/app/api/ingest/x12/route.ts` (BFC-R1)

1. Both calls to `asnToEvents` pass `lots: ds.lots` next to `locations` and `products`. The mapper stays pure; the dataset already holds what it needs (2.2).

**File**: `packages/ingest/src/common.ts` (BFC-R10)

1. Add `parseClock(text: string): Result<{ h: number; m: number }, string>`:
   - `^(\d{1,2}):(\d{2})$` with h 0 to 23 and m 0 to 59;
   - `^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$` with h 1 to 12 and m 0 to 59; `12 AM` is 0, `12 PM` is 12, other PM hours add 12;
   - anything else is `err('time "<text>" is not a time I can read (use H:mm, HH:mm or h:mm AM/PM)')`.
2. `toIso`: when `timeText` is non-empty (after trim) it must pass `parseClock`, else `err(...)`; an empty or missing `timeText` keeps today's fallback to the time inside the date text, then `defaultTime`. The rest of `toIso` (date forms, calendar check, ISO input) is unchanged, so `fax.ts`, which never passes `timeText`, behaves as before.

**File**: `packages/ingest/src/csv.ts` (BFC-R5, R10, R11)

1. `ParsedCsv` gets `duplicates: { header: string; key: string }[]` (additive). `parseCsv` keeps the first column under its trimmed name; the n-th later column of the same name gets the key `<name> #<n>`, extended with another ` #` suffix until unused, and a blank repeated header gets `Column <i+1>`. `headers` lists the unique keys and `rows` are built from those keys, so no column collapses (2.19). Files with no duplicate header give today's `headers` and `rows` exactly (3.5).
2. `proposeMapping(headers, opts?: { cte?: CsvCte; duplicates?: ParsedCsv['duplicates'] })` returns `{ mapping, unmapped, ambiguous: string[] }`. With `opts.cte` set, the squashed names `daterecvd`, `datereceived`, `receiveddate`, `recvddate` are the receive date headers and `shipdate`, `dateshipped` the ship date headers. A CTE header replaces an already mapped non-CTE `eventDate` header, which moves to `unmapped`; without `cte`, or with no CTE header, the first-wins rule is as today (2.18). `ambiguous` is the list of original duplicate header names; the later columns carry unique keys that match no synonym, so they are unmapped (2.19).
3. `applyMapping`:
   - build once per call `sourceOfLot: Map<tlc, string>` from `ds.lots` and `ds.locations` as in `canonical.ts`; when the row's `tlc` is in it, `kdes.tlc_source` is set, merged with the reference document KDEs (2.11). Unknown lots (including orphan lots created earlier in the same call) get no key;
   - read the time first: `const clock = get('eventTime') ? parseClock(get('eventTime')) : undefined`; a failure returns `bad('BAD_VALUE', 'Row <n>: <message>', 'eventTime')` before `toIso` (2.17).
4. The event id stays `evt-csv-<sha256(fileName|row|tlc)>`: it contains the row number, so it is already unique per row (D3).

**File**: `apps/web/app/api/ingest/csv/route.ts` (BFC-R11)

1. Call `proposeMapping(headers, { cte, duplicates: parsed.value.duplicates })` and return `ambiguous` in the preview JSON next to `unmapped`. The field is additive; the preview UI under `apps/web/components` ignores it (Known limitations).

**File**: `packages/ingest/src/fax.ts` (BFC-R2, R6)

1. Cool event KDEs: `{ ...kdes, cooling_date?, harvest_location? }` with `harvest_location = val('fieldName') || source?.name`, omitted when both are empty (2.12). It is not added to the ship event that the same page may create.
2. `build(...)` hashes `${tlc}|${cteType}|${eventTime}|${locationId}|${suffix}` and, only when `extra.toLocationId` or a reference document number is present, appends `|${toLocationId ?? ''}|${refNumber}`. Cool, initial_pack and transform ids are therefore unchanged; every ship id changes once (D3). The chat intake builds transformations only (`evt-chat-…` hashes the card content), so it has no ship id to change.

**File**: `packages/trace/src/index.ts` (BFC-R8, R12)

1. `locationsFor`: replace `lbByLot: Map<tlc, number>` by `Map<tlc, Map<CteType, number>>`; the line `a.lbByLot.set(t, Math.max(...))` becomes a per-CTE add of `lbOf(e, t)`; the final pounds of a lot are `max(per-CTE sums)`. Update the doc comment: "quantityLb counts each lot once per location: the largest, over CTE types, of the sum of its pounds in that CTE type's events at the location (harvest 4,200 + ship 4,200 at a farm is 4,200; two receipts of 54 lb at a store are 108)".
2. `massBalanceRow`: when `!e.lots.some(l => l.role === 'input')` return `{ ...row, flagged: false, status: 'unknown', unknownLbTlcs: [...unknown], unknownReason: 'no input lots recorded' }`. This check comes before the pounds check, so the reason is the same whether or not output pounds are known (D8). Rows of transforms with inputs keep today's exact keys (3.8).

**File**: `packages/core/src/api.ts` (BFC-R12)

1. `MassBalanceRow` gets `unknownReason: z.string().optional()`, documented as "present only with `status: 'unknown'` when the cause is not a missing line". The existing `api.test.ts` cases still parse.

**File**: `packages/trace/src/gaps.ts` (BFC-R7, R12)

1. Overloads: `dataGaps(ds: Dataset): DataGap[]` and `dataGaps(ds: Dataset, partnerId: string): Result<DataGap[], TraceError>`. The body computes the full list once; with a partner id, `!partner` returns `err({ code: 'NOT_FOUND', message: 'No trading partner <id>' })`, otherwise `ok(filtered)`. A caller that holds an optional id must branch, which TypeScript enforces.
2. The `mass_balance_unknown` message uses `row.unknownReason` when present: `Mass balance of transformation <id> at <where> could not be checked: no input lots recorded`; otherwise today's text (2.20).
3. `index.ts` re-exports nothing new (`dataGaps` is already exported).

**File**: `packages/mcp-server/src/index.ts` (BFC-R7)

1. `list_data_gaps` handler: no `partnerId` calls `dataGaps(ds)`; with one it calls `dataGaps(ds, partnerId)` and returns `fail(r.error.message, { code: r.error.code })` on error, the same shape `trace_lot` uses. The tool description is part of the published contract and is not changed (Known limitations).

**File**: `apps/web/app/api/gaps/route.ts` (BFC-R7)

1. `GET` and `POST` branch on `partnerId === undefined`; an error becomes `jsonError(404, 'NOT_FOUND', r.error.message)`.
2. Callers of `dataGaps` with a partner id: the MCP tool and this route only. `apps/web/lib/crew/run.ts:209` calls `list_data_gaps` with `{}`, and no code under `apps/web/lib/server` or `apps/web/app/api/crew` passes a partner id (grep of `partnerId` and `dataGaps(`), so there is nothing else to handle (2.14).

### Changed Existing Assertions (3.10)

Each change is to the corrected value of a defect named here, the test name or a comment cites the BFC ID, and no assertion is removed.

| File and assertion | Old | New | BFC |
|--------------------|-----|-----|-----|
| `packages/ingest/src/csv.test.ts`, "FAX-R3.4 …" `expect(events[0]?.kdes).toEqual({ ref_doc_type: 'BOL', ref_doc_number: 'BOL-NG-100231' })` | no `tlc_source` | adds `tlc_source: 'loc-hollow-creek-plant-1'` (the test dataset's locations have no GLN, so the id is used) | R5 |
| `packages/x12/src/ack-draft.test.ts`, "extra warnings make it E" passes `NO_GLN` | status `E` | status `R`; the E case is kept with `MISSING_LOT` as the extra warning | R4 |
| `packages/trace/src/trace.test.ts`, "filters to one partner" `dataGaps(gapsDs(), 'tp-root')` / `'tp-f'` | array | `Result`; values unwrapped, same expectations | R7 |
| same test, `expect(dataGaps(gapsDs(), 'tp-unknown')).toEqual([])` | `[]` | `{ ok: false, error: { code: 'NOT_FOUND' } }` | R7 |
| `packages/mcp-server/src/server.test.ts`, "GC-8: list_data_gaps …" `expect(fern.gaps).toEqual(dataGaps(ds, 'tp-fernhollow-root-co'))` | array | unwrap the `Result` | R7 |
| `apps/web/app/api/gaps/route.test.ts`, `GET …?partnerId=tp-nobody` `.gaps` `toEqual([])` | 200, `[]` | 404, `error.code = 'NOT_FOUND'` | R7 |
| same file, "BFA-R4 / GC-8 … confirmed fax cool event": fixture `faxCool.kdes` and the three assertions on `coolKde`, `after.length` and `cooler` | cool event lacks `harvest_location` and is a `missing_kde` gap | fixture gains `harvest_location: 'Marrow Field, Block 7'` (what `extractionToEvents` now emits); `coolKde` is `[]`, `after.length` is `before.length - 2`, `cooler` is `[]` | R6 |
| `packages/trace/src/trace.pbt.test.ts`, "BFA-R5 / TE-R2 … today's formula" oracle `m.set(tlc, Math.max(m.get(tlc) ?? 0, lb))` | max of single events | per-CTE sum, then max across CTE types (the comment above it names BFC-R8) | R8 |

Tests that stay as they are and are named here because they could look affected: `trace.test.ts` "TE-R2.2 … harvest and ship of the same pounds is not doubled" (different CTE types, still 4,200), the `network()` expectations for `P` and `D` (one event per CTE type), `x12.test.ts` "EDI-R5.2" (ids still deterministic and still differ by ISA13), "EDI-R1.1 … no GLN on N1" (no N103, still `NO_GLN`), and `fax.test.ts` (`toMatchObject` on KDEs).

## Testing Strategy

### Validation Approach

Two phases, as in the task order of `requirements.md`: first tests that fail on the unfixed code and record the failures in `exploration-results.md`, then preservation tests that pass on the unfixed code, then the fixes, then everything again with `pnpm typecheck` and `pnpm test`. Tests run with `pnpm vitest run <paths>`; a test file must sit under `packages/*/src/` or `apps/web/{lib,app}/` to be picked up. New test inputs are inline strings or built from `testDataset()`, because `samples/` is not an allowed path. Test names carry the BFC ID and an original ID.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples on the unfixed code and confirm or refute the root causes above.

**Test Plan**: One bug-condition test per defect, using the exact counterexamples of `requirements.md`. All run on the unfixed code and must fail.

**Test Cases**:
1. **BFC-R1 / R5**: `asnToEvents` with a ship-from that is not the lot's source and `lots` passed; `applyMapping` on the sample row 1 expects `tlc_source` (will fail on unfixed code).
2. **BFC-R2**: two ASNs differing only in ISA06; one lot shipped to two destinations through `extractionToEvents` (will fail on unfixed code).
3. **BFC-R3 / R9**: pack-level `REF*LT`; two `REF*LT` in an item; `SN1*1*0*CA` (will fail on unfixed code).
4. **BFC-R4**: `N1*ST*…*1*123456789` and `*9*1234567890123`; `draftAck997` status (will fail on unfixed code).
5. **BFC-R6**: the sample fax cool event followed by `dataGaps` (will fail on unfixed code).
6. **BFC-R7**: `dataGaps(ds, 'tp-nobody')`, the MCP call, `GET /api/gaps?partnerId=tp-nobody` (will fail on unfixed code).
7. **BFC-R8**: two 54 lb receipts at one store (will fail on unfixed code).
8. **BFC-R10 / R11**: `07:15 PM`, `quarter past seven`; "Date Shipped" before "Date Received" with `cte: 'receive'`; two columns named `Lot` (will fail on unfixed code).
9. **BFC-R12**: a transform with only an `output` line (will fail on unfixed code).
10. **Edge case**: an item whose own `REF*LT` and a pack `REF*LT` both exist keeps its own lot (passes on unfixed code, kept as a preservation check).

**Expected Counterexamples**:
- The values listed under "Examples". If a test passes on the unfixed code, the root cause for that finding is wrong and is re-analysed before fixing.

### Fix Checking

**Goal**: For every input where the bug condition holds, the fixed function gives the expected behavior.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := fixed(input)
  ASSERT expectedBehavior(result, input)
END FOR
```

### Preservation Checking

**Goal**: For every input where no bug condition holds, the fixed function gives the original result.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT original(input) = fixed(input)
END FOR
```

**Testing Approach**: Property-based testing, because the input space (ASN trees, header lists, event multisets) is large and the preserved outputs are structural. Observe the unfixed code first, then write the properties.

**Test Cases**:
1. **Sample ASN**: three ship events, quantities, pounds, GLNs, time, `rawRef`, 997 status A; only `id` compared loosely (3.1).
2. **Seed trace**: `trace`, `locationsFor` pounds, `massBalance` rows, `dataGaps(ds)`, `scopeShrink`, `holdLists` equal a snapshot taken on the unfixed code, plus the existing golden comparison (3.7, 3.8, 3.9).
3. **Sample CSV and sample fax**: events equal except the changes named in "Changed Existing Assertions" (3.5).
4. **Existing PBTs**: `x12.pbt.test.ts` round trip (with the extended `stripProvenance`), parser totality, `trace.pbt.test.ts`, `x12-997.pbt.test.ts`.

### Unit Tests

- `canonical.ts`: known lot and ship-from differ; unknown lot falls back; zero quantity; N103 `UL`, absent, `1`, `9`; ids with different ISA06 and ST02.
- `asn856.ts`: inheritance from `P`, `O` and `S`; own lot wins; extra lot warning text; an unused ancestor `REF*LT` still warns `UNKNOWN_SEGMENT`; items under an ignored shipment loop do not inherit.
- `ack-draft.ts`: `NO_GLN` gives `R` and the 997 text still parses with `parse997`; `MISSING_LOT` gives `E`.
- `common.ts`: `parseClock` table (`0:00`, `23:59`, `24:00` error, `12:00 AM`, `12:30 pm`, `1:05PM`, `13:00 PM` error, `7:5` error); `toIso` with and without `timeText`.
- `csv.ts`: duplicate header keys, `ambiguous`, CTE-aware date header for receive and ship, `tlc_source` known and unknown lot, `eventTime` row error.
- `fax.ts`: cool `harvest_location` from field name, from source location, absent; two destinations give two ids; cool id unchanged from the unfixed value.
- `index.ts` and `gaps.ts`: `locationsFor` repeated events, same-CTE sum versus cross-CTE max; `massBalanceRow` with no input, no input and no pounds; `dataGaps` NOT_FOUND, clean partner `count: 0`, gap message text.
- MCP and route: `list_data_gaps` unknown partner error and `_meta.code`; `/api/gaps` 404 for GET and POST; `ingest_edi` still returns `ack997` and now passes the dataset's lots.

### Property-Based Tests

New files sit beside the code and follow `foo.pbt.test.ts`.

- `packages/x12/src/bfc-core-audit.pbt.test.ts`
  - Property 2: generate ASNs from `arbAsn856`, force parties to `UL` and a 13-digit GLN and every item to have a lot; ids of one mapping are pairwise distinct, equal on a second mapping, and change when ISA06, ISA13, ST02, BSN02 or an HL id changes.
  - Property 3: build a tree with a lot on a random ancestor level and items without own lots; events equal the items with a positive quantity, each with the ancestor's lot and own quantity.
  - Property 4: a party with a random N103 other than `UL` and a 13-digit N104 never creates `loc-gln-` and gives no events.
  - Property 8: inserting items with quantity 0 into a valid ASN leaves the other events equal (after ids, which depend on HL ids, are compared by lot).
  - Property 1 (X12 half): for random lot-to-source assignments `tlc_source` equals the source's `gln || id` for known lots and the ship-from value otherwise.
- `packages/ingest/src/bfc-core-audit.pbt.test.ts`
  - Property 9: generate valid clocks in the three forms and check the ISO result equals the 24-hour form; generate strings that match none and check the row error; an empty time gives `T00:00:00`.
  - Property 10: shuffle a header list that contains both date headers and check the receive mapping is always `Date Received`; generate header lists with repeats and check the value read through the mapping is the first column's.
  - Property 1 (CSV half) and Property 2 (fax half): known and unknown lots; two destinations always give two ids and the same input gives the same id.
  - Property 5: field name, source name or neither.
- `packages/trace/src/bfc-core-audit.pbt.test.ts`
  - Property 7: metamorphic check on `arbSupplyDag`: adding a copy (new id) of a receive event of a traced lot at its location raises that location's pounds by the copy's pounds whenever receives dominate, and never lowers it; the oracle in `trace.pbt.test.ts` covers the general rule.
  - Property 11: removing every input line of a transform gives `unknown` and `flagged: false`; transforms with inputs and pounds keep the existing flag property.
  - Property 6: ids drawn from outside `ds.partners` give `NOT_FOUND`; each seed partner gives `ok`.

### Integration Tests

- `apps/web/app/api/ingest/x12/route.test.ts`: the response for an ASN whose ship-from differs from the lot source carries the lot's `tlc_source`; a pack-level lot yields events and a 997 `A` or `E`; a DUNS ship-to yields no events and a 997 `R`.
- `apps/web/app/api/ingest/csv/route.test.ts`: preview with duplicate headers lists `ambiguous` and gives the CTE date header; `07:15 PM` row event time.
- `apps/web/app/api/gaps/route.test.ts`: as in the changed assertions, plus POST with an unknown partner.
- End to end through the real functions: confirm the sample fax with the seed dataset, merge it into a session, run `dataGaps` and check the cool-event gap is gone.
- Seed regression run: `pnpm test` with the golden comparison, SQL parity (TE-R7), `scopeShrink` figures and Hold Lists; `pnpm typecheck`.

## Known limitations

These are beyond the requirement wording, or outside the allowed paths, or both. No in-scope fix needs a file outside the allowed paths, and none changes `fixtures/golden`.

- **Crew wording (BFC-R12):** `apps/web/lib/crew/agents.ts:130` says a mass balance "could not be checked (missing pounds)". For a transform with no inputs the reason is different, and the file is outside the allowed paths. The data gap message and `unknownReason` carry the right reason; the Tracer briefing sentence stays imprecise.
- **997 `R` without an error code (BFC-R4):** the rejecting set has `AK5*R` and no AK502 code, because none of the 004010 codes describes "no usable GLN" and `5` would need an AK3 segment. `parse997` and the serializer accept it; this is tested.
- **MCP description (BFC-R7):** the `list_data_gaps` description is not edited, because it is part of the published contract (the same reason F18 is deferred). The not-found error is documented by the test.
- **UI (BFC-R11):** the CSV preview under `apps/web/components` does not show `ambiguous` or the `Column <n>` and `<name> #<n>` keys beyond printing them as headers. Components are not an allowed path.
- **Clause 2.13 wording:** the requirement says `dataGaps` returns a `Result`. It does so through the partner-id overload; `dataGaps(ds)` still returns an array, so the many existing callers and tests that pass no partner id are untouched.
- **Fax ship ids:** every fax ship id changes once, not only the colliding ones, because the hash input changed. Ids held in a visitor session are not migrated; sessions expire after 24 hours (D3).
- **Seed 412 only for BFC-R8 and R12 preservation:** the zero-difference check ran on the seed, not on generated datasets or on every possible dataset. The `arbSupplyDag` property oracle is updated to the new rule and may expose generated cases the seed lacks; the exploration run reports them. A dataset that holds repeated same-CTE events at a location now shows larger pounds by design.
- **`docs/PBT_PLAN.md`:** not an allowed path, so the new properties are not listed there.
- **`HH:mm:ss` and other time forms:** a CSV time with seconds is now a row error (D6 lists three forms). It was silently midnight before.
- **Findings F2, F4, F5, F7, F14 (X12 part), F16, F18 to F21:** unchanged, as listed in `requirements.md`.

## Implementation Notes (deviations from the design above)

Recorded after implementation; the behaviour in the requirements is unchanged.

- **BFC-R7 API shape.** The design made `dataGaps(ds, partnerId)` an overload returning a `Result`. `packages/seed/src/seed.test.ts:219` (outside the allowed paths) calls `dataGaps(ds, 'tp-fernhollow-root-co')` and uses the array, so the overload could not be applied without editing that file. Instead `dataGaps(ds, partnerId?)` keeps its array return (an unknown partner still gives `[]`, now documented) and a new `dataGapsForPartner(ds, partnerId): Result<DataGap[], TraceError>` returns `NOT_FOUND` for an unknown partner. The MCP tool `list_data_gaps` and `/api/gaps` (GET and POST) call it; they are the only callers that take a partner id from a user. Consequence: the existing assertions in `trace.test.ts` (`'tp-unknown'` gives `[]`) and `server.test.ts` stay unchanged instead of changing, and the new `NOT_FOUND` assertions sit in the `bfc-core-audit` tests.
- **BFC-R4 additional assertion.** `packages/x12/src/x12-997.test.ts` "ACK-R3.2" passed `NO_GLN` as an extra warning and expected `E`. It now expects `R` (no usable GLN means no event), with a BFC-R4 comment. The `MISSING_LOT` case in the same test still asserts `E`. This is the same corrected value as the `ack-draft.test.ts` change in the table above.
- **BFC-R8 oracle.** `trace.pbt.test.ts` also de-duplicates the location set per event (`new Set([locationId, fromLocationId, toLocationId])`), as the engine does; with the sum rule the old non-deduplicated loop would count a ship event twice at its own location.
- **BFC-R8 and SQL.** `supabase/migrations` (outside the allowed paths) keeps its `max` rule for `locations_for_lots`; the PGlite parity test (TE-R7) passes because the seed has one event per CTE type per lot and location. Aligning the SQL is a follow-up.
- **No generated preservation property.** The preservation task relies on the existing `x12.pbt.test.ts`, `x12-997.pbt.test.ts` and `trace.pbt.test.ts` (run unchanged, passing) plus pinned seed digests; no new generated preservation property was added.
