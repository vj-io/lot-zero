# Re-score 2026-11-30 Bugfix Design

## Overview

This design fixes the ten findings of the judge's re-score of the live app, as specified in `requirements.md` (BFS-R1 to BFS-R10). Each decision below was made after reading the code the finding cites.

| BFS ID | Defect | Fix in one line |
|--------|--------|-----------------|
| BFS-R1 | `csv.ts` sets one location on a CSV receive or ship, so `dataGaps` reports `ship_to` and the edge has no source chip | Set the event's own location as the missing counterpart (`toLocationId` on a receive, `fromLocationId` on a ship), the same convention the seed uses |
| BFS-R2 | Tile label "Pounds in lot-level scope" does not say the pounds are at stores | Rename the label to "Pounds at stores in lot-level scope" |
| BFS-R3 | `generate.ts` draws `Block 1..12` for every harvest, so TLC-ROM-0412 gets Block 12 while the fax and hero say Block 7 | Keep the RNG draw, override the value for `SCENARIO_TLC` with `Block 7`; ship a golden patch built outside the repo |
| BFS-R4 | "Exported in X s" is measured from the clock's start (trace loaded) | Headline "Six files generated in X s" from the server generation time; the since-request time moves to a labelled second line |
| BFS-R5 | `select()` scrolls only on narrow screens; an expanded store group fits nowhere | Scroll the detail heading into view when it is outside the upper half of the viewport; after a group opens, set the viewport with `setCenter` at zoom ≥ 0.6 anchored on the group node |
| BFS-R6 | Unseparated pounds, internal ids in sentences, missing period, "four formats" list of three, intake subtitle, code-name fallback | One pounds formatter, id-free sentences, period, copy fixes, plain fallback wording |
| BFS-R7 | Two unlabelled timings; shrink percentage rounded as "96%" and "96.2%" | Label both timings; one `formatShrinkPct` with one decimal everywhere |
| BFS-R8 | Scope and holds are requested in parallel with the trace and 404 for an unknown lot | Request scope and holds only after the trace for the same key succeeded |
| BFS-R9 | Radar lists only supplier matches, so live use always shows "Possible matches (0)" | New pure `categoryLeads` in `packages/radar`, shown in its own labelled section |
| BFS-R10 | Herald drafts one notice for 30 locations and 6 lots | One draft per location built by code from `holdLists`; a model may write only a shared cover note |

Seed 412 is unchanged except for one string: the `field_name` of the TLC-ROM-0412 harvest (BFS-R3). No engine maths, no schema in `packages/core`, no README, no `docs/*.md` and nothing under `fixtures/golden/` is edited (3.12). `packages/core` is not in the allowed file list, so no decision below adds a field to a core schema.

## Glossary

- **Bug_Condition (C)**: `isBugCondition_R1` to `isBugCondition_R10` in `requirements.md`.
- **Property (P)**: the Expected Behavior clauses 2.1 to 2.25.
- **Preservation**: the Unchanged Behavior clauses 3.1 to 3.12; for inputs where no C holds, F'(X) = F(X).
- **F / F'**: the code before and after the fix.
- **Counterpart location**: on a CSV `receive`, the shipping location (`fromLocationId`); on a CSV `ship`, the receiving location (`toLocationId`). The event's own location is `locationId`.
- **Seed convention**: `Generator.move` in `packages/seed/src/generate.ts` writes `locationId`, `fromLocationId` and `toLocationId` on both the ship and the receive event.
- **`formatLb`**: the one pounds formatter (below). **`formatShrinkPct`**: the one shrink-percentage formatter (below).
- **Category lead**: a live openFDA report, not already a supplier match, whose product description names a commodity derived from the dataset's products. It claims no supplier match.
- **Hold draft**: one Herald notice for one Hold Location, with that location's own lines.
- **Golden patch**: `docs/kiro-evidence/25-golden-patch.diff`, a unified diff the orchestrator applies with `git apply`.
- **Expected golden failure**: a golden test that fails until the golden patch is applied (2.8).

## Bug Details

### Bug Condition

**BFS-R1.** `packages/ingest/src/csv.ts:199` spreads `fromLocationId: other` for a receive and `toLocationId: other` for a ship, where `locationId` is the row's own location (`at`). `packages/trace/src/gaps.ts:74-77` flags `ship_from` / `ship_to` for any ship or receive missing either, so every CSV receive gets `ship_to`. The edge id helper `edgeIdOfEvent` (`Panels.tsx:313`) and the trace's edge provenance need both ends of a hop, and the seed always writes all three location fields.

**BFS-R2.** `CountsStrip` (`Panels.tsx:33`) labels `scope.lotLevel.lbs` "Pounds in lot-level scope". `scopeShrink` (`packages/export/src/scope.ts`) sums only counted lines at stores (`stores.has(...)`), while Who pulls what also lists DCs.

**BFS-R3.** `Generator.harvest` (`generate.ts:306`) writes `field_name: Block ${this.rng.int(1, 12)}`. `scenarioHarvest` (`generate.ts:453`) calls it for `SCENARIO_TLC` ("TLC-ROM-0412"), so seed 412 gives `Block 12`. The golden CSV `fixtures/golden/scenario-0412.csv` line 2 carries `Block 12`. `scenario-0412.json` contains no "Block".

**BFS-R4.** `ExorcisePanel.tsx:87` prints `formatDuration(elapsedMs(clock))`. `elapsedMs` (`lib/ui/clock.ts:107`) is `frozenAt - startedAt`, and `startedAt` is set by `bindClock` when the trace loads. `clock.serverMs` already holds the slowest `X-Generation-Ms` of the six files.

