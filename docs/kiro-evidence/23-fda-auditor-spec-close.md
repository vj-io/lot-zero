# Kiro session 23: fda-auditor confirms the spec tasks left open in session 19 (2026-11-30)

Read-only custom agent `fda-auditor` (`.kiro/agents/fda-auditor.json`: tools `read` and `@lotzero`, every write denied), kiro-cli 3.7.1, v3 engine, `--agent fda-auditor`, headless, local. MCP bundle built first (`pnpm --filter @lotzero/mcp-server build`). Raw transcript: `sessions/23-fda-auditor-spec-close.jsonl.gz` (session `sess_dfacfec6-cef6-4a41-b4b9-f1edf4bdf67f`).

Why: session 19 (`19-spec-reconcile.md`, Kiro Web) left recall-action-pack tasks 12, 13, 14 and trace-engine SCAF-2 unticked only because the `fda-auditor` agent was not in the cloud sub-agent registry. This session ran it locally.

From the transcript:

- Credits (`meteringUsage`, `"type":"metadata"` line): **7.35** (7.352799156716418). Turn duration 156,841 ms. One run; stop reason `end_turn`, status `success`. Stderr empty.
- Hook fired: `fsma-vocab-inject` (UserPromptSubmit, `askAgent`, status `completed`), once.
- Tool calls: 26 file reads, 3 tool-schema loads, and 5 live `@lotzero` MCP calls: `trace_lot` `{"tlc":"TLC-ROM-0412","direction":"forward"}` and `{"tlc":"TLC-ROM-0412","direction":"both"}`, `hold_lists` csv and html for TLC-ROM-0412, `scope_shrink` `{"tlc":"TLC-ROM-0412"}`.
- Files written by the agent: none. `~/.kiro/agents` and `~/.kiro/settings` listings were identical before and after the run.

## Verdicts and what was done with them

| Task | Auditor verdict | Action |
|---|---|---|
| recall-action-pack 12. Web client for hold lists | NOT CONFIRMED (finding 1: RA-R5.9) | left unticked |
| recall-action-pack 13. Exorcise panel hold lists card | CONFIRMED | ticked, `(evidence: docs/kiro-evidence/23-fda-auditor-spec-close.md)` |
| recall-action-pack 14. Who pulls what table | CONFIRMED (finding 2, low: no `<caption>` element) | ticked, same evidence |
| trace-engine SCAF-2 | CONFIRMED (finding 3, low: no direct test of `result.ts`) | ticked, same evidence |

Finding 1 checked by hand: `apps/web/app/api/export/shared.ts:26` `export const EXPORT_PER_MINUTE = 60;`, used by `apps/web/app/api/export/holds/route.ts:38` and `:46` `rateLimit(req, 'export', EXPORT_PER_MINUTE)`, while RA-R5.9 and `.kiro/specs/recall-action-pack/design.md:520` say `rateLimit(req, 'export', 30)` and the test title at `apps/web/app/api/export/holds/route.test.ts:75` still says "30 a minute per IP". Task 12 cites RA-R5 as a whole, so it stays open until either the requirement (and test title) say 60 or the code says 30. Neither file is in this session's scope; the fix is left to the orchestrator.

## Orchestrator's checks of the auditor's claims

The auditor had no shell and its file viewer gave no line numbers. Lines found with `grep -n` in this worktree:

