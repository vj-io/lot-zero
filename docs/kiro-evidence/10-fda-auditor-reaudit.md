# Kiro session 10 — fda-auditor re-audit (2026-11-30)

Same read-only custom agent as session 01, after sessions 02–09. MCP calls this session: trace_lot 1, export_fda_sheet 2 (csv, fda-template), hold_lists 1, scope_shrink 1, list_data_gaps 1. Raw transcript: `sessions/10-fda-auditor-reaudit.jsonl.gz`. The report below is the agent's final message, unedited.

---

I re-audited LOT ZERO. All six findings from the first audit are fixed, except finding 5, which is only partly fixed: the engine now returns separate input and output pounds, but I did not check that the UI shows them. The engine and export results match the golden fixtures. I found three new low-severity problems and one partial verification. The MCP export and hold-list tools only return the first 5 rows or lists, so I could not see most of the output. Where I say a count or total matches, I either computed it from fields the tool did return or relied on the code.

## Engine results compared with `fixtures/golden`

| Check | MCP result | Golden | Match |
|---|---|---|---|
| Affected lots | 7, the same TLCs | 7 | yes |
| Affected DCs and stores | Northgate DC, Southmere DC; 25 Lantern Market stores with the same IDs | same | yes |
| Pounds at affected stores | 2,544 lb (`scope_shrink`; also the sum of the 25 store `quantityLb` values from `trace_lot`) | 2,544 | yes |
| Finished pounds | Hollow Creek Plant 1 `outputLb` = 4,824 | 4,824 | yes |
| Mass balance flag | ev-04266, 1,640 lb in, 1,734 lb out, flagged | same | yes |
| Orphan lot | TLC-CSK-7731 (`list_data_gaps`) | same | yes |
| Sortable export row count | csv: 82 | 82 data rows in `scenario-0412.csv` | yes |
| FDA template row count | 82, the same as csv | — | yes |
| First 5 sortable rows | same cells as the golden CSV rows 1–5 | — | yes |
| Hold lists | 27 locations (2 DCs + 25 stores). Northgate lists CSK-4390 and SRM-5268; Southmere lists CSK-4390 and GDK-3089 | the same DCs and stores | yes |

## Status of the first audit's findings

1. **Out-of-trace transform inputs dropped: fixed.** `packages/export/src/rows.ts:78` now lists every input line of a transform. The `export_fda_sheet` row count went from 78 to 82. The 4 extra rows are TLC-CAR-2506, TLC-GRL-8268, TLC-CAR-7073 and TLC-GRL-0990. They appear in the golden CSV and close the input totals: 945 and 700 lb for the two Garden Kit transforms, and 4,200 lb of romaine across all four transforms. I matched them by count only, because they fall outside the 5-row preview.
2. **Lines with different roles or units summed together: fixed.** `rows.ts:76–82` now keys each row on (event, TLC, Lot Role, Unit of Measure), and the sort adds Lot Role and Unit of Measure as tie-breakers (`rows.ts:86–93`). The seed has no event that lists a TLC on several lines, so this fix is verified from code only.
3. **Mass balance skipped silently when pounds are missing: fixed.** `massBalanceRow` in `packages/trace/src/index.ts` now returns `status: 'unknown'` with `unknownLbTlcs`, and `dataGaps` reports a `mass_balance_unknown` gap. On the seed, `list_data_gaps` reports no unknown rows, which is expected because every line has pounds.
4. **Missing `cool` CTE not reported: fixed.** `gaps.ts` has a new `missing_cte` check for lots received at a cooler with no cool event there. `list_data_gaps` now reports: "Coldharbour Cooling received TLC-ROM-0412 (ev-04243), but no cool record for it at Coldharbour Cooling exists".
5. **Plant total counts input and output together: partly fixed.** `locationsFor` in `index.ts` now adds `inputLb` and `outputLb`, and `trace_lot` returns 4,200 and 4,824 for Hollow Creek Plant 1. `quantityLb` is still 9,024 and is documented as input plus output. I did not check which of these figures the map UI displays.
6. **Column 11 and harvest location gaps: fixed.** `rows.ts:125` writes TLC Source for `initial_pack` rows, and `rows.ts:122` puts `harvest_location` in column 15 for cool rows. `docs/FDA_EXPORT_COLUMNS.md` now describes both. The ROM-0412 trace has no cool or initial_pack events, so I have no MCP evidence for this one, only the code.