**BFS-R5.** `Workspace.select` (`Workspace.tsx:125-134`) calls `scrollIntoView` only when `!wide`. `FitOnChange` (`SupplyMap.tsx:260`) refits all nodes with `minZoom = 0.6` once any group is open, which centres the whole 33-node column in a 640 px pane and clips both ends; the group's Collapse button (`SupplyMap.tsx:187`) sits on the group node.

**BFS-R6.** `gaps.ts:162` and `run.ts:254` interpolate raw numbers. `gaps.ts:114-115` (`missing_kde`), `:126-128` (`missing_cte`), `:162` and `agents.ts:128` put `e.id` / `m.eventId` in sentences. The `missing_cte` message (`gaps.ts:127`) has no closing period and `Panels.tsx:533` appends "Add the cooling record" after it. `about/page.tsx:13` lists three formats and `:40` says "four". `Intake.tsx:481` omits chat. `Panels.tsx:77` falls back to `${c} products`, because `skuNames` is built only from `lots` (`Workspace.tsx:173`), which can still be loading when the scope text renders.

**BFS-R7.** `run.ts:203` prints `engine ${s.durationMs} ms` (the Tracer's own `trace_lot` call over MCP); `Workspace.tsx:216` prints "Traced in … on the server" (the page's `GET /api/trace`). `Panels.tsx:86,118` use `Math.round(s.shrinkPct)`; `run.ts:250,255` use `toFixed(1)`.

**BFS-R8.** `Workspace.tsx:84-85` calls `useApi(traceKey, getScope)` and `useApi(traceKey, getHoldLists)` at the same time as the trace. `useApi` (`hooks.ts:14`) skips a request when its key is `null`.

**BFS-R9.** `searchRadar` (`packages/radar/src/index.ts:77`) returns `matches` and `others`. `matchReports` already scores product descriptions against the dataset's product names (threshold 0.6 of the name's tokens), and any report that does not reach it lands in `others`, collapsed and without a lead. `RadarResponse` has no category-lead field, and `packages/core` may not change.

**BFS-R10.** `heraldFacts` (`agents.ts:149`) returns one `recipients` list and one `lots` list; `heraldTemplate` writes one body "To … at: <all names>" with all lots. `holdLists` (`packages/export/src/holds.ts`) already gives the per-location lines but the crew never calls it.

**Formal Specification:** see the pseudocode block in `requirements.md` ("Bug conditions"); it is not repeated here.

### Examples

- **R1.** Confirming the CSV sample adds 6 receive events. F: `missing_kde` +6 (one per row, all with `ship_to`). F': no gap names `ship_to` or `ship_from` for a CSV event, and Lantern Market #07, #19 and #23 get source chips.
- **R2.** F: tile "Pounds in lot-level scope 2,968 lb" beside Northgate DC "3,429 lb". F': "Pounds at stores in lot-level scope 2,968 lb".
- **R3.** F: harvest row `Block 12`; fax says `Block 7`. F': both `Block 7`.
- **R4.** F: "Exported in 36.45 s" with "Server generation: 216 ms". F': "Six files generated in 216 ms", then "Since the FDA request arrived: 36.45 s. Click to last file: 1.84 s."
- **R5.** F: detail heading at y=713, page not scrolled; "Show 24 stores" leaves the group's Collapse control outside the pane. F': the heading is scrolled to the top of the viewport; after the group opens the Collapse control is inside the pane.
- **R6.** F: "produced 1734 lb from 1640 lb of inputs"; "receive event evt-csv-b0b668881c561952 at Lantern Market #07 …". F': "produced 1,734 lb from 1,640 lb"; "Receiving of Caesar Kit 12 oz at Lantern Market #07 on 27 Nov 2026 is missing …".
- **R7.** F: "engine 16.36 ms" and "Traced in 11 ms"; "96%" and "96.2%". F': both timings carry labels; "96.2%" both places.
- **R8.** F: `/seance?tlc=TLC-NOPE-9999` fires `/api/scope` and `/api/export/holds` (both 404). F': only the trace request (404) is made.
- **R9.** F: a live report "Romaine hearts, 6 ct" that missed the 0.6 token score shows only under "Other reports (n)". F': it appears as "Category lead — not a supplier match: romaine".
- **R10.** F: one draft "To … at: Northgate DC, Southmere DC, Lantern Market #01 …" with 6 lots. F': 30 drafts, each listing only that location's lots and quantities.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- CSV event ids (`evt-csv-<sha256(file|row|tlc)>`), quantities, pounds, KDEs and the counterpart location stay identical; X12, fax and chat events are untouched (3.1). `dataGaps(seed)` stays the same and real missing `ship_to` gaps are still reported (3.2).
- The counts strip values, scope numbers and Who pulls what numbers are identical; only the label changes (3.3).
- Seed 412 is identical except the TLC-ROM-0412 `field_name`; every other harvest still gets its `Block N` from the RNG, and the RNG stream is unchanged (3.4).
- The six export files, their content and `X-Generation-Ms` are unchanged; the disclaimer stays on the export screen (3.5).
- Pan, zoom, drag, keyboard selection, 44 px targets and both themes behave as today; a detail already in view causes no scroll (3.6).
- Numbers under 1,000, percentages, dates and ids in detail lines or tooltips are unchanged (3.7).
- Timings and percentages are still computed at runtime (3.8). A known lot still requests scope and holds; the unknown-lot message is unchanged (3.9).
- Supplier matches keep their labels, the cached/live label and the rate limits; category leads never change the "Possible matches" number (3.10).
- `holdLists` results, the draft status and the no-send rule are unchanged (3.11).
- Files outside the allowed paths and `fixtures/golden/` are unchanged; only the two golden tests may fail until the patch is applied (3.12).

**Scope:**
All inputs where no `isBugCondition_Rn` holds are unaffected: seed-only data gaps, non-CSV events, lots with a 200 trace, supplier matches, hold lists, and numbers under 1,000.