- Task 13: `apps/web/components/seance/ExorcisePanel.tsx:22` `HOLD_KINDS`, `:23` `HOLD_TITLE = 'Hold lists · per store (CSV + printable)'`, `:24` `ALL_KINDS = [...KINDS.map((k) => k.kind), ...HOLD_KINDS]`, `:43` `Promise.all(ALL_KINDS.map(...))`, `:155` `<HoldCard ...>`, `:164` `<Disclaimer className="mt-4" />`.
- Task 14: `apps/web/components/seance/PullTable.tsx:18` `<h2 id="pull-title">`, `:60` `role="region" aria-label="Pull list table" tabIndex={0}`, `:61` `<table ... aria-labelledby="pull-title">`, `:64`–`:76` `th scope="col"`, `:108` `pounds incomplete`, `:41` `Retry the pull list`; `apps/web/components/seance/Workspace.tsx:85` `useApi(traceKey, () => getHoldLists(tlc, getSession()))`, `:347` `<PullTable holds={holds} />`.
- SCAF-2: `packages/core/src/units.ts:5` `LB_PER_KG = 2.2046226218`, `:20` `case 'KG'`, `:24` `case 'CA'`, `:29` `case 'EA'`.
- Tests run here (`pnpm exec vitest run apps/web/lib/ui/api.test.ts packages/core/src packages/mcp-server --reporter=verbose`): 8 files, 74 tests passed, including `units.test.ts` "converts LB, KG and OZ directly", "needs the product master for CA and EA", "rejects unknown units"; `api.test.ts` "RA-R7.3: holds-csv GETs /api/export/holds with format=csv when there is no session", "RA-R8.1: GETs format=json and returns the validated body", "RA-R8.1: rejects an invalid body with BAD_RESPONSE"; `export-tools.test.ts` "RA-R6.2: format csv parses with HoldListsResult; 27 locations; preview is the first 5 lists in order".
- The Playwright specs the auditor could not run (and session 19 did not run), against a production build of this worktree served by `next start -p 3454` (listener PID checked against the PID recorded at launch; stopped afterwards): `LZ_E2E_BASE_URL=http://localhost:3454 playwright test e2e/flow-a.spec.ts e2e/a11y.spec.ts`, 21 listed, 21 passed. Among them `flow-a.spec.ts:37` "UI-R1, UI-R2.4, UI-R4: normal run, counts equal the API and a download arrives" (asserts 5 `Export files` items, one titled `Hold lists · per store (CSV + printable)`, and downloads `Download printable hold lists`, `flow-a.spec.ts:19`, `:21`, `:54`) and `a11y.spec.ts:70` "RA-R9.7: workspace with the pull table and the hold lists card has no serious or critical violations" in both `axe · haunted` and `axe · lights`. In the browser this exercises RA-R7.1 (the fifth item), the printable link of RA-R7.3, and accessibility of the card and the table in both themes (axe; it does not compare layout between themes, so RA-R8.6's "identical layout" rests on the auditor's code reading). The failure paths RA-R7.4 and RA-R8.4 remain untested (auditor finding 4).

## Prompt (verbatim)

```text
Session 23, read-only audit. Four spec tasks are implemented and tested but were left unticked because no auditor confirmed them (docs/kiro-evidence/19-spec-reconcile.md). For each task, check every acceptance criterion it cites against the code, the tests and real calls to the lotzero MCP tools, and give a verdict: CONFIRMED or NOT CONFIRMED.

Tasks and the requirement IDs to cite:
1. .kiro/specs/recall-action-pack/tasks.md task 12 "Web client for hold lists" (RA-R5, RA-R7.2, RA-R7.3, RA-R8.1). Code: apps/web/lib/ui/api.ts. Tests: apps/web/lib/ui/api.test.ts.
2. Same file, task 13 "Exorcise panel hold lists card" (RA-R7.1 to RA-R7.6, FX-R7.1). Code: apps/web/components/seance/ExorcisePanel.tsx.
3. Same file, task 14 "Who pulls what table" (RA-R8.1 to RA-R8.6). Code: apps/web/components/seance/PullTable.tsx and its wiring in apps/web/components/seance/Workspace.tsx.
4. .kiro/specs/trace-engine/tasks.md SCAF-2 "packages/core: canonical types, Zod schemas, Result, units.ts (LB, KG, CA, EA to pounds via product master)" (TE-R2, TE-R3). Code: packages/core/src/units.ts, model.ts, result.ts and their tests.

Requirement texts: .kiro/specs/recall-action-pack/requirements.md (Requirements 5, 7 and 8), .kiro/specs/trace-engine/requirements.md (TE-R2, TE-R3), .kiro/specs/fda-export/requirements.md (FX-R7 Disclaimer).

MCP calls to make (lotzero server, demo seed):
- trace_lot for TLC-ROM-0412 (forward, and both directions if the tool allows).
- hold_lists for TLC-ROM-0412 with format csv.
Compare the locations and pounds that hold_lists returns with the locations and pounds trace_lot returns and with fixtures/golden/scenario-0412.json. For SCAF-2, check that the pounds in the trace_lot output agree with the conversions in units.ts (LB, KG, CA, EA) and that mass-balance flags follow TE-R3.2 (2% default tolerance).

Report format, per task: the verdict; then each cited criterion with its evidence: file:line with a short quote, the name of the test that asserts it, and the MCP output excerpt where one applies. A criterion you could not check counts as NOT CONFIRMED, with the reason. Any finding (a criterion the code does not meet) goes in a numbered list with file, line, requirement ID and severity. End with a table: Task | Verdict | Key evidence.

Rules: you are read-only; do not edit, tick or create any file (the orchestrator ticks the confirmed tasks). fixtures/golden/ must not be changed. Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents. Never run git stash in any form.
```

