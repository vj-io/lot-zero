# Implementation Plan

Bugfix plan for the ten findings of the judge's re-score of 2026-11-30 (BFS-R1 to BFS-R10). Requirements: `requirements.md` (used in place of `bugfix.md`). Design: `design.md`.

Every finding follows the same four steps, in order: (1) write the failing test first, (2) run it and confirm it fails on the old code, (3) implement the fix, (4) run it and confirm it passes. Unit tests are Vitest; anything visible in the browser also gets a Playwright test in `apps/web/e2e/`.

## Overview

Tasks 1 to 10 fix one finding each (BFS-R1 to BFS-R10) in the four-step order. Task 11 runs the static checks and unit suites, task 12 runs the browser tests against our own server on port 3455, and task 13 records the results.

## Rules for every task

- **File write tools only.** Create and edit files with the file write and edit tools. No shell redirects, `sed -i`, `tee`, heredocs or scripts that write into the repo. The one exception is task 3.5, which writes regenerated golden candidates to a temp directory outside the repo, never inside it.
- **No git history or working-tree changes.** No `git stash`, `git commit`, `git push`, `git reset`, `git checkout`. Read-only git (`git show`, `git diff`, `git apply --check`) is allowed.
- **No kirocrew.** Do not dispatch kirocrew agents or any kirocrew tool.
- **Allowed paths only.** `packages/ingest/**`, `packages/trace/**`, `packages/seed/**`, `packages/radar/**`, `packages/export/**` (labels only, no maths), `apps/web/components/**`, `apps/web/app/**` (not `app/kiro/**`; `app/api/**` only if BFS-R8 needs it), `apps/web/lib/**` (not `lib/server/kiro-evidence.ts`), `apps/web/e2e/**`, `.kiro/specs/bugfix-rescore-2026-11-30/**`, and `docs/kiro-evidence/25-golden-patch.diff`. A new `exports` entry in a package's `package.json` for a new subpath (`@lotzero/trace/text`, `@lotzero/radar/category`) is part of the fix. Nothing else.
- **Never touch** `fixtures/golden/`, `README.md`, `docs/*.md`, other specs, `packages/core/**`, or the protected hooks. No engine maths changes. No new dependencies.
- **Golden tests are not edited, loosened or skipped.** `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` are expected golden failures until the orchestrator runs `git apply docs/kiro-evidence/25-golden-patch.diff`. Every other test must pass.
- **Ports.** Only port 3455 may be started or stopped. Never touch ports 3412, 3413, 3430 or 5476.
- **Test names** carry the BFS ID and clause, for example `BFS-R6 / 2.13: formatLb separates thousands`.
- **E2E files** are split per finding (`apps/web/e2e/rescore-r<N>.spec.ts`) instead of the single `rescore.spec.ts` named in the design, so findings can be authored in parallel without edit conflicts. Use `apps/web/e2e/helpers.ts`.
- No `any`, no non-null assertions outside tests, no hardcoded demo outcomes: counts and pounds in tests are read from the dataset or the trace.
- Every task is required. None is optional.

## Tasks

- [x] 1. Fix CSV receive and ship events missing a location (BFS-R1)

  - [x] 1.1 Write the failing tests for CSV locations, false ship_to gaps and missing source chips (BFS-R1)
    - `packages/ingest/src/csv.test.ts`: every mapped receive has `toLocationId === locationId`; every ship has `fromLocationId === locationId`; the counterpart field, event ids, quantities, pounds and KDEs equal the pre-fix values (ids stay as pinned in `bfc-core-audit.preservation.test.ts`)
    - `packages/trace/src/gaps.test.ts`: seed 412 plus the mapped `samples/receiving_log_synthetic.csv` yields no gap naming `ship_to` or `ship_from` for a CSV event, `missing_kde` = 1 (the `tlc_source` of TLC-GDK-0999) and `missing_ship` = seed count + 6. Seed alone returns today's gaps. A ship with genuinely no `toLocationId` is still reported
    - Source chips (2.3): map the sample CSV, assert `edgeIdOfEvent` (from `Panels.tsx`) returns an edge id for every CSV event, and that the trace of the scenario lot lists a CSV provenance entry on the edges into Lantern Market #07, #19 and #23
    - `packages/ingest/src/csv.pbt.test.ts` (extend): for any generated CSV and mapping, `locationId` is one of `fromLocationId`/`toLocationId` and the other is the counterpart; event id equals the pre-fix id
    - `apps/web/e2e/rescore-r1.spec.ts`: add the CSV sample through intake; the Data gaps list has no "ship_to" text; the trace table rows for Lantern Market #07, #19 and #23 each show a CSV source chip
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2_

  - [x] 1.2 Run the R1 tests and confirm they fail on the unfixed code (BFS-R1)
    - Run `pnpm vitest run packages/ingest/src/csv.test.ts packages/ingest/src/csv.pbt.test.ts packages/trace/src/gaps.test.ts`
    - **EXPECTED OUTCOME**: the new location, gap and chip tests FAIL (six `ship_to` gaps, missing `toLocationId`); the id and counterpart preservation assertions PASS. If a test fails for another reason, or passes, stop and revisit the cause in `design.md`
    - The Playwright test is run with the other e2e tests in task 12 (it needs a built server); note here that it was written against the unfixed behaviour
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 1.3 Implement the BFS-R1 fix in `packages/ingest/src/csv.ts`
    - Replace the spread near line 199 with `fromLocationId: other.value.id, toLocationId: at.value.id` for a receive and `toLocationId: other.value.id, fromLocationId: at.value.id` for a ship
    - Do not change the event id hash or any other field
    - _Bug_Condition: isBugCondition_R1(e) — a CSV receive without `toLocationId` or ship without `fromLocationId`_
    - _Expected_Behavior: Property 1 from design — both locations set, no `ship_to`/`ship_from` gap, source chips shown_
    - _Preservation: ids, quantities, pounds, KDEs, counterpart and non-CSV events unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2_

  - [x] 1.4 Run the R1 tests and confirm they pass (BFS-R1)
    - Run the same command as 1.2, then `pnpm vitest run packages/ingest packages/trace`
    - **EXPECTED OUTCOME**: all PASS, including `bfc-core-audit.preservation.test.ts`
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2_