## Hypothesized Root Cause

1. **Half-populated event (BFS-R1).** The CSV mapper copied the "other side" only. The seed and X12 paths fill all three fields; `gaps.ts` and the edge helpers assume that.
2. **Label written before a second comparison existed (BFS-R2).** The tile predates the Who pulls what table.
3. **Random draw for a scripted lot (BFS-R3).** `scenarioHarvest` reuses the generic `harvest`, whose field name is random.
4. **A client stopwatch used as a server headline (BFS-R4).** The clock is a deadline countdown; its elapsed time was reused as "exported in".
5. **Wide layout assumed to show the detail (BFS-R5)**, and `fitView` over all nodes with a zoom floor centres an over-tall column.
6. **Messages built from raw fields (BFS-R6)**, with no shared formatter and no review of user-facing sentences; the SKU-name map is filled from one request that may not have returned.
7. **Two authors, two rounding rules, no labels (BFS-R7).**
8. **Parallel `useApi` calls keyed only on the trace key (BFS-R8).**
9. **Matching built for suppliers, not categories (BFS-R9).** A report that scores under 0.6 vanishes into "Other reports".
10. **Herald facts built from the trace summary, which has no per-location lines (BFS-R10).**

## Correctness Properties

Property 1: Bug Condition - CSV receive and ship events carry both locations (BFS-R1)

_For any_ CSV row mapped to an event where `isBugCondition_R1` holds in F, the fixed mapper SHALL set `toLocationId` (receive) or `fromLocationId` (ship) to the event's own `locationId`, so that `dataGaps` reports no `ship_to` or `ship_from` for it and the trace table shows a source chip for each store.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Bug Condition - The scope tile says the pounds are at stores (BFS-R2)

_For any_ scope response shown in the counts strip, the tile label SHALL read "Pounds at stores in lot-level scope" and the value SHALL equal `formatLb(scope.lotLevel.lbs)`.

**Validates: Requirements 2.4**

Property 3: Bug Condition - One field of origin for TLC-ROM-0412 (BFS-R3)

_For any_ run of `generateSeed(412)`, the harvest of TLC-ROM-0412 SHALL have `field_name` exactly `Block 7`, and every other generated value SHALL equal the value generated before the fix; the FDA CSV exported after the fax SHALL show `Block 7` only.

**Validates: Requirements 2.5, 2.6, 2.7, 2.8**

Property 4: Bug Condition - The export headline measures the server (BFS-R4)

_For any_ finished export, the headline SHALL read "Six files generated in X" where X is `formatDuration(clock.serverMs)`, and the time since the FDA request SHALL appear in a separate, labelled line; the headline SHALL NOT use the time since page load.

**Validates: Requirements 2.9, 2.10**

Property 5: Bug Condition - Selection and expansion stay inside the viewport (BFS-R5)

_For any_ node selection whose detail heading is outside the upper half of the viewport, the page SHALL scroll it to the top (smoothly only without `prefers-reduced-motion`); _for any_ group expansion, the viewport SHALL have zoom ≥ 0.6 and the group node, with its Collapse control, inside the map pane.

**Validates: Requirements 2.11, 2.12**

Property 6: Bug Condition - Copy is consistent and free of internal ids (BFS-R6)

_For any_ pounds figure ≥ 1,000 in gap, crew or panel text, the text SHALL carry thousands separators; _for any_ gap or crew sentence, it SHALL contain no `ev-*` or `evt-*` id; the cooling-record sentence SHALL end with a period; `/about` and Intake SHALL name the same four formats; scope wording SHALL never contain a SKU code followed by "products".

**Validates: Requirements 2.13, 2.14, 2.15, 2.16, 2.17**

Property 7: Bug Condition - Timings are labelled and the percentage has one rule (BFS-R7)

_For any_ shrink percentage p, every place it is shown SHALL show `formatShrinkPct(p)`; each timing SHALL carry a label of what it measures.

**Validates: Requirements 2.18, 2.19**

Property 8: Bug Condition - An unknown lot requests nothing else (BFS-R8)

_For any_ TLC whose trace answers 404, the app SHALL make no request to `/api/scope` or `/api/export/holds` for it and log no console error from them.

**Validates: Requirements 2.20**

Property 9: Bug Condition - Category leads are listed apart from supplier matches (BFS-R9)

_For any_ list of reports and any products, `categoryLeads` SHALL return exactly the reports not already supplier matches whose product description names a commodity of the products, with the matched commodity; the Radar page SHALL show them under "Category lead — not a supplier match".

**Validates: Requirements 2.21, 2.22, 2.23**

Property 10: Bug Condition - One Herald draft per location (BFS-R10)

_For any_ trace and dataset, the Herald SHALL produce one draft per Hold Location that has at least one line, each containing exactly that location's lines (lot, product, quantity, unit, pounds) as `holdLists` returned them, labelled as a draft that is not sent.

**Validates: Requirements 2.24, 2.25**

Property 11: Preservation - Everything outside the bug conditions (BFS-R1 to BFS-R10)

_For any_ input where no `isBugCondition_Rn` holds, the fixed system SHALL produce the same result as the original: same event ids and gaps for seed data, same scope and hold list numbers, same exports, same supplier matches, same seed values except the single `field_name`, and the same files outside the allowed paths.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12**

## Fix Implementation

### Shared helpers (BFS-R6, BFS-R7)

**File**: `packages/trace/src/text.ts` (new, pure, no I/O) plus a `"./text": "./src/text.ts"` entry in `packages/trace/package.json` `exports`, so client code imports it without pulling the engine.