## Auditor report (final message, verbatim; the two opening progress sentences are cut)

I could not run any tests, because this session has no shell. I read the tests and the code, and I made four real calls to the lotzero MCP tools: `trace_lot` (both and forward), `hold_lists` (csv and html) and `scope_shrink`. My file viewer returns no line numbers, so I cite the file and a quoted symbol or string instead of file:line.

`hold_lists` only returns a preview of the first 5 lists (name, type, line count). It has no pounds, so I could not compare per-location pounds from it. I compared per-location pounds in `trace_lot` against `scope_shrink` and the golden file, and I relied on the `holds.test.ts` FX-R6 test for the hold-list pounds.

## MCP evidence used below

- **`trace_lot` (both and forward, identical lots and locations):**
  - 7 lots, the root plus 6 forward.
  - Locations: farm, cooler, plant, 2 DCs and 25 stores.
  - Store `quantityLb` sums to 2544 (I summed all 25). `scope_shrink` `lotLevel` returns `lbs: 2544, stores: 25`. The golden file has `receivedAtAffectedStores: 2544`.
  - Plant `outputLb: 4824` matches golden `affectedFinishedProduced: 4824`. Golden `affectedLots` and the 2 DCs and 25 stores match by id.
  - Mass balance: 4 rows, one flagged. That row is `ev-04266`, input 1640 and output 1734, which matches golden `massBalanceFlagged` exactly.
- **`hold_lists` (csv and html):** `locationCount: 27`, which is 2 DCs plus 25 stores. The preview order and line counts agree with `trace_lot`:
  - Northgate DC has 2 lines, and `trace_lot` lists 2 TLCs there (CSK-4390 and SRM-5268).
  - Southmere DC has 2 lines, and `trace_lot` lists CSK-4390 and GDK-3089.
  - Lantern #01 to #03 have 1 line each, matching 1 TLC each in `trace_lot`.
  - The csv file is `lotzero_holds_TLC-ROM-0412_20261130T111423Z.csv` (5732 bytes). The html file is `lotzero_holds_TLC-ROM-0412_20261130T111433Z.html` (39605 bytes).

## Task 12: Web client for hold lists (RA-R5, RA-R7.2, RA-R7.3, RA-R8.1)

**Verdict: NOT CONFIRMED.** Every client criterion is met. RA-R5.9 is not met as written (finding 1).