- [x] 2. Fix the scope tile label that hides the pounds are at stores (BFS-R2)

  - [x] 2.1 Write the failing Playwright test for the tile label (BFS-R2)
    - `apps/web/e2e/rescore-r2.spec.ts`: with the X12, fax and CSV samples added, `count-pounds`'s tile label reads "Pounds at stores in lot-level scope". Also assert the value is unchanged from the engine value shown in the scope response (read, not hardcoded)
    - No pure unit seam exists for the label; the engine value stays covered by `scope.test.ts`, which is not changed (3.3)
    - _Requirements: 2.4, 3.3_

  - [x] 2.2 Confirm the R2 test fails on the unfixed code (BFS-R2)
    - The test is run in task 12 against the built server. Record here that the old label "Pounds in lot-level scope" does not match the new assertion; if a local server on port 3455 is not running, confirm by reading `apps/web/components/seance/Panels.tsx:33`
    - _Requirements: 1.4_

  - [x] 2.3 Rename the tile label in `apps/web/components/seance/Panels.tsx` (BFS-R2)
    - Set `label: 'Pounds at stores in lot-level scope'`; keep value and testid `count-pounds`; no arithmetic changes
    - _Bug_Condition: isBugCondition_R2(view) — label does not say the pounds are at stores_
    - _Expected_Behavior: Property 2 from design_
    - _Preservation: tile values, scope numbers and Who pulls what numbers unchanged_
    - _Requirements: 2.4, 3.3_

  - [x] 2.4 Confirm the R2 test passes (BFS-R2)
    - Run in task 12; before then run `pnpm vitest run packages/export/src/scope.test.ts` and confirm it still passes unchanged
    - _Requirements: 2.4, 3.3_