```ts
/** "1,734 lb"; same rule as the old apps/web formatLb: whole pounds from 100 up, one decimal below. */
export function formatLb(n: number): string;
/** One rule for the shrink percentage everywhere: round half up to one decimal, always shown with one decimal: "96.2%". */
export function formatShrinkPct(pct: number): string;   // `${(Math.round(pct * 10) / 10).toFixed(1)}%`
/** "27 Nov 2026" from an ISO date-time in the record's own offset. */
export function formatDay(iso: string): string;
```

**Decision (shrink rule).** One decimal, not whole percent. The Auditor note and the tool summary already show one decimal, a whole percent hides small differences (0.4% shows as 0%), and the value is computed at runtime (3.8). The hero number becomes "96.2%", and the sr-only sentence "96.2 percent less". `Math.round(pct * 10) / 10` rounds half up for the non-negative values `shrinkPct` takes, and is used instead of bare `toFixed(1)` to keep one rule across Node and browser.

`apps/web/lib/ui/format.ts` re-exports `formatLb` and `formatShrinkPct` from `@lotzero/trace/text` (its current `formatLb` body moves to the package; same output, so 3.7 holds for values under 1,000). `apps/web/lib/crew/run.ts` imports them from the same place. `packages/trace/src/gaps.ts` imports `./text`. This is the "one shared formatter" of 2.13 and 2.19; the dependency direction (`core` ← `trace` ← `web`) is respected.

### BFS-R1: CSV events carry both locations

**File**: `packages/ingest/src/csv.ts` (~line 199)

```ts
...(cte === 'receive'
  ? { fromLocationId: other.value.id, toLocationId: at.value.id }
  : { toLocationId: other.value.id, fromLocationId: at.value.id }),
```

The event id hash does not include location fields, so ids stay as pinned in `bfc-core-audit.preservation.test.ts`. Every other field is untouched (3.1).

### BFS-R2: Tile label

**File**: `apps/web/components/seance/Panels.tsx:33`: `label: 'Pounds at stores in lot-level scope'`. Value and testid `count-pounds` unchanged. At 1440 px the tile fits one line; at the 2-column mobile grid it wraps inside its cell (the cell has no fixed height).

### BFS-R3: Block 7 and the golden patch

**File**: `packages/seed/src/generate.ts`, `Generator.harvest`:

```ts
const block = this.rng.int(1, 12);             // always draw: the RNG stream must not shift (2.5, 3.4)
...
field_name: tlc === SCENARIO_TLC ? 'Block 7' : `Block ${block}`,
```

`SCENARIO_TLC` is declared at the top of the same file (line 8). The draw order inside the object literal stays: `harvest_date`, `field_name`, `ref_doc_type`, `ref_doc_number` do not use the RNG before `field_name`, so hoisting the draw above the literal keeps the stream identical.

**Golden patch procedure (2.7, 2.8).** The protected hook blocks shell writes that touch `fixtures/golden/` and blocks `pnpm seed`. The procedure never writes there:

1. Make the generator change and run the seed and export unit tests. Expected: only `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` can fail, and the seed one is expected to pass because `scenario-0412.json` contains no field name (verify; if it passes, say so in the task report; the requirement names both as *expected* failures, not as required ones).
2. `WORK=$(mktemp -d)`; `mkdir -p $WORK/a/fixtures/golden $WORK/b/fixtures/golden` (outside the repo).
3. Write the **old** files into `$WORK/a/fixtures/golden/` from git, not from the working tree: `git show HEAD:fixtures/golden/scenario-0412.csv` and `git show HEAD:fixtures/golden/scenario-0412.json` (read-only commands, output redirected into `$WORK/a/...`; the redirect target is outside the protected path).
4. Write the **new** files into `$WORK/b/fixtures/golden/` with an inline script run from `packages/export` (so `@lotzero/seed`, `@lotzero/trace` and `./src` resolve), using the same pipeline as the two golden tests and the CLI: `node --import tsx --input-type=module -e "…"` that does `generateSeed(412)`, `buildGraph`, `trace(g, SCENARIO_TLC, 'both')`, `toCsv(buildRows(...))` for the CSV, and `JSON.stringify(scenarioSummary(ds, 412).value, null, 2) + '\n'` for the JSON (the CLI's exact serialization, `cli.ts:46`). The output paths come from `process.env.GOLDEN_OUT`. The script is passed inline and never saved in the repo.
5. `cd $WORK && git diff --no-index --no-prefix a/fixtures b/fixtures`. With `--no-prefix` git prints the paths as given, so the headers read `a/fixtures/golden/…` and `b/fixtures/golden/…`. Nothing is edited by hand; step 6 checks the result.
6. Check: `git apply --check` against a clean checkout of HEAD in a second temp worktree (`git worktree add $WORK/check HEAD`, never `git stash`), and confirm the diff touches only `scenario-0412.csv` line 2 (`Block 12` → `Block 7`) and, if it differs, the JSON. Remove the worktree.
7. Save the diff as `docs/kiro-evidence/25-golden-patch.diff` with a file write tool.

The task list names the two golden tests as expected golden failures until the orchestrator runs `git apply docs/kiro-evidence/25-golden-patch.diff` (2.8). Nobody edits, loosens or skips them.

### BFS-R4: Export headline

**Files**: `apps/web/components/seance/ExorcisePanel.tsx`, `apps/web/lib/ui/clock.ts`.

- Headline: `Six files generated in <formatDuration(serverMs)>` (themed term "Exorcised" stays beside "Exported" as in rule 3 of the haunted-ux steering: `<Term themed="Exorcised" plain="Six files generated" />`). When `serverMs` is `undefined` (server reported nothing), the headline is "Six files generated" with no number; no value is invented (3.8).
- `ClockState` gains `exportMs?: number`, the time from the click to the last file, measured in `exorcise()` with `performance.now()` around the `Promise.all`; `freezeClock(serverMs, exportMs)`.
- Second line: `Since the FDA request arrived: <formatDuration(elapsedMs(clock))>. From your click to the last file: <formatDuration(exportMs)>.` Both are labelled; neither is a headline. The existing sentence "Measured in this browser from request to the last file. Server generation: …" is replaced because it labelled the wrong span.
- "Slowest file" semantics are kept: the six files are made in parallel, so the slowest `X-Generation-Ms` bounds the generation; the line says "slowest file" in a `title`/helper phrase ("the slowest of the six").

### BFS-R5: Scroll and fit

**Scroll.** New pure `apps/web/lib/ui/viewport.ts`:

```ts
/** true when the heading's top is above the viewport or below its upper half */
export function detailNeedsScroll(headingTop: number, viewportHeight: number): boolean;  // top < 0 || top > viewportHeight / 2
```

`Workspace.select` replaces the `!wide` branch: after `setSelectedId`, `requestAnimationFrame` (twice, so the detail has rendered its new heading) → read `document.getElementById('detail-title')`; if `detailNeedsScroll(rect.top, innerHeight)`, `scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })`, with `reduced` from `useReducedMotion()` in the component. The heading gets `scroll-mt-4` (two `<h2 id="detail-title">` in `NodeDetail`, `Panels.tsx:324,338`). Selecting a node whose detail is already in the upper half does nothing (3.6). The `wide` dependency is removed from the callback.

**Fit.** New pure helper in `apps/web/lib/ui/graph.ts`:

```ts
export interface GroupView { zoom: number; centerX: number; centerY: number }
/** Viewport for a just-opened store group: the zoom never goes below minZoom; if the group's store column plus its node
 *  fits the frame at that zoom the bounds are centred, otherwise the group node (and its Collapse control) is centred
 *  and the remaining stores are reached by panning. */
export function groupView(graph: DisplayGraph, dcId: string, frame: { w: number; h: number }, minZoom: number, nodeSize: { w: number; h: number }): GroupView | null;
```

It reads the display group node (`id = groupId(dcId)`) and the store display nodes whose `node.parentId === dcId`. `FitOnChange` gets an optional `focus: { dcId: string; nonce: number } | null` prop (`nonce` makes the same group refit after Collapse then Show). `Workspace.toggleGroup` and `select` (for a store) set `focus` when a group opens and clear it when it closes. In `FitOnChange`, when `focus` is set, the effect calls `setCenter(view.centerX, view.centerY, { zoom: view.zoom, duration: 0 })` instead of `fitView`; when it is `null` the existing `fitView` path is unchanged. The frame size comes from the existing `frame` state (`SupplyMap.tsx`'s ResizeObserver). The map pane keeps `h-[640px]` when anything is expanded: with the zoom floor at 0.6, a column of 33 stores at `STORE_ROW_H` 84 px is about 1,660 px tall at 0.6, which cannot fit in any pane that leaves room for the page, so the design accepts panning for the far stores and guarantees the Collapse control and the group's first rows are visible (2.12). A multi-column store layout would remove the pan, but it changes `buildDisplayGraph` and its tests and is not chosen.

### BFS-R6: Copy

- **Pounds.** `gaps.ts:162` and `run.ts:254` use `formatLb`. In `run.ts` the notes become "Lot-level recall: 2,544 lb at … stores; SKU-level recall (±3 days): 76,704 lb at …". `tracerTemplate` (`agents.ts:128`) uses `formatLb` for the mass-balance sentence.
- **Ids.** `gaps.ts` gets a private `describe(e)`: `"<Receiving|Shipping|Transformation|…> of <product name or TLC> at <location> on <formatDay(e.eventTime)>"`, using the product name from `g.lots` (`productName`) and the CTE label table already in the glossary. The `missing_kde`, `missing_cte` and `mass_balance` messages use it, with the id removed. `missing_cte` keeps `Cooler X received TLC-…, but no cool record for it at X exists.` (period added). `DataGap.eventId` still carries the id, so the UI shows it in a detail line (`<span className="mono text-xs text-muted">Record {eventId}</span>` under the message in `GapGroups`) rather than in the sentence (2.14). `agents.ts:128` writes "the transformation at <location> (2,544 lb out of 1,640 lb in)" and `massBalanceFlags` keeps `eventId` in the facts object for grounding.
- **Period.** `gaps.ts` ends the `missing_cte` message with a period. `Panels.tsx` also normalises: `const endSentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`)`, applied to the message that precedes the "Add the cooling record" link.
- **About and Intake.** `about/page.tsx` step I body gains "A chat message with a photo of a batch card is read by a vision model and confirmed field by field." and the list becomes four; the heading "From four formats" stays. `Intake.tsx:481`: "Add an X12 856 advance ship notice, a CSV receiving log, a faxed certificate or a chat message with a photo." The two existing e2e assertions on these strings are updated (see Testing).
- **Code-name fallback.** `skuNames` is built from the trace lots first (`TraceLot` carries `sku` and `productName`), then the lot list. In `ScopeBars`, names are used only when every code resolves; otherwise the sentence reads "every lot of the affected products". The fallback `${c} products` is deleted.

### BFS-R7: Timings and percentage

- **Labels.** `run.ts:203`: `"<n> lots, <m> locations; the Tracer's own engine call took <ms>, cold or warm"`. `Workspace.tsx:216`: `Page trace request: <x> on the server · all N tiers marked` (the phrase "all N tiers marked" is kept because `spreadDone` in `e2e/helpers.ts` matches it). `tracerTemplate` says "traced by the engine in X ms (the Tracer's own engine call)". The per-step chip in `GhostCrewPanel.tsx:188` becomes `· <n> ms tool call`.
- **Percentage.** `Panels.tsx:86,118`, `run.ts:250,255` use `formatShrinkPct`. The Auditor note reads "so the lot-level recall is 96.2% fewer pounds."
- README and `docs/*.md` are not edited (2.18).

### BFS-R8: No scope or holds request for an unknown lot

**File**: `apps/web/components/seance/Workspace.tsx`.

```ts
const trace = useApi(traceKey, () => getTrace(tlc, getSession()));
const afterTrace = trace.status === 'ok' ? traceKey : null;      // key is null until the trace for THIS key succeeded
const scope = useApi(afterTrace, () => getScope(tlc, getSession()));
const holds = useApi(afterTrace, () => getHoldLists(tlc, getSession()));
```

`useApi` already returns `{ status: 'loading' }` for a `null` key and never fetches. For a 404 or any trace error the two stay in `loading`; their panels already render under `t && …` or show "unavailable" only on `error`, so nothing new renders for an unknown lot. Alternatives rejected: swallowing the 404 in `api.ts` (the request and the browser console error still happen); a pre-check against the `lots` list (it can disagree with the merged session). **Trade-off**: scope and holds start one round trip after the trace instead of beside it (the trace takes ms on the server). `traceLoaded` in `e2e/helpers.ts` waits only on `count-lots`, so any e2e that reads `count-pounds` right after must wait for it with `toHaveText` (auto-retry); the three that do are listed in Testing. No `app/api/**` change is needed.

### BFS-R9: Category leads

**File**: `packages/radar/src/category.ts` (new, pure; no fetch, no cache, no fixtures), exported from `index.ts` and as the subpath `"./category": "./src/category.ts"` in `packages/radar/package.json`, so `Radar.tsx` (a client component) imports it without bundling the fetch and snapshot code.

```ts
export interface CategoryLead {
  report: RadarReport;
  /** the commodity word that matched, singular, lower case: "romaine", "lettuce", "carrot", "salad kit" */
  commodity: string;
}

