# Kiro session 01 — fda-auditor audit (2026-11-30)

Kiro CLI 3.7.1, engine v3, custom agent `fda-auditor` (read-only: `fs_write` denied), model claude-opus-5.5, tools: read/grep/glob + `@lotzero` MCP (trace_lot, scope_shrink, export_fda_sheet, list_data_gaps).
Raw transcript: `sessions/01-fda-auditor-audit.jsonl.gz`. The report below is the agent's final message, unedited.

---

I found no high-severity issues. The trace engine's results match the golden fixture exactly. The main problem is in the FDA export: transform events list only the inputs that are inside the trace, so the other input lots of each transformation are missing.

## What the MCP tools returned, compared with `fixtures/golden/scenario-0412.json`

| Check | Engine | Golden | Result |
|---|---|---|---|
| Affected lots | 7 (ROM-0412 plus CSK-0931/4390, GDK-0644/3089, SRM-0277/5268) | same 7 | match |
| Affected DCs | Northgate, Southmere | same | match |
| Affected stores | 25 (Lantern Market #01 to #40, same IDs) | 25, same IDs | match |
| Pounds received at affected stores | 2,544 lb (`scope_shrink` lot level; DCs 1,149 + 1,395) | 2,544 | match |
| Finished pounds produced | 9,024 lb at the plant minus the 4,200 lb romaine receipt = 4,824 | 4,824 | match |
| Mass balance flag | ev-04266, 1,640 lb in, 1,734 lb out | same | match |
| Orphan lot | TLC-CSK-7731 (in `list_data_gaps`, not in this trace) | same | match |

`scope_shrink` compares a lot-level recall (2,544 lb, 25 stores) with a recall of the same SKUs within ±3 days (76,704 lb, 40 stores), a 96.7% reduction. Both numbers come from `forward()`. `export_fda_sheet` produced 78 rows. The five rows in its preview put each KDE in the right column, are sorted correctly, and leave cells empty rather than "N/A".

The ROM-0412 export has no `cool` row and no Coldharbour→plant `ship` row. This is intentional: `seed.test.ts:172` asserts that these facts exist only in the fax sample. `list_data_gaps` reports the missing ship, but nothing reports the missing cool (finding 4).

## Findings

1. **`packages/export/src/rows.ts:80`, FX-R1.1 / TE-R2, medium.** `buildRows` skips every lot of an event that is not in the trace, so a transform row set lists only ROM-0412 as input. The other inputs (carrot and other romaine lots) are dropped. The four transforms take 5,240 lb of input, but only 4,200 lb of that is ROM-0412, so at least 1,040 lb of input lots never appear in the sheet. The glossary's transform KDEs require all input TLCs with product and quantity. **Fix:** for `transform` events in scope, emit a `Lot Role = input` row for every input, taking the product from `ds.lots` rather than from the trace lots map at line 61. Scope still comes from the engine, because only events the engine selected are included.

2. **`packages/export/src/rows.ts:85`, FX-R1 (units), low.** If one event lists a TLC on several lines with different roles or units, the Lot Role column shows every role but the Quantity column adds up only the lines matching the first line's role and unit. The other quantities disappear without a warning. **Fix:** emit one row per (event, TLC, role, unit), or return a warning when lines are left out of the sum.

3. **`packages/trace/src/index.ts:209–219`, TE-R3, low.** If any line in a transform has no `quantityLb` (for example a case-count unit with no case weight), `known` becomes false and the event is never flagged, even when it is clearly over tolerance. Nothing reports that the check was skipped. **Fix:** add an `unknown` state to `MassBalanceRow` and report it in `dataGaps`.

4. **`packages/trace/src/gaps.ts:57–58`, TE-R4 / GC-8, low.** The gap check only looks for missing KDEs on events that exist. It cannot detect a CTE that is missing altogether, such as ROM-0412 being received at the cooler with no `cool` event. **Fix:** add a `missing_cte` gap when a lot is received at a `cooler` location and has no `cool` event there.

5. **`packages/trace/src/index.ts:189`, TE-R2 / UI, low.** `locationsFor` adds input and output lots together at the same site. Hollow Creek Plant 1 shows 9,024 lb, which is 4,200 lb of romaine counted again as 4,824 lb of kits. The export is unaffected, but the location total in the UI overstates the mass. **Fix:** at transform locations, count either the outputs or the inputs, or show them as separate figures.

6. **`packages/export/src/rows.ts` (column 11 rule) against `docs/FDA_EXPORT_COLUMNS.md`, FX-R1, low.** The code follows the column doc, but the doc leaves out two KDEs the glossary stores. `initial_pack.tlc_source` is never written to column 11, and `cool.harvest_location` has no column at all. **Fix:** in the doc and in `rows.ts`, apply column 11 to `initial_pack` as well, and add harvest location to column 14 for cool rows (or give it its own column).

## Clean

- **Sorting** (`rows.ts`, FX-R2.1): rows sort by event instant, then CTE, then TLC, then event ID. Ties resolve the same way on every machine (code-unit compare).
- **Lots across transformations in the trace** (TE-R1/R2): `buildGraph` links every input to every output. The traversal tracks visited lots and caps depth, and when a lot appears on both sides, forward wins.
- **EPCIS** (`epcis.ts`, FX-R4): event types, ADD/OBSERVE actions and bizSteps match the glossary table. The LGTIN and SGLN URNs split the identifiers correctly. Unit codes map correctly (LB→LBR, CA→CS, OZ→ONZ). The 7-digit company prefix is a stated assumption that only holds for synthetic data.
- **Hardcoded scenario:** none in trace or export. `TLC-ROM-0412` appears only in the seed generator, the e2e tests and the landing demo's `ROOT_TLC`, where it picks the lot but not any outcome.
- **Who decides scope:** the FDA route, the EPCIS route and the MCP server all call `trace()` before `buildRows`/`scopeEvents`. `lib/crew/checks.ts` also flags any TLC or location an agent mentions that the engine did not return.
- **Formula injection** (`sanitize.ts`, FX-R3.2): cells starting with `=`, `+`, `-`, `@`, tab or carriage return get a leading single quote.

I only saw 5 of the 78 export rows, so I checked the sort order and column mapping of the rest from the code, not from the output.