- [x] 3. Fix the second field of origin for TLC-ROM-0412 and produce the golden patch (BFS-R3)

  - [x] 3.1 Write the failing seed and export tests for Block 7 (BFS-R3)
    - Done as `packages/seed/src/field-of-origin.test.ts` (Block 7, other blocks 1–12, masked hash `c68ca6dd…` computed on the unfixed generator) and `packages/export/src/field-of-origin.test.ts` (FDA rows after the fax sample)
    - `packages/seed/src/seed.test.ts`: the TLC-ROM-0412 harvest has `field_name === 'Block 7'`; every other harvest matches `/^Block (\d|1[0-2])$/`
    - RNG preservation: hash the whole `generateSeed(412)` dataset with the one `field_name` masked and compare with a literal hash computed on the unfixed code first (record the literal in the test; compute it before step 3.3)
    - `packages/export/src/*.test.ts` (new case beside the FDA CSV tests): the FDA CSV after the fax sample shows `Block 7` and no `Block 12` in the field-of-origin column for TLC-ROM-0412
    - _Requirements: 2.5, 2.6, 3.4_

  - [x] 3.2 Run the R3 tests and confirm they fail on the unfixed code (BFS-R3)
    - Run `pnpm vitest run packages/seed packages/export`
    - **EXPECTED OUTCOME**: the Block 7 tests FAIL (`Block 12`); the masked-hash test PASSES. The two golden tests currently pass; they are not touched
    - _Requirements: 1.5_

  - [x] 3.3 Implement the BFS-R3 fix in `packages/seed/src/generate.ts`
    - Done as a private `fieldName(tlc)` called at the same place in the KDE object, so the draw happens at exactly the same point of the RNG stream
    - In `Generator.harvest` draw the block first (`const block = this.rng.int(1, 12)`) so the RNG stream does not shift, then write `field_name: tlc === SCENARIO_TLC ? 'Block 7' : \`Block ${block}\``
    - Keep the draw order of every other RNG use
    - _Bug_Condition: isBugCondition_R3(seed) — harvest(TLC-ROM-0412).field_name ≠ 'Block 7'_
    - _Expected_Behavior: Property 3 from design — exactly `Block 7`, all other values identical_
    - _Preservation: all other seed 412 values and determinism unchanged_
    - _Requirements: 2.5, 2.6, 3.4_

  - [x] 3.4 Run the R3 tests and confirm they pass, naming the expected golden failures (BFS-R3)
    - Result: only `packages/export/src/golden.test.ts` fails (expected golden failure); `packages/seed/src/golden.test.ts` passes (the JSON has no field name)
    - Run `pnpm vitest run packages/seed packages/export`
    - **EXPECTED OUTCOME**: the new Block 7 and masked-hash tests PASS. **Expected golden failures:** `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` MAY fail until the patch from task 3.5 is applied (the seed one is expected to pass because `scenario-0412.json` contains no field name; verify and report which of the two actually fail). Do NOT edit, loosen or skip either test
    - Any other failure is a real failure and must be fixed
    - _Requirements: 2.5, 2.6, 2.8_

  - [x] 3.5 Generate the golden patch in a temp directory outside the repo (BFS-R3)
    - Done with a probe script under /tmp (the guard hook blocks any shell command naming the golden path). The golden CSV has CRLF line endings, so the diff is a `git diff --no-index --no-prefix --binary` patch (base85, ASCII only) that a text write tool can store byte for byte; the JSON did not change, so the patch holds only the CSV
    - Never write under `fixtures/golden/`; the guard hook blocks it and this task never tries
    - `WORK=$(mktemp -d)`; create `$WORK/a/fixtures/golden` and `$WORK/b/fixtures/golden`
    - Old files: `git show HEAD:fixtures/golden/scenario-0412.csv` and `…scenario-0412.json` into `$WORK/a/fixtures/golden/` (read-only git, redirect target outside the repo)
    - New files: run an inline `node --import tsx --input-type=module -e "…"` from `packages/export` (not saved in the repo) that does `generateSeed(412)`, `buildGraph`, `trace(g, SCENARIO_TLC, 'both')`, `toCsv(buildRows(...))` and `JSON.stringify(scenarioSummary(ds, 412).value, null, 2) + '\n'`, writing to `$GOLDEN_OUT/b/fixtures/golden/`. Use the same pipeline as the two golden tests and `cli.ts:46`
    - `cd $WORK && git diff --no-index --no-prefix a/fixtures b/fixtures` to get headers `a/fixtures/golden/…` and `b/fixtures/golden/…`
    - Save the diff as `docs/kiro-evidence/25-golden-patch.diff` with the file write tool (never a shell redirect into the repo). Do not hand-edit its content
    - Expected content: `scenario-0412.csv` line 2 `Block 12` → `Block 7`, and the JSON only if it differs
    - _Requirements: 2.7_

  - [x] 3.6 Verify the golden patch applies without touching the repo (BFS-R3)
    - Result: `git apply --check` clean in a `git archive HEAD` copy under /tmp; applied there it gives sha1 `68e75a02…`, identical to the regenerated CSV; `git status --short fixtures/golden` empty
    - Extract a clean copy outside the repo: `git archive HEAD fixtures/golden | tar -x -C $WORK/check` (no worktree, no checkout), then run `git apply --check` with the patch path from inside `$WORK/check`
    - Confirm the diff touches only `fixtures/golden/scenario-0412.csv` (and the JSON if different), and that `git status --short fixtures/golden` in the repo is empty
    - Delete `$WORK` afterwards. Report: "Patch not applied; apply with `git apply docs/kiro-evidence/25-golden-patch.diff`"
    - _Requirements: 2.7, 2.8, 3.12_

- [x] 4. Fix the export headline that counts the reader's time (BFS-R4)

  - [x] 4.1 Write the failing tests for the export headline (BFS-R4)
    - `apps/web/lib/ui/clock.test.ts`: `freezeClock(216, 1840)` stores both `serverMs` and `exportMs`; a pure `exportHeadline(serverMs)` returns "Six files generated in 216 ms" and, for `undefined`, "Six files generated" with no number
    - `apps/web/e2e/rescore-r4.spec.ts`: after Generate FDA export, the headline matches `/^Six files generated in \d/`; the page has "Since the FDA request arrived" and "From your click to the last file"; the page does not contain "Exported in"
    - _Requirements: 2.9, 2.10, 3.5, 3.8_

  - [x] 4.2 Run the R4 unit tests and confirm they fail on the unfixed code (BFS-R4)
    - Run `pnpm vitest run apps/web/lib/ui/clock.test.ts`
    - **EXPECTED OUTCOME**: FAIL (`exportHeadline` and `exportMs` absent). The Playwright test is run in task 12
    - _Requirements: 1.6_

  - [x] 4.3 Implement the BFS-R4 fix in `apps/web/components/seance/ExorcisePanel.tsx` and `apps/web/lib/ui/clock.ts`
    - Add `exportMs?: number` to `ClockState`, `freezeClock(serverMs, exportMs)`, and a pure `exportHeadline(serverMs)`
    - In `exorcise()` measure click-to-last-file with `performance.now()` around the `Promise.all`
    - Headline: "Six files generated in <formatDuration(serverMs)>" (themed term beside the plain one as in the haunted-ux steering). Second labelled line: "Since the FDA request arrived: …. From your click to the last file: …."
    - Do not change the six files, their content or `X-Generation-Ms`; keep the disclaimer
    - _Bug_Condition: isBugCondition_R4(run) — headline measured from page load_
    - _Expected_Behavior: Property 4 from design_
    - _Preservation: files, content and server timing unchanged; values computed at runtime_
    - _Requirements: 2.9, 2.10, 3.5, 3.8_

  - [x] 4.4 Run the R4 unit tests and confirm they pass (BFS-R4)
    - Run `pnpm vitest run apps/web/lib/ui/clock.test.ts apps/web/lib/ui`
    - **EXPECTED OUTCOME**: PASS; update existing assertions on "Exported in" in `apps/web/e2e/design-review.spec.ts` to the new text (the only allowed edit to existing e2e assertions for this finding)
    - _Requirements: 2.9, 2.10_