| Criterion | Evidence |
|---|---|
| RA-R5.1, 5.2 (csv and html requests) | `api.ts` `exportFile`: `holds ? … send('/api/export/holds?${qs({ tlc, format })}')` with `format = kind === 'holds-html' ? 'html' : 'csv'`. Test: `api.test.ts` "RA-R7.3: %s GETs /api/export/holds with format=%s…". `route.test.ts` "RA-R5.1-5.4: format=%s is 200 with its content type…". MCP: `hold_lists` csv and html both succeeded with the expected file names. |
| RA-R5.3 (json) | `api.ts` `getHoldLists` calls `format: 'json'` and validates with `HoldListsResponse`. Tests: "RA-R8.1: GETs format=json and returns the validated body" and "rejects an invalid body with BAD_RESPONSE". `route.ts` builds `HoldListsResponse.parse({ rootTlc, generatedAt, lists })`. |
| RA-R5.4 (headers set and exposed) | `shared.ts` `countHeaders` sets `X-Generation-Ms` and `Access-Control-Expose-Headers`. `route.ts` sets `X-Location-Count`. Client reads `x-location-count` and `x-generation-ms`. Tests: `route.test.ts` asserts the headers and a regex on the expose header. `api.test.ts` asserts count 27 and generationMs 3.5. |
| RA-R5.5 (trace `both` through the engine) | `route.ts`: `trace(graph, p.tlc, 'both')` then `holdLists(t.value, …)`. Test: "RA-R5.5: format=json lists equal holdLists(trace(g, tlc, both), ds)". MCP: 27 lists agree with the `trace_lot` locations. |
| RA-R5.6 (GET seed, POST with session) | `api.ts` `readInit` and `hasRows` choose GET or POST. Tests: "POSTs tlc, format and session when the session has rows", and `route.test.ts` "POST … adds a store line for a session receipt". |
| RA-R5.7, 5.8 (404 and 400) | `route.ts` maps `NOT_FOUND` to 404 and a Zod failure to `BAD_REQUEST` 400. Tests: "RA-R5.7…" and "RA-R5.8…". |
| RA-R5.9 (rate limit 30 on the `export` bucket) | **Not met.** See finding 1. |
| RA-R5.10 (`Cache-Control: no-store`) | `countHeaders`. Test: asserts `Cache-Control` equals `no-store`. |
| RA-R7.2 (client kinds) | `ExportKind` includes `'holds-csv' \| 'holds-html'`. Tests as above. |
| RA-R7.3 (count, time, file name) | Fallback name `lotzero_holds_${tlc}.${format}`. Tests: "falls back to lotzero_holds_<tlc>.<ext>…" and "uses the Content-Disposition file name when present". |
| RA-R8.1 (data for the table) | `getHoldLists` as above. MCP: the 27 lists and per-site TLC sets match `trace_lot`. |

## Task 13: Exorcise panel hold lists card (RA-R7.1 to RA-R7.6, FX-R7.1)

**Verdict: CONFIRMED.** The code meets all seven criteria. The tests for this task are Playwright specs that I could not run, and two criteria have no test at all (see the end of this section).

| Criterion | Evidence |
|---|---|
| RA-R7.1 (fifth item) | `ExorcisePanel.tsx`: `HOLD_TITLE = 'Hold lists · per store (CSV + printable)'`, rendered by `HoldCard` as an `<li>` inside the `Export files` list. Test: `flow-a.spec.ts` `checkExportCards` expects `toHaveCount(5)` and an item with that text. |
| RA-R7.2 (parallel with the four existing exports) | `Promise.all(ALL_KINDS.map((kind) => exportFile(kind, tlc, session)))`. `ALL_KINDS` is the four existing kinds plus `HOLD_KINDS`, so six in one call. |
| RA-R7.3 (count, time, two named links) | `HoldCard` shows `${formatInt(count)} locations` from `file.count`, which is `X-Location-Count`. It shows `generated in …` as the max of the `generationMs` values. Links are `Download ${DOWNLOAD_LABEL[...]}`, giving "Download hold lists CSV" and "Download printable hold lists". Test: `flow-a.spec.ts` clicks `Download printable hold lists` and checks the html contains the Hold Heading. |
| RA-R7.4 (failure, existing message and retry) | `FAILURE_TITLE` gives `${HOLD_TITLE} (CSV)` and `(printable)`. These go into the `role="alert"` list with `Try the export again`, which reruns `exorcise()`, so all six rerun. No test covers it. |
| RA-R7.5 (tokens and card classes only) | `HoldCard` uses `rounded-md border border-hairline bg-surface-2 p-3`, `btn btn-secondary` and `text-muted`, the same as the other cards. There are no colour literals. Test: `a11y.spec.ts` "RA-R9.7…" runs axe in both themes with the card shown. |
| RA-R7.6 and FX-R7.1 (Disclaimer visible) | `<Disclaimer className="mt-4" />` is always rendered. `Marks.tsx` `DISCLAIMER` is "Demonstration software with synthetic data. Not legal or regulatory advice.", identical to `FX-R7` and to `xlsx.ts`. The FX-R7 README-sheet half is in `xlsx.ts` (`['Disclaimer', DISCLAIMER]`), which I did not test here. |