/** Commodities of the dataset: name tokens minus pack words, singularised, plus "salad kit" for any product named "... kit". */
export function commoditiesOf(products: readonly Pick<Product, 'name'>[]): string[];

/**
 * Reports (usually `RadarResponse.others`) whose productDescription names one of the commodities of `products`.
 * Case-insensitive, whole words, plural-aware ("carrot" matches "carrots"). Pure; no I/O; input order kept.
 */
export function categoryLeads(reports: readonly RadarReport[], products: readonly Pick<Product, 'name'>[]): CategoryLead[];
```

- Commodity vocabulary: tokenise product names (lower case, letters only), drop `GENERIC` pack words (`whole head oz lb lbs each case` as in `match.ts`) and descriptors (`shredded caesar garden green leaf kit`), singularise a trailing `s`. From the seed: `romaine`, `lettuce`, `carrot`; any name ending in "kit" adds `salad kit` and `salad`. A commodity matches with `\b<commodity>s?\b`.
- It takes `others` only, so a report already shown as a supplier match is never duplicated (`isBugCondition_R9`: "not shown anywhere"). `matchReports`, the 0.6 threshold and `matches` are untouched (3.10).
- If several commodities match, the first in vocabulary order is named.

**UI**: `Radar.tsx` calls `getLots(getSession())` through `useApi` (`LotSummary` gives `productName`/`sku`; session lots included), builds the products as `{ name: productName }` distinct, and computes `categoryLeads(radar.data.others, products)`. A new section after "Possible matches" and before "Sample data":

```
<h2>Category leads <span>(n)</span></h2>
<p>Category lead — not a supplier match. The report names a food you carry (romaine), not one of your trading partners.</p>
```

Each item shows firm, product, `Category lead — not a supplier match: <commodity>`, recall number, class, date; no "Trace this lot" link and no candidate lots, because there is no supplier link to follow. The section and the source label ("Live" / "Cached") sit under the same fetched-at line, so cached data stays labelled (2.22). If `getLots` fails the section is omitted and the page works as before.

### BFS-R10: One Herald draft per location

**Files**: `apps/web/lib/crew/agents.ts`, `apps/web/lib/crew/run.ts`, `apps/web/components/crew/GhostCrewPanel.tsx`.

```ts
export const HeraldDraft = z.object({
  locationId: z.string(), name: z.string(), type: z.enum(['dc', 'store']),
  subject: z.string(), body: z.string(),
  lines: z.array(z.object({ tlc: z.string(), product: z.string(), quantity: z.number(), uom: z.string(), lb: z.number().nullable() })),
  sent: z.literal(false),
});
export function heraldDrafts(facts: HeraldFacts, lists: readonly HoldList[], cover: string): HeraldDraft[];
```

- **Data.** In `investigate`, after the Tracer result, `runHerald` calls `holdLists(trace, ds)` from `@lotzero/export` with the `TraceSummary` (its `lots` and `locations` are the `Pick<TraceResult,'lots'|'locations'>` that `holdLists` takes) and the dataset `ds` the run already holds. This is the same pure function the MCP `hold_lists` tool wraps. The tool itself returns only a preview (name, type, line count) and Herald has no tools (`AGENT_TOOLS.Herald = []`, GC-1), so Herald does not call it. The orchestrator makes the call; no model sees a tool.
- **Who writes what.** Code writes everything specific to a location: the `To:` line, the lot lines "- TLC-… — Caesar Kit 12 oz — 16 CA (160 lb)" (pounds through `formatLb`, "pounds not recorded" when `lb` is null) and the footer. The model (when configured) writes only one shared cover note, with a prompt that forbids lots, quantities and locations ("a list of your lots follows this note"). `modelTextProblem` and `heraldViolation` still apply, plus a new `coverViolation(text, facts)` that rejects a cover containing any TLC from the facts or a digit sequence followed by a unit. A rejected cover falls back to the template cover, labelled as today (`templated`). One model turn per investigation, as now (3.8 caps unchanged).
- **Draft per location.** One `HeraldDraft` per `HoldList` with `lines.length > 0`, in `holdLists` order (DCs first, then stores by name). Locations with no lines are counted, not drafted. Subject: `Draft hold request for <name>: <n> lot(s)`. Body ends with `DRAFT_FOOTER` ("Draft — review before sending."), which makes "not sent" part of the text itself (2.25).
- **Events.** `agent_end.summary` carries `{ status, drafts: HeraldDraft[], skippedLocations: number, factsUsed }` (the summary is a free record, so `packages/core` is unchanged). One `text` event per draft carries `Subject: …\n\n<body>` so a client that ignores `summary` still sees the drafts. `groundedness` runs over every draft text.
- **UI.** `GhostCrewPanel` parses `summary.drafts` with `HeraldDraft.array().safeParse`. If it parses, Herald shows "Drafts for <n> locations — not sent" with one `<details>` per location (summary: name and type, "n lots"), each holding the existing `DraftBox` (copy button included). If it does not parse (old server, bad data) it falls back to the single `view.text` box as today.
- **No send.** No tool, route or button sends anything (3.11); `sent: z.literal(false)` documents it in the type.

## Testing Strategy

### Validation Approach

Unit tests (Vitest) come first: each bug has a failing counterexample test on F, a fix check, and a preservation check. Browser-visible findings (R2, R4, R5, R6 copy, R7 labels, R8, R9, R10) get Playwright tests in `apps/web/e2e/`. Property tests (`*.pbt.test.ts`, fast-check) cover the pure functions that take arbitrary input (R6 formatters, R7 percentage, R9 leads). Test names cite the BFS id and clause.

### Exploratory Bug Condition Checking

**Goal**: show the failure on the unfixed code before each fix.

**Test Cases**:
1. **R1**: map `samples/receiving_log_synthetic.csv` with the real mapper and assert every receive has `toLocationId`; assert `dataGaps` has no message with `ship_to` (will fail on F: 6 gaps).
2. **R3**: `generateSeed(412)` harvest of TLC-ROM-0412 has `field_name === 'Block 7'` (will fail: `Block 12`).
3. **R6**: `dataGaps` messages for a transform of 1,734 lb from 1,640 lb contain `1,734 lb` and no `evt-`/`ev-` (will fail).
4. **R7**: `formatShrinkPct(96.19)` equals `96.2%` and the Panels and run.ts outputs for one `ScopeResult` carry the same string (will fail: "96%" vs "96.2%").
5. **R8**: Playwright records requests for `/seance?tlc=TLC-NOPE-9999` and expects none to `/api/scope` or `/api/export/holds` (will fail: two 404s).
6. **R9**: `categoryLeads` of a "Romaine hearts, 6 ct" fixture report returns one lead (will fail: function absent).
7. **R10**: `heraldDrafts` over the seed trace returns 30 drafts and no draft names another location's lot (will fail: one notice).

**Expected Counterexamples**: the cases named in `requirements.md` ("Concrete counterexamples").

### Fix Checking

```
FOR ALL input WHERE isBugCondition_Rn(input) DO
  result := F'(input)
  ASSERT expectedBehavior_Rn(result)