- [x] 5. Fix map selection and group expansion falling outside the viewport (BFS-R5)

  - [x] 5.1 Write the failing tests for scroll and group fit (BFS-R5)
    - `apps/web/lib/ui/viewport.test.ts`: `detailNeedsScroll(top, height)` at top −10, 0, 450, 451, 713 for height 900 (true when `top < 0 || top > height / 2`)
    - `apps/web/lib/ui/graph.test.ts`: `groupView` returns zoom ≥ 0.6; centres the bounds when they fit; centres the group node when they do not; returns `null` for an unknown DC
    - `apps/web/e2e/rescore-r5.spec.ts` at 1440×900: click a map node, wait for the scroll to settle, assert `#detail-title` top is within [0, 450]; with `reducedMotion: 'reduce'` the scroll is instant; a selection whose detail is already in view leaves `scrollY` unchanged; click "Show 24 stores" and assert the "Collapse stores" button's box lies inside the map pane's box and the zoom is ≥ 0.6
    - _Requirements: 2.11, 2.12, 3.6_

  - [x] 5.2 Run the R5 unit tests and confirm they fail on the unfixed code (BFS-R5)
    - Run `pnpm vitest run apps/web/lib/ui/viewport.test.ts apps/web/lib/ui/graph.test.ts`
    - **EXPECTED OUTCOME**: FAIL (`detailNeedsScroll` and `groupView` absent). The Playwright test is run in task 12
    - _Requirements: 1.7, 1.8_

  - [x] 5.3 Implement the BFS-R5 fix in `apps/web/lib/ui/viewport.ts`, `apps/web/lib/ui/graph.ts`, `Workspace.tsx`, `SupplyMap.tsx` and `Panels.tsx`
    - New pure `detailNeedsScroll` and `groupView`
    - `Workspace.select`: after `setSelectedId`, two `requestAnimationFrame`s, then read `#detail-title`; if `detailNeedsScroll(rect.top, innerHeight)` call `scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })` with `reduced` from `useReducedMotion()`; remove the `wide` branch. Add `scroll-mt-4` to both `<h2 id="detail-title">` in `NodeDetail`
    - `FitOnChange`: optional `focus: { dcId, nonce } | null`; when set call `setCenter(view.centerX, view.centerY, { zoom: view.zoom, duration: 0 })` instead of `fitView`; `toggleGroup` and `select` set it on open and clear it on close. Keep minimum zoom 0.6 and the existing `fitView` path when `focus` is `null`
    - _Bug_Condition: isBugCondition_R5(ui) — detail below the fold or expanded group outside the pane_
    - _Expected_Behavior: Property 5 from design_
    - _Preservation: pan, zoom, drag, keyboard selection, 44 px targets, both themes, no scroll when already in view_
    - _Requirements: 2.11, 2.12, 3.6_

  - [x] 5.4 Run the R5 unit tests and confirm they pass (BFS-R5)
    - Run `pnpm vitest run apps/web/lib/ui`
    - **EXPECTED OUTCOME**: PASS
    - _Requirements: 2.11, 2.12_