## New findings

1. **`packages/export/src/holds.ts:62`, RA-R2 / TE-R2, medium.** The hold list chooses which events to count per (location, TLC), not per shipment. If any receive exists for a TLC at a location, every ship to that location without a matching receive is ignored. Example: two shipments of TLC-CSK-4390 reach a store and only one receipt is recorded. The hold list then shows one shipment's quantity, and the other cases stay on the shelf, so quantities are not conserved. On the seed, the 25 store lists are consistent with the trace's 2,544 lb, but I could not see the hold totals through the tool, which only returns line counts. **Fix:** match receives to ships (by TLC, ship-from and reference document) and count ships that have no matching receive.
2. **`packages/ingest/src/chat/confirm.ts:138`, FX-R1 / FXT-R3.4, low.** A transform confirmed through chat intake stores `tlc_source` as the location *name*. `lookup().source` (`packages/export/src/lookup.ts`) resolves only a GLN or a location id. As a result, column 11 of the sortable export shows "Hollow Creek Plant 1" without its GLN, unlike seed rows. On the Transformation tab of the template, the name goes into the TLC Source Reference column and the TLC Source location columns stay empty. **Fix:** store `location.gln ?? location.id`.
3. **`packages/export/src/template.ts:60`, FXT-R3 / FX-R3, low.** `dated()` falls back to the event day only when the date KDE is missing (`??`). An empty-string `harvest_date`, `cooling_date` or `pack_date` is written as an empty date. `dataGaps` treats an empty KDE as missing (`!e.kdes[k]?.trim()`), so the two modules disagree, and `docs/FDA_EXPORT_COLUMNS.md` says "else the event day". **Fix:** treat a blank KDE as missing.
4. **Chat intake confirmation gate, GC / product rule 2, not verified.** `batchCardToEvents` is pure. It returns a `SessionDelta` and never writes a record itself. It accepts low-confidence values that were not edited, with no threshold. Whether a human must confirm before that delta is merged depends on the caller (the route or UI), which I did not read. The rule that unconfirmed data never becomes a record is therefore unverified at the caller.

## Clean

- **Template has one tab per CTE for every sortable row** (FXT-R2): `buildTemplateSheets` sends every `selectLines` line to exactly one tab through the full `CTE_SHEET` map. The 82 template rows equal the 82 sortable rows. Every tab is written even when empty, with a frozen header, an autofilter, and every cell passed through `neutralise`.
- **FDA headers**: the headings are built from FDA's text, and `template-headers.test.ts` checks them against `docs/reference/fda-sortable-spreadsheet-template.txt`. I did not run the test.
- **TLC Source on Transformation input rows**: the sortable sheet leaves column 11 empty on input rows. The template fills TLC Source on every Transformation row, and each input row also lists the new TLCs it went into. Both match their docs.
- **Hold lists cover only affected locations**: lists are built only for `dc` and `store` locations on the root or forward side, and only for root or forward lots. Scope comes from the trace result.
- **Chat batch card becomes a transform event**: inputs become `input` lines and outputs become `output` lines. A transform with no inputs is rejected, and so is an initial_pack with inputs. A card with no output, a repeated TLC, or an output TLC that another event already assigned is rejected too. Input lots with no earlier record are added as orphan lots with a warning. The event is validated with Zod, and confirming the same card twice gives the same event id.
- **997 AK2** (`ack997.ts`): AK201 and AK202 are the received ST01 and ST02 (`readReceived` sets `controlNumber` from ST02, and `build997` copies it). An empty ST01 or ST02 is refused rather than acknowledged. AK102 is GS06, and SE01, GE01 and IEA01 are recomputed.
- **Sorting, units and "N/A"**: sorted by event time, then CTE, TLC, event id, Lot Role and Unit of Measure, using code-unit comparison. Quantities keep their own unit and pounds come from `quantityLb`. Cells that do not apply are empty strings, never "N/A".
- **Who decides scope**: every new feature takes scope from `trace()` output. None of them takes scope from a model or agent.
- **Hardcoded scenario values**: none in the files I read. I could not search the whole repository, because only file reading was available.