END FOR
```

### Preservation Checking

```
FOR ALL input WHERE NOT isBugCondition_Rn(input) DO
  ASSERT F(input) = F'(input)
END FOR
```

**Testing Approach**: property-based tests for the pure functions; the existing suites (`pnpm test`, `pnpm test:pbt`, `pnpm test:e2e`) are the regression net. Preservation baselines are taken on the unfixed code first.

### Unit Tests

Per finding, in the package that owns the code:

- **R1** `packages/ingest/src/csv.test.ts`: a receive has `toLocationId === locationId`; a ship has `fromLocationId === locationId`; counterpart fields and ids unchanged (the pinned ids in `bfc-core-audit.preservation.test.ts` still pass). `packages/trace/src/gaps.test.ts`: seed + sample CSV gives no `ship_to`/`ship_from` message, `missing_kde` = 1 (the TLC-GDK-0999 `tlc_source`), `missing_ship` = seed + 6; seed alone returns today's gaps; a ship with genuinely no `toLocationId` is still reported. Regression for 2.3: map the sample CSV and assert `edgeIdOfEvent` (exported from `Panels.tsx`) gives an edge id for every event, and the trace of the scenario lists a CSV provenance entry on the edges into Lantern Market #07, #19 and #23.
- **R2** `apps/web/components/seance/Panels.test.tsx` is not assumed to exist; the label is asserted in the e2e below and `scope.test.ts` is unchanged (3.3).
- **R3** `packages/seed/src/seed.test.ts`: the TLC-ROM-0412 harvest has `Block 7`; every other harvest `field_name` matches `/^Block (\d|1[0-2])$/`; a snapshot hash of the whole dataset with that one value masked equals the hash before the fix (computed on F first and stored as a literal), which proves the RNG stream did not shift (3.4). `packages/export/src/*.test.ts`: the FDA CSV after the fax sample has `Block 7` and no `Block 12` in column 15.
- **R4** `apps/web/lib/ui/clock.test.ts`: `freezeClock(216, 1840)` stores both; a pure `exportHeadline(serverMs)` returns "Six files generated in 216 ms" and, for `undefined`, "Six files generated".
- **R5** `apps/web/lib/ui/viewport.test.ts`: `detailNeedsScroll` at top −10, 0, 450, 451 and 713 for height 900. `apps/web/lib/ui/graph.test.ts`: `groupView` returns zoom ≥ 0.6, centres the bounds when they fit, centres the group node when they do not, and returns `null` for an unknown DC.
- **R6** `packages/trace/src/text.test.ts`: `formatLb` for 0, 99.95, 100, 999, 1,734, 76,704 and a property test that for every n ≥ 1000 the output matches `/^\d{1,3}(,\d{3})+ lb$/`. `gaps.test.ts`: no message contains `/\bevt?-[\w-]+/`; `missing_cte` ends with a period; `DataGap.eventId` is still set. `agents.test.ts`: the mass-balance sentence has no id and uses separators. `skuNames` fallback: a pure `scopeProductPhrase(skus, names)` returns "lot of the affected products" when any code is unknown, and never contains `" products"` after a 3-letter code.
- **R7** `text.test.ts`: `formatShrinkPct(96.04)` = "96.0%", `(96.15)` = "96.2%", `(0)` = "0.0%", `(100)` = "100.0%"; property: output parses back within 0.05 of the input. `run.test.ts`: the Auditor note contains `formatShrinkPct(75)` and the Tracer step summary contains "the Tracer's own engine call".
- **R8** `apps/web/lib/ui/hooks.test.ts` (new, with a stub fetch): `useApi(null, fn)` never calls `fn`. The workspace gating itself is covered by Playwright.
- **R9** `packages/radar/src/category.test.ts` (never calls the live API): matches "Romaine hearts" and "ROMAINE" (case), "carrots" for "Shredded carrot" (plural), "Caesar salad kit" for any product named "... Kit"; no match for "Peanut butter"; `[]` for empty reports and for empty products; a report with a company-only match is not returned because the input is `others`; input order is kept; the pure function does no I/O (the test file does not import `fetch` mocks). `index.test.ts` is unchanged and passes (3.10).
- **R10** `apps/web/lib/crew/agents.test.ts`: on the seed trace and dataset, `heraldDrafts(...)` returns one draft per `HoldList` with lines; each draft's `lines` deep-equal that list's `lines` projection; no draft body contains a TLC that is not in its own lines (cover excluded); every body ends with `DRAFT_FOOTER`; `lb: null` renders "pounds not recorded". `coverViolation` rejects a cover with a TLC or "12 CA". `run.test.ts`: the Herald `agent_end.summary.drafts` length equals the number of `holdLists` with lines; with a stub model the model prompt (`system`) is the cover-only prompt and the model output never reaches a quantity.

### Property-Based Tests

- `packages/trace/src/text.pbt.test.ts`: `formatLb` and `formatShrinkPct` (above).
- `packages/radar/src/category.pbt.test.ts`: for any reports and products, every returned lead's description contains its commodity as a whole word, the result is a sub-sequence of the input, and `categoryLeads(xs).length` ≤ `xs.length`.
- `packages/ingest/src/csv.pbt.test.ts` (extend): for any generated CSV and mapping, for every mapped event `locationId` is one of `fromLocationId`/`toLocationId` and the other is the counterpart, and the id equals the pre-fix id (preservation of 3.1).
- `apps/web/lib/crew/agents.pbt.test.ts`: for any trace and dataset from the existing arbitraries, the union of all draft lines equals the union of all `holdLists` lines, and a location with no lines has no draft.

### Integration Tests

Playwright in `apps/web/e2e/` (new file `rescore.spec.ts`, plus updates):

- **R2 / R6** `rescore.spec.ts`: with the three samples added through the intake page, `count-pounds` has the label "Pounds at stores in lot-level scope"; the Data gaps list contains no text matching `/\bev(t)?-/` and no "ship_to"; the cooling-record item reads "… exists. Add the cooling record" (period before the link); `/about` shows four formats in step I; the Intake subtitle contains "chat". After "Back to the trace" from intake the scope paragraph never contains "CSK products".
- **R1** `rescore.spec.ts`: after the CSV is confirmed, the trace table rows for Lantern Market #07, #19 and #23 each show a CSV source chip.
- **R4** `rescore.spec.ts`: after Generate FDA export, the headline matches `/^Six files generated in \d/`, the page text has "Since the FDA request arrived" and "From your click to the last file", and does not contain "Exported in".
- **R5** `rescore.spec.ts` at 1440×900: click a map node; `page.evaluate` shows the `#detail-title` rect top within [0, 450] after the scroll settles; with `reducedMotion: 'reduce'` the scroll is instant (`window.scrollY` is final on the next frame). Click "Show 24 stores"; the "Collapse stores" button's bounding box lies inside the map pane's bounding box; zoom reported by the existing `data-fit-zoom` (or the viewport transform) is ≥ 0.6.
- **R7** `rescore.spec.ts`: the scope hero text equals the Auditor-note percentage after a crew run (same `formatShrinkPct`); the Tracer step and the header each carry their label text.
- **R8** `rescore.spec.ts`: `page.on('request')` and `page.on('console')` for `/seance?tlc=TLC-NOPE-9999`: zero requests to `/api/scope` or `/api/export/holds`, zero console errors from them, and `trace-not-found` visible. Preservation: the scenario lot still requests both and `count-pounds` fills in.
- **R9** `rescore.spec.ts` on `/seance/radar` with `page.route('**/api/radar', …)` returning a fixture response whose `others` has a "Romaine hearts" report: a "Category lead — not a supplier match" section lists it; the "Possible matches (0)" heading still reads 0. No live openFDA call is made.
- **R10** `rescore.spec.ts`: run the Ghost Crew without a model key (template path); the Herald block shows "Drafts for N locations — not sent"; open one location's `<details>` and assert it lists only that location's lots; each draft shows "Draft — review before sending."
- **Existing e2e** that need new expectations: strings "Exported in" (`design-review.spec.ts`), "Pounds in lot-level scope", "Traced in", and any `96%` assertion are updated to the new text; `a11y.spec.ts` runs on the new Category lead and Herald sections in both themes.

### Tasks that name expected failures

Until the golden patch is applied by the orchestrator, `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` are expected golden failures (2.8); every other test must pass.