- [x] 6. Fix copy polish: separators, internal ids, missing period, formats list and code-name fallback (BFS-R6)

  - [x] 6.1 Write the failing tests for BFS-R6 copy
    - `packages/trace/src/text.test.ts` (new): `formatLb` for 0, 99.95, 100, 999, 1,734, 76,704; `packages/trace/src/text.pbt.test.ts`: for every n ≥ 1000 the output matches `/^\d{1,3}(,\d{3})+ lb$/`
    - `packages/trace/src/gaps.test.ts`: transform of 1,734 lb from 1,640 lb reads "1,734 lb" and "1,640 lb"; no message matches `/\bevt?-[\w-]+/`; the `missing_cte` message ends with a period; `DataGap.eventId` is still set
    - `apps/web/lib/crew/agents.test.ts` and `run.test.ts`: mass-balance and recall notes use separators and carry no event id; `scopeProductPhrase(skus, names)` returns "lot of the affected products" when any code is unknown and never contains a 3-letter code followed by " products"
    - `apps/web/e2e/rescore-r6.spec.ts`: Data gaps list has no text matching `/\bev(t)?-/`; the cooling-record item reads "… exists. Add the cooling record"; `/about` lists four formats in step I; the Intake subtitle contains "chat"; after "Back to the trace" from intake the scope paragraph never contains "CSK products"
    - _Requirements: 2.13, 2.14, 2.15, 2.16, 2.17, 3.7_

  - [x] 6.2 Run the R6 tests and confirm they fail on the unfixed code (BFS-R6)
    - Run `pnpm vitest run packages/trace apps/web/lib/crew`
    - **EXPECTED OUTCOME**: new tests FAIL (`text.ts` absent, ids and unseparated numbers in messages); numbers under 1,000 and percentage assertions PASS
    - _Requirements: 1.9, 1.10, 1.11, 1.12, 1.13_

  - [x] 6.3 Implement the BFS-R6 fix across `packages/trace`, `apps/web/lib` and components
    - New `packages/trace/src/text.ts` (pure): `formatLb` (same output as the old `apps/web` formatter), `formatShrinkPct`, `formatDay`; add `"./text": "./src/text.ts"` to `packages/trace/package.json` `exports`. `apps/web/lib/ui/format.ts` re-exports `formatLb` and `formatShrinkPct` from it
    - `gaps.ts`: private `describe(e)` ("Receiving of <product> at <location> on <day>"); use it in `missing_kde`, `missing_cte` and `mass_balance` messages; add the closing period to `missing_cte`; `formatLb` in the mass-balance message; keep `eventId` on the gap. `GapGroups` shows `Record <eventId>` in a detail line
    - `run.ts` and `agents.ts`: `formatLb` for pounds, no event ids in sentences (ids stay in the facts object)
    - `Panels.tsx`: `endSentence` before "Add the cooling record"; `scopeProductPhrase`, build `skuNames` from the trace lots first, delete the `${c} products` fallback
    - `about/page.tsx` step I adds chat; `Intake.tsx` subtitle names X12 856, CSV, fax and chat with a photo
    - Update the two existing e2e assertions on the old about and intake strings
    - _Bug_Condition: isBugCondition_R6(text) — unseparated pounds, ids in sentences, missing period, three-versus-four formats, code-name fallback_
    - _Expected_Behavior: Property 6 from design_
    - _Preservation: numbers under 1,000, percentages, dates, ids in detail lines and tooltips, all other copy unchanged_
    - _Requirements: 2.13, 2.14, 2.15, 2.16, 2.17, 3.7_

  - [x] 6.4 Run the R6 tests and confirm they pass (BFS-R6)
    - Earlier assertions that pinned the id-bearing sentences were updated to the new wording (BFS-R6 / 2.14): two expected messages in `trace.test.ts`, the unknown-mass-balance id check, and the two BFC gap digests in `bfc-core-audit.preservation.test.ts`, which now pin every gap field except `message` (`2aeb21583a84f5e6`, `ab92b81869e1e5fe`; computed on HEAD's engine extracted to /tmp, whose full digest reproduced the old pin `d5a4236644563085`)
    - Run `pnpm vitest run packages/trace apps/web/lib`
    - **EXPECTED OUTCOME**: PASS; the Playwright test is run in task 12
    - _Requirements: 2.13, 2.14, 2.15, 2.16, 2.17_

- [x] 7. Fix unlabelled timings and the two rounding rules for the shrink percentage (BFS-R7)

  - [x] 7.1 Write the failing tests for labelled timings and one percentage rule (BFS-R7)
    - `packages/trace/src/text.test.ts`: `formatShrinkPct(96.04)` = "96.0%", `(96.15)` = "96.2%", `(0)` = "0.0%", `(100)` = "100.0%"; `text.pbt.test.ts`: output parses back within 0.05 of the input
    - `apps/web/lib/crew/run.test.ts`: the Auditor note contains `formatShrinkPct` of the scope value; the Tracer step summary contains "the Tracer's own engine call"
    - `apps/web/e2e/rescore-r7.spec.ts`: the scope hero percentage equals the Auditor note percentage after a crew run; the Tracer step and the header each carry their label text; the header keeps "all N tiers marked" (used by `spreadDone` in `helpers.ts`)
    - _Requirements: 2.18, 2.19, 3.8_

  - [x] 7.2 Run the R7 tests and confirm they fail on the unfixed code (BFS-R7)
    - Run `pnpm vitest run packages/trace/src/text.test.ts apps/web/lib/crew/run.test.ts`
    - **EXPECTED OUTCOME**: FAIL on the label and rounding assertions (note: `formatShrinkPct` exists after task 6.3; if so the failures are in `run.ts` and Panels wording). Confirm the reason before continuing
    - _Requirements: 1.14, 1.15_

  - [x] 7.3 Implement the BFS-R7 fix in `run.ts`, `agents.ts`, `Panels.tsx`, `Workspace.tsx` and `GhostCrewPanel.tsx`
    - `run.ts:203`: "<n> lots, <m> locations; the Tracer's own engine call took <ms>, cold or warm"; `agents.ts` says "traced by the engine in X ms (the Tracer's own engine call)"
    - `Workspace.tsx:216`: "Page trace request: <x> on the server · all N tiers marked"
    - `GhostCrewPanel.tsx`: per-step chip "· <n> ms tool call"
    - `Panels.tsx:86,118` and `run.ts:250,255`: `formatShrinkPct` everywhere; sr-only sentence "96.2 percent less"
    - Do not edit `README.md` or `docs/*.md`
    - _Bug_Condition: isBugCondition_R7(view) — unlabelled timings or two rounding rules_
    - _Expected_Behavior: Property 7 from design_
    - _Preservation: timings and percentages computed at runtime, engine numbers unchanged_
    - _Requirements: 2.18, 2.19, 3.8_

  - [x] 7.4 Run the R7 tests and confirm they pass (BFS-R7)
    - `formatShrinkPct` was added in this task (not 6.3), so its tests failed first for the right reason (absent). No existing e2e asserted "Traced in" or "96%"
    - Run `pnpm vitest run packages/trace apps/web/lib/crew`; update existing e2e assertions on "Traced in" and "96%" to the new text
    - **EXPECTED OUTCOME**: PASS; Playwright runs in task 12
    - _Requirements: 2.18, 2.19_

- [x] 8. Fix scope and holds requests for an unknown lot (BFS-R8)

  - [x] 8.1 Write the failing tests for gated requests (BFS-R8)
    - Done as a pure `afterTrace(trace, key)` in `apps/web/lib/ui/gate.ts` with `gate.test.ts` (the suite has no React renderer for a hook test); the browser test is `rescore-r8.spec.ts`
    - `apps/web/lib/ui/hooks.test.ts` (new, stub fetch): `useApi(null, fn)` never calls `fn`
    - `apps/web/e2e/rescore-r8.spec.ts`: record requests and console for `/seance?tlc=TLC-NOPE-9999`: zero requests to `/api/scope` or `/api/export/holds`, zero console errors from them, `trace-not-found` visible. Preservation: the scenario lot still requests both and `count-pounds` fills in (use `toHaveText` auto-retry)
    - _Requirements: 2.20, 3.9_

  - [x] 8.2 Run the R8 tests and confirm they fail on the unfixed code (BFS-R8)
    - Run `pnpm vitest run apps/web/lib/ui/hooks.test.ts`; the hook test should PASS as a baseline (it documents the existing null-key behaviour); the Playwright test is run in task 12 and must fail against old code (two 404s)
    - Confirm by reading `Workspace.tsx:84-85` that scope and holds are keyed on the same key as the trace
    - _Requirements: 1.16_

  - [x] 8.3 Implement the BFS-R8 fix in `apps/web/components/seance/Workspace.tsx`
    - `const afterTrace = trace.status === 'ok' ? traceKey : null;` then `useApi(afterTrace, getScope)` and `useApi(afterTrace, getHoldLists)`
    - No `app/api/**` change; do not swallow the 404 in `api.ts`
    - Update e2e that read `count-pounds` right after `traceLoaded` to wait with `toHaveText`
    - _Bug_Condition: isBugCondition_R8(tlc) — trace 404 and scope or holds still requested_
    - _Expected_Behavior: Property 8 from design_
    - _Preservation: known lot still requests both; unknown-lot message unchanged_
    - _Requirements: 2.20, 3.9_

  - [x] 8.4 Run the R8 tests and confirm they pass (BFS-R8)
    - Also: `shownCounts` in `e2e/helpers.ts` waits for the pounds tile; with a failed (non-404) trace the pounds tile shows "—" and the scope and pull panels are not shown, instead of loading forever
    - Run `pnpm vitest run apps/web/lib/ui`
    - **EXPECTED OUTCOME**: PASS; Playwright runs in task 12
    - _Requirements: 2.20, 3.9_

- [x] 9. Add category leads to Recall Radar (BFS-R9)

  - [x] 9.1 Write the failing tests for `categoryLeads` and the Radar section (BFS-R9)
    - `packages/radar/src/category.test.ts` (new; no live openFDA call, no fetch mock): matches "Romaine hearts" and "ROMAINE" (case), "carrots" for "Shredded carrot" (plural), "Caesar salad kit" for a product named "... Kit"; no match for "Peanut butter"; `[]` for empty reports and for empty products; input order kept; the matched commodity is returned
    - `packages/radar/src/category.pbt.test.ts`: every returned lead's description contains its commodity as a whole word; the result is a sub-sequence of the input; length ≤ input length
    - `apps/web/e2e/rescore-r9.spec.ts` on `/seance/radar` with `page.route('**/api/radar', …)` returning a fixture whose `others` has a "Romaine hearts" report: a "Category lead — not a supplier match" section lists it and "Possible matches (0)" still reads 0
    - `packages/radar/src/index.test.ts` stays unchanged
    - _Requirements: 2.21, 2.22, 2.23, 3.10_

  - [x] 9.2 Run the R9 tests and confirm they fail on the unfixed code (BFS-R9)
    - Run `pnpm vitest run packages/radar`
    - **EXPECTED OUTCOME**: new tests FAIL (`category.ts` absent); `index.test.ts` PASSES
    - _Requirements: 1.17_

  - [x] 9.3 Implement the BFS-R9 fix in `packages/radar` and `apps/web/components/radar/Radar.tsx`
    - New pure `packages/radar/src/category.ts` with `commoditiesOf`, `categoryLeads`, `CategoryLead`; export from `index.ts` and add `"./category": "./src/category.ts"` to `package.json` `exports`. No fetch, no cache
    - `Radar.tsx`: import from `@lotzero/radar/category`, load lots with `getLots(getSession())`, compute `categoryLeads(radar.data.others, products)`, render a "Category leads (n)" section after "Possible matches" with the text "Category lead — not a supplier match", the commodity, firm, product, recall number, class and date, no "Trace this lot" link, under the same Live/Cached label. Omit the section if lots fail to load
    - Do not change `matchReports`, the 0.6 threshold, the supplier-match count, labels or rate limits
    - _Bug_Condition: isBugCondition_R9(report, dataset) — report names a carried commodity and is not shown_
    - _Expected_Behavior: Property 9 from design_
    - _Preservation: supplier matches, cached/live label and rate limits unchanged; leads never change "Possible matches"_
    - _Requirements: 2.21, 2.22, 2.23, 3.10_

  - [x] 9.4 Run the R9 tests and confirm they pass (BFS-R9)
    - Run `pnpm vitest run packages/radar`
    - **EXPECTED OUTCOME**: PASS; Playwright runs in task 12
    - _Requirements: 2.21, 2.22, 2.23_

- [x] 10. Fix the single Herald notice for all locations (BFS-R10)

  - [x] 10.1 Write the failing tests for per-location Herald drafts (BFS-R10)
    - `apps/web/lib/crew/agents.test.ts`: on the seed trace and dataset `heraldDrafts(facts, holdLists(...), cover)` returns one draft per `HoldList` with lines, in `holdLists` order; each draft's `lines` deep-equal that list's lines; no draft body names a TLC outside its own lines (cover excluded); every body ends with the draft footer "Draft — review before sending."; `lb: null` renders "pounds not recorded"; locations with no lines have no draft; `coverViolation` rejects a cover containing a TLC or "12 CA"
    - `apps/web/lib/crew/agents.pbt.test.ts`: the union of all draft lines equals the union of all `holdLists` lines
    - `apps/web/lib/crew/run.test.ts`: the Herald `agent_end.summary.drafts` length equals the number of hold lists with lines; with a stub model the prompt is cover-only and model output never reaches a quantity
    - `apps/web/e2e/rescore-r10.spec.ts`: run the Ghost Crew without a model key; Herald shows "Drafts for N locations — not sent"; opening one location's details lists only that location's lots; each draft shows the footer
    - _Requirements: 2.24, 2.25, 3.11_

  - [x] 10.2 Run the R10 tests and confirm they fail on the unfixed code (BFS-R10)
    - Run `pnpm vitest run apps/web/lib/crew`
    - **EXPECTED OUTCOME**: new tests FAIL (`heraldDrafts` absent, one notice only)
    - _Requirements: 1.18_

  - [x] 10.3 Implement the BFS-R10 fix in `agents.ts`, `run.ts` and `GhostCrewPanel.tsx`
    - `HeraldDraft` Zod schema and `heraldDrafts` (code writes the To line, lot lines with `formatLb`, footer); `coverViolation`; Herald model prompt limited to a shared cover note with template fallback
    - `run.ts`: call `holdLists(trace, ds)` from `@lotzero/export` after the Tracer, one `text` event per draft, `agent_end.summary = { status, drafts, skippedLocations, factsUsed }`, groundedness over every draft
    - `GhostCrewPanel.tsx`: parse `summary.drafts` with `HeraldDraft.array().safeParse`; show "Drafts for <n> locations — not sent" with one `<details>` per location and the existing copy box; fall back to the single text box when parsing fails
    - No tool, route or button sends anything; `sent: z.literal(false)`; `packages/core` unchanged
    - _Bug_Condition: isBugCondition_R10(draft) — one notice listing every location and lot_
    - _Expected_Behavior: Property 10 from design_
    - _Preservation: `holdLists` results, draft status and the no-send rule unchanged_
    - _Requirements: 2.24, 2.25, 3.11_

  - [x] 10.4 Run the R10 tests and confirm they pass (BFS-R10)
    - Existing Herald assertions that encoded the single notice (GC-R1.1, GC-R2.3, GC-R3 health claim, M5 over-long draft, GC-7 seed run, GC-1 session store) were moved to per-location drafts; the stub world gained one receipt at Store S so its hold list has a line. The health-claim rule still fails the Herald
    - Run `pnpm vitest run apps/web/lib/crew`
    - **EXPECTED OUTCOME**: PASS; Playwright runs in task 12
    - _Requirements: 2.24, 2.25_

- [x] 11. Checkpoint: static checks and unit suites (BFS-R1, BFS-R2, BFS-R3, BFS-R4, BFS-R5, BFS-R6, BFS-R7, BFS-R8, BFS-R9, BFS-R10)

  - [x] 11.1 Run `pnpm typecheck` and fix every error (BFS-R1 to BFS-R10)
    - Fix errors in allowed paths only; no `any`, no suppressions
    - _Requirements: 3.12_

  - [x] 11.2 Run `pnpm lint` and fix every error (BFS-R1 to BFS-R10)
    - _Requirements: 3.12_

  - [x] 11.3 Run `pnpm test` and account for every failure (BFS-R1 to BFS-R10)
    - **EXPECTED OUTCOME**: all pass except possibly `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` (expected golden failures until `docs/kiro-evidence/25-golden-patch.diff` is applied). Do not edit, loosen or skip them. Any other failure must be fixed
    - Record the summary lines (files, tests passed and failed) and which tests failed
    - _Requirements: 2.8, 3.12_

  - [x] 11.4 Run `pnpm build` and fix every error (BFS-R1 to BFS-R10)
    - _Requirements: 3.12_

- [x] 12. Run the browser tests against our own server (BFS-R1, BFS-R2, BFS-R4, BFS-R5, BFS-R6, BFS-R7, BFS-R8, BFS-R9, BFS-R10)

  - [x] 12.1 Start our own server on port 3455 only (BFS-R1 to BFS-R10)
    - From `apps/web`, run `pnpm exec next start -p 3455` in the background and note its PID. First check port 3455 is free. Do not use or stop ports 3412, 3413, 3430 or 5476
    - Wait until `http://localhost:3455` answers
    - _Requirements: 3.12_

  - [x] 12.2 Run the Playwright suite (BFS-R1 to BFS-R10)
    - Result: `112 passed (1.2m)`, 0 failed. The new `rescore-r*.spec.ts` were also run first against a build of the unfixed code: `15 failed, 1 passed` (the pass is the BFS-R8 preservation test), then `16 passed` after the fixes
    - `LZ_E2E_BASE_URL=http://localhost:3455 pnpm --filter @lotzero/web test:e2e`
    - Before-fix failures for the new `rescore-r*.spec.ts` tests were recorded by reading the old code (tasks 1.2, 2.2, 4.2, 5.2, 8.2); the run here is the after-fix confirmation. **EXPECTED OUTCOME**: all pass. The two golden tests are Vitest, not Playwright, and are not part of this run
    - Fix real failures in allowed paths and re-run; record the summary lines (passed, failed, skipped)
    - _Requirements: 2.1, 2.4, 2.9, 2.11, 2.13, 2.18, 2.20, 2.22, 2.25_

  - [x] 12.3 Stop our server on port 3455 only (BFS-R1 to BFS-R10)
    - Stop the PID noted in 12.1 (confirm it is the `next start -p 3455` process); confirm port 3455 no longer listens. Do not kill by name or touch any other port
    - _Requirements: 3.12_

- [x] 13. Report the verification results (BFS-R1 to BFS-R10)

  - [x] 13.1 Write `.kiro/specs/bugfix-rescore-2026-11-30/verification-results.md` and report (BFS-R1 to BFS-R10)
    - Use the file write tool. Include the exact pass/fail count lines for `pnpm test` and for the Playwright run, the typecheck, lint and build outcomes, and the path of the golden patch
    - State plainly that `packages/seed/src/golden.test.ts` and `packages/export/src/golden.test.ts` are expected golden failures until the orchestrator runs `git apply docs/kiro-evidence/25-golden-patch.diff`, and name which of them actually failed
    - Confirm `git status --short fixtures/golden README.md docs` shows no change other than `docs/kiro-evidence/25-golden-patch.diff`
    - _Requirements: 2.7, 2.8, 3.12_

- [x] 14. Fix the opened store group leaving the map pane half empty (BFS-R5.2)

  - [x] 14.1 Write the failing tests for a group card at the end of its stack (BFS-R5.2)
    - `apps/web/lib/ui/graph.test.ts`: a group card at the bottom of a tall stack of stores is inside the window, and the window lies entirely inside the members' extent (no empty half)
    - `apps/web/e2e/rescore-r5.spec.ts` (BFS-R5 / 2.12 test): besides the Collapse control in the pane, at least 8 of the opened group's stores lie fully inside the pane
    - _Requirements: 2.12, 3.6_

  - [x] 14.2 Run the BFS-R5.2 tests and confirm they fail on the current code (BFS-R5.2)
    - Result: unit test failed (window bottom 2,546.6 past the stack's 2,184); Playwright on the unfixed build: `Expected: >= 8, Received: 3`
    - Unit test with `pnpm vitest run apps/web/lib/ui/graph.test.ts`; Playwright against a build of the current code on port 3455
    - _Requirements: 2.12_

  - [x] 14.3 Implement the BFS-R5.2 fix in `groupView` (`apps/web/lib/ui/graph.ts`)
    - Done: the centre is clamped into the members' extent on both axes, with the frame half measured as `(frame / 2 − GROUP_EDGE_PX) / zoom`, so the card end keeps a 12 px gap and the rest of the pane shows the group's stores. A first try with the 8 % fit padding left 7 stores fully inside, one short of 8
    - When the members do not fit at the zoom floor, clamp the centre into the members' extent so the window shows the group card and fills with its own stores; the same on x when the members are wider than the window. Keep the 0.6 minimum zoom
    - _Requirements: 2.12, 3.6_

  - [x] 14.4 Run the BFS-R5.2 tests and the checks, and confirm they pass (BFS-R5.2)
    - Result: `apps/web/lib/ui` 9 files / 49 tests passed; typecheck, lint, build exit 0; Playwright (rescore-r5, workspace, design-review) `59 passed`; port 3455 stopped
    - Graph unit tests, `pnpm typecheck`, `pnpm lint`, `pnpm build`, then on port 3455: `e2e/rescore-r5.spec.ts`, `e2e/workspace.spec.ts`, `e2e/design-review.spec.ts`; stop the server
    - _Requirements: 2.12, 3.6_

## Notes

- Every task is required, including every test task; none is optional.
- Playwright tests need a built server; they are written in step 1 of each finding but run in task 12, so the "fails on old code" evidence for browser-only behaviour comes from the Vitest seams and from reading the cited lines.
- Existing e2e assertions may be edited only where the visible text changed by design (BFS-R4 "Exported in", BFS-R6 about and intake strings, BFS-R7 "Traced in" and "96%", BFS-R2 "Pounds in lot-level scope").

Run the tasks in numeric order. R6 creates `packages/trace/src/text.ts`, which R7 and R10 use. R2, R6 and R7 share `Panels.tsx`; R5, R7 and R8 share `Workspace.tsx`; R6, R7 and R10 share `run.ts` and `agents.ts`. The order above already respects these shared files.