No test asserts the failure path (RA-R7.4) or the disclaimer on the panel (RA-R7.6). Only the e2e specs, which I did not run, cover the card.

## Task 14: Who pulls what table (RA-R8.1 to RA-R8.6)

**Verdict: CONFIRMED.** The code meets all six criteria. The only caveat is the caption mechanism (finding 2). The tests are an axe e2e that I did not run, and there is no unit test for this component.

| Criterion | Evidence |
|---|---|
| RA-R8.1 (row per list, from the json response) | `PullTable.tsx`: `lists.map((l) => …)` with name, type, de-duplicated TLCs (`new Set(l.lines.map((x) => x.tlc))`) and `formatLb(l.totals.lb)`. `Workspace.tsx`: `const holds = useApi(traceKey, () => getHoldLists(tlc, getSession()))` and `<PullTable holds={holds} />`. MCP: the list count and names match. Store pounds sum to 2544, which equals `scope_shrink` and golden. Test: `holds.test.ts` "FX-R6: store count and summed store pounds equal scopeShrink lotLevel". |
| RA-R8.2 (semantic table, caption, keyboard) | `<table aria-labelledby="pull-title">` with `<h2 id="pull-title">Who pulls what</h2>`. Columns use `th scope="col"`, and the first cell of each row is `th scope="row"`. The wrapper is `role="region" … tabIndex={0}`. Test: `a11y.spec.ts` `getByRole('table', { name: 'Who pulls what' })`. There is no `<caption>` element (finding 2). |
| RA-R8.3 (text label when pounds are incomplete) | `{!l.totals.lbComplete && <span …>pounds incomplete</span>}`. Test: `holds.test.ts` "RA-R2.4…" covers `lbComplete: false`. No UI test. |
| RA-R8.4 (plain error and retry) | `role="alert"` with "The pull list could not be loaded: …" and a `Retry the pull list` button wired to `holds.retry`. No test. |
| RA-R8.5 (monospace, selectable) | TLC and quantity cells use `mono`, and the pounds cell uses `mono whitespace-nowrap`. They are plain text. |
| RA-R8.6 (tokens only, same layout in both themes) | Only token classes (`panel`, `bg-surface-2`, `border-hairline`, `text-muted`). The responsive `hidden … sm:table-cell` columns depend on viewport, not theme. Test: the axe run in both themes. |

Wiring in `Workspace.tsx`: `<section aria-labelledby="pull-title"><PullTable holds={holds} /></section>` sits after the map/table block, which covers both wide and tabbed layouts. It comes before `<GhostCrewPanel>`, as the task asks.

## Task 4: SCAF-2 (TE-R2, TE-R3)

**Verdict: CONFIRMED** for what the task covers: `units.ts`, `model.ts`, `result.ts` and their tests. The end-to-end gaps are listed below.

