# Requirements Document

Bugfix spec (bug condition methodology). Stored as `requirements.md`, the same convention as `.kiro/specs/bugfix-reaudit-2026-11-30`; see `.config.kiro`.

## Introduction

This spec fixes the in-scope findings of the fda-auditor audit of the core (`docs/kiro-evidence/15-fda-auditor-core-findings.md`, session of 2026-11-30). The audit covered the X12 856/850 parser, the CSV, fax and chat ingest, the trace engine's mass balance and data gaps, and the MCP tool contracts. Every finding below was reproduced on the real code with exact inputs and outputs, by the agent through the `@lotzero` MCP tools or by the orchestrator through a scratch script on the seed dataset (section "What the orchestrator checked" of the evidence file).

Requirement IDs are `BFC-R1` to `BFC-R13`. Each clause cites the finding number (F#) and the original requirement it relates to: `EDI-` (`.kiro/specs/edi-ingest`), `FAX-` (`.kiro/specs/fax-ingest`), `CHAT-` (`.kiro/specs/chat-intake`), `TE-` (`.kiro/specs/trace-engine`), `GC-` (`.kiro/specs/ghost-crew-agents`), the glossary (`.kiro/steering/fsma204-glossary.md`) and the product rules. Clauses use EARS wording: WHEN for event-driven, IF for unwanted conditions, unconditional SHALL for ubiquitous requirements.

| BFC ID | Finding | Relates to |
|--------|---------|------------|
| BFC-R1 | F1. X12 TLC Source is always the ship-from GLN | EDI-R1.1, glossary TLC Source |
| BFC-R2 | F3. Event ids collide across senders and destinations | EDI-R5.2, FAX-R2.1 |
| BFC-R3 | F6. Lot on a pack loop lost, extra lot only a generic warning | EDI-R1.1, EDI-R3.4 |
| BFC-R4 | F8. N104 treated as a GLN whatever N103 says | EDI-R1.1 |
| BFC-R5 | F9. CSV events never set `tlc_source` | FAX-R3, glossary receive and ship KDEs |
| BFC-R6 | F10. Fax cooling records never set `harvest_location` | FAX-R2, glossary cool KDEs |
| BFC-R7 | F11. `list_data_gaps` returns count 0 for an unknown partner | GC-R2.1, TE-R4.2 |
| BFC-R8 | F12. `locationsFor` takes the maximum of one event per lot | TE-R2.2 |
| BFC-R9 | F13. SN1 quantity 0 produces a ship event | EDI-R1.1 |
| BFC-R10 | F14 (CSV part). Unreadable time silently becomes 00:00 | FAX-R3 |
| BFC-R11 | F15. CSV mapping ignores the CTE; duplicate headers collapse | FAX-R3.1 |
| BFC-R12 | F17. Transform with no inputs reported as a gain from 0 lb | TE-R3.2 |
| BFC-R13 | Constraints that apply to every fix | EDI-, FAX-, TE-, GC-, product rules 1 to 4, security rules |

### Design decisions (recommended options, taken without asking)

- **D1 Known lot.** A lot is "known" when the dataset passed to the mapper contains a lot with that TLC and that lot has a `sourceLocationId` that resolves to a location. TLC Source value is `location.gln ?? location.id`, the value `fax.ts:240` stores and the seed stores. A lot the dataset does not know falls back to today's value (ship-from GLN, else id) for X12, and to no `tlc_source` for CSV.
- **D2 Event ids stay deterministic.** New id components are taken only from the input (sender id, destination id, reference document number, ST control number). No clock, no random value. The same input gives the same id.
- **D3 Id compatibility.** Ids change only for inputs where the old id was not unique enough to be correct. Seed ids, golden ids and ids held in visitor sessions are not migrated; sessions are purged after 24 hours (security rules). No `fixtures/golden` file holds an `x12:`, `evt-fax-` or `evt-csv-` id (checked by the orchestrator with `grep -rl`).
- **D4 Lot inheritance.** An ASN item with no `REF*LT` inherits the lot of its nearest ancestor loop that has one (pack `P`, then order `O`, then shipment `S`). An item with its own `REF*LT` keeps it. Quantities are never split or invented.
- **D5 Extra lots.** A second or later `REF*LT` in one item cannot be mapped without a per-lot quantity, which the parser does not invent. It gets a dedicated warning code `EXTRA_LOT_NOT_MAPPED` whose message names the lot code.
- **D6 Unreadable CSV time.** `toIso` returns a `Result`. A time of the form `H:mm` or `HH:mm` (24 hour) or `h:mm AM/PM` (case-insensitive, optional space) is read. Any other non-empty time is an error that becomes a row error, never midnight. A missing time keeps today's behaviour (00:00).
- **D7 CSV mapping per CTE.** `proposeMapping` receives the CTE chosen for the file. A header that names the date of that CTE wins over a header that names another CTE's date. Duplicate headers are never collapsed: the first column keeps the header name and later ones are reported as ambiguous in the proposal, so the preview (FAX-R3.2) shows them and the row value always comes from the column the mapping names.
- **D8 Transform with no inputs.** The trace engine reports the mass balance of such an event as `unknown` with a reason, not `flagged`. The trace engine is the single place that decides it, so the fax and chat paths and every consumer get the same answer (product rule 1).
- **D9 Where findings that need other paths go.** A fix that needs a file outside the allowed paths, or that changes `fixtures/golden`, is listed under "Known limitations" with its reason. If a correct in-scope fix changes golden output, that change is not applied. The exact proposed diff is written to `docs/kiro-evidence/16-golden-patch.diff` for a human to apply.

### Bug conditions

```pascal
FUNCTION isBugCondition_R1(asn, ds)            // F1
  RETURN EXISTS lot IN ds.lots: lot.tlc = item.lotCode AND lot.sourceLocation(ds) EXISTS
     AND lot.sourceLocation.glnOrId != shipFrom(asn).glnOrId
END FUNCTION

FUNCTION isBugCondition_R2(a, b)               // F3, a and b two distinct real events
  RETURN id(a) = id(b) AND (a.sender != b.sender OR a.toLocationId != b.toLocationId
                            OR a.refDocNumber != b.refDocNumber)
END FUNCTION

FUNCTION isBugCondition_R3(item)               // F6
  RETURN (item.lot IS NONE AND nearestAncestorLoopWithLot(item) EXISTS)
      OR count(item.REF_LT) > 1
END FUNCTION

FUNCTION isBugCondition_R4(party)              // F8
  RETURN party.N103 IS PRESENT AND party.N103 != 'UL' AND party.N104 MATCHES /^\d{13}$/
END FUNCTION

FUNCTION isBugCondition_R5(row, ds)            // F9
  RETURN row.cte IN {receive, ship} AND lot(row.tlc) IS KNOWN in ds
END FUNCTION

FUNCTION isBugCondition_R6(page, ds)           // F10
  RETURN page.cte = cool AND page has a source location
END FUNCTION

FUNCTION isBugCondition_R7(partnerId, ds)      // F11
  RETURN partnerId IS GIVEN AND partnerId NOT IN ds.tradingPartners
END FUNCTION

FUNCTION isBugCondition_R8(trace, L, tlc)      // F12
  RETURN EXISTS two events e1, e2 of the same CTE type at L whose lots include tlc
END FUNCTION

FUNCTION isBugCondition_R9(item)               // F13
  RETURN item.SN1_quantity = 0
END FUNCTION

FUNCTION isBugCondition_R10(row)               // F14, CSV part
  RETURN row.time IS NON-EMPTY AND row.time NOT MATCHES (H:mm | HH:mm | h:mm AM/PM)
END FUNCTION

FUNCTION isBugCondition_R11(file, cte)         // F15
  RETURN (two headers claim the same field AND the CTE-matching one is not first)
      OR file has duplicate header names
END FUNCTION

FUNCTION isBugCondition_R12(e)                 // F17
  RETURN e.cte = transform AND no line of e has role input
END FUNCTION
```

Fix checking: for every input where `isBugCondition_Rn` holds, the fixed function F' satisfies the clauses 2.x of the same BFC ID. Preservation checking: for every input where no bug condition holds, F'(X) = F(X). That covers the seed X12 sample output (`samples/asn_856_synthetic.edi`), the seed trace, mass-balance rows, data gaps and `scopeShrink` of scenario 0412, the exports, and the fixtures under `fixtures/golden`.

### Concrete counterexamples (from the evidence file)

- R1: base ASN B with `N1*SF*NORTHGATE DC*UL*0999900000031`, `N1*ST*UNKNOWN STORE*UL*0999900099999`, lot `TLC-CSK-0931` gives `kdes.tlc_source = "0999900000031"`. The lot's source is `loc-hollow-creek-plant-1` (GLN 0999900000017).
- R2: a second sender `ZZ*OTHERSUPPLIER` with ISA13 `000000412` and BSN02 `ASN-HC-20261126-07` gives `x12:000000412:ASN-HC-20261126-07:3` for both. Two fax ship events for one lot, one day, one origin, two destinations both get `evt-fax-c334c82197671609`.
- R3: a pack loop `HL*3*2*P` with `REF*LT*TLC-CSK-0931` and an item `HL*4*3*I` gives `events: []`, warnings `UNKNOWN_SEGMENT` ×2 and `MISSING_LOT`. An item with `REF*LT*TLC-CSK-0931` and `REF*LT*TLC-CSK-0932` gives one event and a generic `UNKNOWN_SEGMENT`.
- R4: `N1*ST*NORTHGATE DC*1*123456789` (DUNS) gives `NO_GLN`, no events and a 997 with status E. `N1*ST*SOME PLANT*9*1234567890123` (DUNS+4) creates the location `loc-gln-1234567890123`.
- R5: a CSV receive row for `TLC-CSK-4390` has no `tlc_source`; `dataGaps` reports `missing_kde`.
- R6: the confirmed TLC-ROM-0412 cooling record has `kdes = {harvest_date, field_name, tlc_source, cooling_date}`; `dataGaps` reports "cool event … is missing harvest_location".
- R7: `list_data_gaps {"partnerId":"tp-does-not-exist"}` returns `{"count":0,"gaps":[]}`.
- R8: the same 54 lb receipt of `TLC-CSK-4390` recorded twice at one store shows 54 lb, not 108.
- R9: `SN1*1*0*CA` gives an event with `quantity: 0`, `quantityLb: 0`, status A, no warning.
- R10: a CSV time `07:15 PM` is stored as `2026-11-05T00:00:00-08:00`.
- R11: a receiving log with "Date Shipped" before "Date Received" dates the receive by the ship date. Two columns both named `Lot`: the mapped header is the first but the row value comes from the last (`A-1` mapped, event TLC `B-2`).
- R12: a fax batch card with no input lot gives a transform with only an `output` line and mass-balance row `{inputLb: 0, outputLb: 500, flagged: true}`.

## Glossary

- **Known lot**: a lot the dataset holds with a resolvable source location (D1).
- **TLC Source value**: the string an intake path writes in `kdes.tlc_source`.
- **Nearest ancestor loop**: the closest enclosing HL loop (`P`, then `O`, then `S`) that carries a `REF*LT`.
- **Mass-balance row**: one transformation event's input and output pounds in `TraceResult`.
- **F / F'**: the code before and after the fix.

## Requirements

### Bug Analysis

#### Current Behavior (Defect)

1.1 [BFC-R1 · F1 · EDI-R1.1, glossary TLC Source] WHEN an 856 item names a lot the dataset knows THEN the system sets `kdes.tlc_source` to the ship-from GLN (`packages/x12/src/canonical.ts:87`), so a DC-to-store ASN records the DC as the TLC Source

1.2 [BFC-R2 · F3 · EDI-R5.2] WHEN two senders use the same ISA13 and the same BSN02 THEN the system builds the same X12 event id for different shipments (`canonical.ts:89`), and the client and `mergeDataset` drop the second event

1.3 [BFC-R2 · F3 · FAX-R2.1] WHEN one lot is shipped on one day from one origin to two destinations THEN the system builds one fax event id for both (`packages/ingest/src/fax.ts:250`), because the hash omits `toLocationId` and the reference document, and one destination vanishes from scope

1.4 [BFC-R3 · F6 · EDI-R1.1] WHEN an 856 carries the lot on a pack loop and the item below it has no `REF*LT` THEN the system reports `MISSING_LOT`, emits no event and loses the shipment (`packages/x12/src/asn856.ts:140`)

1.5 [BFC-R3 · F6 · EDI-R3.4] WHEN an item has more than one `REF*LT` THEN the system maps the first and reports the others only as a generic `UNKNOWN_SEGMENT` that does not name the lot (`asn856.ts:167-168`)

1.6 [BFC-R4 · F8 · EDI-R1.1] WHEN an `N1` party has an N104 of 13 digits and an N103 other than `UL` THEN the system treats N104 as a GLN (`canonical.ts:39`), and creates a location such as `loc-gln-1234567890123` that no real location matches

1.7 [BFC-R4 · F8 · EDI-R1.1] WHEN a party carries a DUNS in N104 THEN the system drops the whole ASN with `NO_GLN`, and the draft 997 says "accepted with errors" although nothing was ingested

1.8 [BFC-R5 · F9 · FAX-R3] WHEN a CSV receive or ship row names a lot the dataset knows THEN the system writes no `kdes.tlc_source` (`packages/ingest/src/csv.ts:136`), and `dataGaps` reports `missing_kde` for every such row

1.9 [BFC-R6 · F10 · FAX-R2] WHEN a fax cooling record is confirmed THEN the system writes no `harvest_location` KDE (`fax.ts:275`), and `dataGaps` reports `cool … is missing harvest_location`

1.10 [BFC-R7 · F11 · GC-R2.1, TE-R4.2] WHEN `dataGaps` is asked for a partner id that is not in the dataset THEN the system returns an empty list (`packages/trace/src/gaps.ts:154`), and `list_data_gaps` answers `count: 0`, identical to a clean partner

1.11 [BFC-R8 · F12 · TE-R2.2] WHEN a lot is received at one location in two events of the same CTE type THEN the system takes the larger of the two (`packages/trace/src/index.ts:194`), and the location's pounds under-report

1.12 [BFC-R9 · F13 · EDI-R1.1] WHEN an SN1 quantity is 0 THEN the system emits a ship event with quantity 0 and no warning, which marks the destination as reached

1.13 [BFC-R10 · F14 · FAX-R3] WHEN a CSV time cannot be read, such as `07:15 PM` THEN the system silently stores 00:00 (`packages/ingest/src/common.ts:72`)

1.14 [BFC-R11 · F15 · FAX-R3.1] WHEN a CSV has "Date Shipped" before "Date Received" and the chosen CTE is receive THEN the system maps the event date to the first header that claims it (`csv.ts:51`, `csv.ts:68`) and dates the receipt by the ship date

1.15 [BFC-R11 · F15 · FAX-R3.1] WHEN a CSV has two columns with the same header name THEN the system collapses them (`csv.ts:41`, last column wins) and the row value comes from a different column than the mapped header names

1.16 [BFC-R12 · F17 · TE-R3.2] WHEN a transformation event has no input line THEN the system reports a mass-balance row with `inputLb: 0` and `flagged: true` (`packages/trace/src/index.ts:244`), which presents missing data as a mass gain

#### Expected Behavior (Correct)

2.1 [BFC-R1 · F1 · EDI-R1.1, glossary TLC Source] WHEN an 856 item names a known lot (D1) THEN the system SHALL set `kdes.tlc_source` to that lot's TLC Source location GLN, or its id when it has no GLN, and SHALL set it to the ship-from GLN, else its id, only for a lot the dataset does not know

2.2 [BFC-R1 · F1 · EDI-R1.1] THE X12 mapper SHALL receive the lot-to-source information through its existing dataset input, and SHALL stay pure (no I/O)

2.3 [BFC-R2 · F3 · EDI-R5.2, D2] THE X12 event id SHALL include the sender (ISA06, trimmed), the interchange control number (ISA13), the ST control number, the shipment number and the HL id, so two senders or two sets never share an id

2.4 [BFC-R2 · F3 · FAX-R2.1, D2] THE fax and chat ship event id hash SHALL include `toLocationId` and the reference document number, so one lot shipped to two destinations gets two ids

2.5 [BFC-R2 · F3 · EDI-R5.2] WHEN the same input is mapped twice THEN the system SHALL return the same ids (idempotent confirm), and the ids of the sample `samples/asn_856_synthetic.edi` SHALL be unique within the run

2.6 [BFC-R3 · F6 · EDI-R1.1, D4] WHEN an 856 item has no `REF*LT` and an ancestor loop has one THEN the system SHALL give the item the nearest ancestor's lot and emit its event, with the item's own SN1 quantity and unit

2.7 [BFC-R3 · F6 · EDI-R3.4, D5] WHEN an item has more than one `REF*LT` THEN the system SHALL keep mapping the first, SHALL report each extra one with the warning `EXTRA_LOT_NOT_MAPPED` that names the lot code, and SHALL NOT invent a per-lot quantity

2.8 [BFC-R3 · F6 · EDI-R3.2] IF an item has no `REF*LT` and no ancestor loop has one THEN the system SHALL CONTINUE TO report `MISSING_LOT` and emit no event for that item

2.9 [BFC-R4 · F8 · EDI-R1.1] WHEN an `N1` party has an N103 that is present and is not `UL` THEN the system SHALL NOT treat its N104 as a GLN, SHALL NOT create a `loc-gln-` location from it, and SHALL report the party as having no GLN

2.10 [BFC-R4 · F8 · EDI-R1.1] WHEN a party has no usable GLN and no event can be built THEN the system SHALL set the draft 997 status to rejected (R), not accepted with errors (E)

2.11 [BFC-R5 · F9 · FAX-R3, D1] WHEN a CSV receive or ship row names a known lot THEN the system SHALL set `kdes.tlc_source` to the lot's TLC Source location GLN, or its id when it has no GLN, and WHEN the lot is unknown THEN the system SHALL leave `tlc_source` unset as today

2.12 [BFC-R6 · F10 · FAX-R2] WHEN a fax cooling record is confirmed THEN the system SHALL set `kdes.harvest_location` from the page's field name when present, else from its source location's name, and SHALL leave it unset when neither exists. The `dataGaps` entry for the TLC-ROM-0412 cooling record SHALL disappear

2.13 [BFC-R7 · F11 · GC-R2.1, TE-R4.2] WHEN a partner id is not in the dataset THEN `dataGaps` SHALL return a not-found error as a `Result`, and the MCP tool `list_data_gaps` and the `/api/gaps` route SHALL answer with a not-found error and not `count: 0`

2.14 [BFC-R7 · F11 · GC-R2.1] EVERY caller of `dataGaps` that passes a partner id (the MCP tool, `apps/web/app/api/gaps/route.ts`, and the crew agents under `apps/web/lib/server` and `apps/web/app/api/crew`) SHALL handle the error and SHALL NOT report an unknown partner as a clean one

2.15 [BFC-R8 · F12 · TE-R2.2] WHEN a lot appears at one location in several events of the same CTE type THEN the system SHALL sum its pounds within that CTE type, and SHALL take the larger of the per-CTE-type sums across CTE types

2.16 [BFC-R9 · F13 · EDI-R1.1] WHEN an SN1 quantity is 0 THEN the system SHALL emit no event for that item and SHALL report a warning that names the lot, and the other items SHALL be mapped as before

2.17 [BFC-R10 · F14 · FAX-R3, D6] WHEN a CSV time is `H:mm`, `HH:mm` or `h:mm AM/PM` THEN the system SHALL read it, with 12 AM as 00 and 12 PM as 12. WHEN a non-empty time cannot be read THEN the system SHALL return an error for that row with the row number and the text, and SHALL NOT store midnight

2.18 [BFC-R11 · F15 · FAX-R3.1, D7] WHEN the CTE is given THEN `proposeMapping` SHALL prefer, for the event date, the header that names that CTE's date ("received" for receive, "shipped" for ship), and SHALL keep today's choice when no header names the CTE

2.19 [BFC-R11 · F15 · FAX-R3.1, D7] WHEN two columns have the same header name THEN the system SHALL flag the duplicate in the mapping proposal, and the row value SHALL come from the column the mapping names, never from another one

2.20 [BFC-R12 · F17 · TE-R3.2, D8] WHEN a transformation event has no input line THEN the trace engine SHALL report its mass balance as `unknown` with the reason "no input lots recorded", SHALL NOT set `flagged` for a gain, and SHALL list it in the data gaps as a mass balance that could not be checked

2.21 [BFC-R12 · F17 · TE-R3.2] WHEN a transformation event has inputs and its pounds are known THEN the system SHALL CONTINUE TO flag only a gain above the tolerance

#### Unchanged Behavior (Regression Prevention)

3.1 [BFC-R1, BFC-R2, BFC-R3, BFC-R9 · EDI-R1.1] WHEN `samples/asn_856_synthetic.edi` is mapped THEN the system SHALL CONTINUE TO return the three `ship` events of lots TLC-CSK-0931 (120 CA, 1080 lb), TLC-GDK-0644 (80 CA, 600 lb) and TLC-SRM-0277 (600 LB, 600 lb), the same ship-from and ship-to GLNs, reference document, time, `rawRef` segment indexes and 997 status A. Only `id` and `kdes.tlc_source` may differ, and only as 2.1 and 2.3 say

3.2 [BFC-R3 · EDI-R3.2, EDI-R3.4] WHEN an item has its own `REF*LT`, the SE or CTT counts are wrong, an unknown segment appears, an HL parent is missing, or a lot repeats on two items THEN the system SHALL CONTINUE TO give today's events, warnings and errors

3.3 [BFC-R4 · EDI-R1.1] WHEN a party has N103 `UL` and a 13 digit N104, or no N103 and a 13 digit N104 THEN the system SHALL CONTINUE TO treat N104 as a GLN, and a GLN not in the dataset SHALL CONTINUE TO create a location with the right id

3.4 [BFC-R1 · EDI-R4.1] WHEN an 850 is parsed THEN the system SHALL CONTINUE TO return `kind: 850`, no events and the PO as a reference document

3.5 [BFC-R5, BFC-R6, BFC-R10 · FAX-R2, FAX-R3] WHEN a CSV row or fax page has none of the bug conditions THEN the system SHALL CONTINUE TO return the same events, ids (outside BFC-R2), KDEs, lots, pounds and warnings as today

3.6 [BFC-R7 · TE-R4.2] WHEN `dataGaps` is called with no partner id, or with a partner id that exists THEN the system SHALL CONTINUE TO return today's gaps, and a clean partner SHALL CONTINUE TO return `count: 0`. An unknown TLC SHALL CONTINUE TO return an error from `trace_lot` and `scope_shrink`

3.7 [BFC-R8 · TE-R2.2, BFA-R5] WHEN the seed is traced (scenario TLC-ROM-0412 and the other seed lots) THEN the system SHALL CONTINUE TO return the same location pounds, store counts, `scopeShrink` figures (2,544 lb at 25 stores for TLC-ROM-0412, 810 lb at 7 stores for TLC-GDK-3089) and Hold Lists. The doc comment on the harvest and ship case SHALL be updated to the new rule

3.8 [BFC-R12 · TE-R3.2] WHEN the seed is traced THEN the system SHALL CONTINUE TO return the same mass-balance rows (ev-04266 flagged at 1640 in and 1734 out, the others unflagged) and the same data gaps

3.9 [BFC-R13 · FX-9] THE files under `fixtures/golden/` SHALL NOT be edited, regenerated or bypassed (no skipped test, no alternative fixture path, no workaround for the `guard-golden-fixtures` hook). No golden change is expected. IF a correct in-scope fix changes golden output THEN that change SHALL NOT be applied, and the exact proposed diff SHALL be written to `docs/kiro-evidence/16-golden-patch.diff` for a human to apply

3.10 [BFC-R13 · all] THE existing unit, property, SQL parity (TE-R7) and e2e tests SHALL CONTINUE TO pass and SHALL NOT be weakened. An existing assertion MAY change only to the corrected value of a defect named here, and the change SHALL name its BFC requirement in the test name or a comment. No assertion SHALL be removed

3.11 [BFC-R13 · tech rules] THE fixes SHALL add no dependency, SHALL keep `packages/*` pure (no I/O), SHALL return `Result` where they can fail and not throw, and SHALL use no `any` and no non-null assertion outside tests

3.12 [BFC-R13 · product rules 1 and 4] THE TLC Source values, ids, dates and mass-balance statuses SHALL be computed at runtime from the input and the dataset and SHALL NOT be hardcoded for scenario 0412. Recall scope SHALL CONTINUE TO come only from the trace engine

3.13 [BFC-R13 · security] THE fixes SHALL CONTINUE TO pass every new cell value through the Neutraliser, SHALL leave non-applicable cells empty, SHALL keep model output pending until confirmed (product rule 2), and SHALL make no git commit, push or deploy

## Scope and Conventions

### Allowed paths

`packages/x12`, `packages/ingest`, `packages/trace`, `packages/export`, `packages/core`, `packages/mcp-server/src`, `apps/web/app/api`, `apps/web/lib/server` (not `kiro-evidence.ts`), `.kiro/specs/bugfix-core-audit-2026-11-30/`, and `docs/kiro-evidence/16-golden-patch.diff`.

### Not allowed

`packages/mcp-server/package.json`, `bin/`, `apps/web/components`, `samples/`, `scripts/`, other specs, and `fixtures/golden` (never edited). If an in-scope fix needs a file outside the allowed paths, or changes `fixtures/golden`, it moves to Known limitations with the reason (D9). No kirocrew agent or tool is used.

### Test conventions

- Test names carry the BFC ID, for example `BFC-R3: item inherits the lot of its pack loop (EDI-R1.1)`.
- Every task title cites a BFC ID and at least one original ID (`EDI-`, `FAX-`, `TE-`, `GC-`), because the spec-drift-check hook blocks tasks without one.
- Commit messages are not written (no commit in this effort). Test files sit beside the code (`foo.test.ts`, `foo.pbt.test.ts`).
- Tests run with `pnpm vitest run <paths>`.

### Task order for the later phase

1. Bug-condition tests that FAIL on the unfixed code. Run them and record the failures in `exploration-results.md`.
2. Preservation tests that PASS on the unfixed code, including seed outputs (X12 sample, trace, mass balance, gaps, `scopeShrink`, Hold Lists) and golden comparisons.
3. The fixes.
4. Re-run everything, then `pnpm typecheck` and `pnpm test`.

## Known limitations

No code change in this spec for these findings:

- F2 (hardcoded `-08:00` offset): a product-wide contract (`canonical.ts:17`, `ingest/common.ts:5`, `chat/time.ts`); a per-tenant offset setting touches the session schema and the UI.
- F4 (no product description on ASN events): the upload route `apps/web/app/api/ingest/x12/route.ts:72-87` already stores the PID description and GTIN on orphan lots; only the MCP `ingest_edi` preview omits lots.
- F5 (pounds silently 0 for unknown units): needs a new gap kind (`missing_quantity_lb`) and a "pounds unknown" display that `apps/web/components` must render, outside this spec's paths.
- F7 (second ST set not mapped): the extra set is warned (`EXTRA_TRANSACTION_SET`) and rejected in the draft 997 (`AK5*R`), so the partner is told; mapping several sets is a larger parser change.
- F14, X12 part (time from BSN04 when DTM*011 has no time): the creation time is the only time the ASN carries; a warning would add noise to every sample ASN.
- F16 (ASN party types guessed as processor and DC): a neutral type would need a new location type that the map components must draw.
- F18 (`ingest_edi` size limit counts characters; `ack997` can be absent): wording and a byte check in `packages/mcp-server/src`, but the tool description is part of the published MCP contract; deferred.
- F19 (LF as segment terminator rejected): rare, and the delimiter check is shared with the 997 writer; documented as a limitation.
- F20 (event at an unknown location dropped from the trace): contrived; needs an `unresolvedLocationIds` field that the UI would have to show.
- F21 (chat records labelled `whatsapp`): spec-sanctioned (CHAT-R9.7 and A2); new source formats change the export column values.

## Known limitations added during implementation

- BFC-R7 on `dataGaps` itself: `dataGaps(ds, partnerId)` still returns `[]` for an unknown partner, because `packages/seed/src/seed.test.ts` (outside this spec's paths) relies on the array return. The not-found error is `dataGapsForPartner`, used by the MCP tool and `/api/gaps`. See "Implementation Notes" in design.md.
- BFC-R8 in SQL: `supabase/migrations` still uses the maximum rule; outside this spec's paths. The parity test passes on the seed.