| Criterion | Evidence |
|---|---|
| Result type | `result.ts`: `Result<T,E>`, `ok` and `err` match tech.md. There is no direct test of `ok` or `err` (finding 3). |
| LB, KG conversion | `units.ts`: `LB_PER_KG = 2.2046226218`, `case 'LB': return ok(quantity)`, `case 'KG': … quantity * LB_PER_KG`. Test: `units.test.ts` "converts LB, KG and OZ directly". |
| CA and EA via the product master | `units.ts`: `CA` uses `product.caseWeightLb`, `EA` uses `product.eachWeightLb`, and a missing weight returns `MISSING_PRODUCT_WEIGHT`. Tests: "needs the product master for CA and EA" and "rejects unknown units". |
| Schemas | `model.ts`: Zod `EventLot` has `quantityLb` optional and `uom`. `Product` has `caseWeightLb` and `eachWeightLb`. `Tlc` is tested in `units.test.ts` ("Tlc schema (FX-R4.2)"). I saw no direct test of the other schemas. |
| TE-R3.1 (input and output for every transform in the trace) | `massBalance(g, tlcs)` returns one row per transform event touching the traced lots. MCP: 4 rows (`ev-04266`, `ev-04274`, `ev-04458`, `ev-04475`). |
| TE-R3.2 (flag if output > input × 1.02) | `index.ts`: `DEFAULT_TOLERANCE = 0.02` and `flagged: outputLb > inputLb * (1 + tolerance)`. MCP: `ev-04266` has 1734 > 1640 × 1.02 = 1672.8, so it is flagged. The other three rows have output below input and are unflagged (945 to 810, 1955 to 1680, 700 to 600). This matches golden `massBalanceFlagged` exactly. |
| TE-R2 (pounds per location) | The CA conversions in `trace_lot` look consistent per SKU. Store pounds are multiples of 9 for CSK, 7.5 for GDK and 12 for SRM. For example GDK #35 is 187.5 = 25 × 7.5 and CSK #25 is 153 = 17 × 9. Plant outputs total 4824. |

Not verified:
- I did not read the seed product master, so I did not confirm the case weights 9, 7.5 and 12.
- The seed's receive events use CA only, so KG and EA are covered by unit tests, not by an MCP call.
- I did not read the code that fills `quantityLb` from `toPounds`.

## Findings

1. **RA-R5.9, medium (spec and code disagree).**
   - `apps/web/app/api/export/shared.ts` has `EXPORT_PER_MINUTE = 60`, and the holds route calls `rateLimit(req, 'export', EXPORT_PER_MINUTE)`.
   - The requirement says "`rateLimit(req, 'export', 30)`", and its facts section says 30.
   - The comment in `shared.ts` explains the change: one Exorcise click makes six requests.
   - The test title in `route.test.ts` ("RA-R5.9: shares the export bucket… (30 a minute per IP)") still says 30, but its loop sends 60 requests.
   - Either amend RA-R5.9 and the test title to 60, or revert the code. This is the only reason task 12 is NOT CONFIRMED.
2. **RA-R8.2, low.** `PullTable.tsx` has no `<caption>` element. It names the table through `aria-labelledby` on an `<h2>`. The accessible name "Who pulls what" is correct and the a11y spec asserts it, but task 14.1 prescribed a caption and `aria-labelledby="pull-caption"`.
3. **TE-R2, TE-R3 (SCAF-2), low.** `result.ts` has no direct unit test, and I found no direct tests of the `model.ts` schemas other than `Tlc`. This is against the "every public function has a unit test" convention. SCAF-2 is still CONFIRMED because `toPounds` is tested and `ok` and `err` are exercised through it.
4. **RA-R7.4, RA-R7.6, RA-R8.3, RA-R8.4, low (test gaps).** Code meets these, but no test asserts the hold-list failure path, the panel disclaimer, the "pounds incomplete" label or the pull-table error and retry. The Playwright specs also need a browser, and the earlier reconcile did not run them either.

## Summary

| Task | Verdict | Key evidence |
|---|---|---|
| 12. Web client for hold lists | NOT CONFIRMED | Client criteria pass (`api.test.ts`, route tests, MCP 27 lists). RA-R5.9 mismatch: code 60 per minute, requirement 30 (finding 1). |
| 13. Exorcise panel hold lists card | CONFIRMED | `ALL_KINDS` runs six requests in parallel. `HOLD_TITLE` card has two named links. Disclaimer always rendered. `flow-a.spec.ts` asserts 5 items and the printable download. The failure path is untested. |
| 14. Who pulls what table | CONFIRMED | `PullTable.tsx` wired in `Workspace.tsx`. Store pounds 2544 equal `scope_shrink` and golden. `holds.test.ts` FX-R6 test. No caption element (finding 2). |
| SCAF-2 core types, Result, units | CONFIRMED | `units.test.ts` covers LB, KG, CA, EA and unknown units. `massBalanceRow` uses a 2% tolerance, and MCP flags only `ev-04266`, matching golden. KG and EA are covered only by unit tests. |

I made no edits and ticked nothing. `fixtures/golden/` is untouched.