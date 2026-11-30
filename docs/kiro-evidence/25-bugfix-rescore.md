# Kiro session 25 — bugfix spec from the judge's re-score of the live app (2026-11-30)

Kiro CLI 3.7.1, engine v3, default agent, headless (`--no-interactive --trust-workspace --trust-all-tools`). One session,
`sess_c2c46a07-43e5-489a-86cd-af4930381651`, run four times: run 25 with `--mode spec` (spec written, no code: see below),
then `--resume-id` runs 25b, 25c and 25d with `--mode default`. Raw transcript of all four runs:
`sessions/25-bugfix-rescore.jsonl.gz`. Spec: `.kiro/specs/bugfix-rescore-2026-11-30/` (`requirements.md`, `design.md`,
`tasks.md` with 14 tasks, `verification-results.md`, `.config.kiro`). Input: the judge's 10 findings from a re-score of
the live app at 20824e6, reproduced first on a production build of that commit (below).

Before Kiro, by hand (commit 8ebfad1): the `spec-drift-check` hook's `REQ` pattern accepts `BFS` (with a test case
`BFS-R3.2` passing and `XBFS-R1` blocked). Red before: the base script exits 2 on "BFS-R1 fix", the new one 0.

## Credits (from the `"type":"metadata"` lines)

| Run | `meteringUsage` | Turn duration | Outcome |
|---|---|---|---|
| 25 (`--mode spec`) | 54.35944512786068 credits | 976,245 ms | `success`, `end_turn`: spec written, implementation blocked |
| 25b (`--mode default`) | 122.77777119436156 credits | 2,403,313 ms | `success`, `end_turn`: tasks 1–13 done |
| 25c (`--mode default`) | 13.890027293864014 credits | 535,970 ms | `runError` NetworkUnreachableError (TRANSIENT) mid task 14 |
| 25d (`--mode default`) | 7.39173571840796 credits | 258,488 ms | `success`, `end_turn`: task 14 done |
| Total | 198.42 credits | | |

## Prompts (verbatim)

### Run 25

```text
Create and carry out a bugfix spec named `bugfix-rescore-2026-11-30` in `.kiro/specs/bugfix-rescore-2026-11-30/` (requirements.md, design.md, tasks.md). Requirement IDs use the prefix BFS: BFS-R1 to BFS-R10, one per finding below (sub-IDs like BFS-R5.2 are fine). Every task title in tasks.md must cite at least one BFS ID (the spec-drift-check hook blocks tasks without one). Order: for each finding, a failing test first (vitest unit test, and a Playwright test in apps/web/e2e/ for anything visible in the browser), run it and see it fail, then the fix, then see it pass.

The findings come from a judge's re-score of the live app; I reproduced each one on a production build of this exact commit at 1440x900 (results quoted).

BFS-R1 CSV sample false gaps. /seance/intake -> "CSV store receiving log" -> "Confirm mapping and add 6 rows" -> /seance: Data gaps shows "Missing key data element · 5" ("receive event evt-csv-b0b668881c561952 at Lantern Market #07 is missing ship_to"), and Lantern Market #07, #19, #23 rows in the trace table show no source chips while other stores show them. Root cause: packages/ingest/src/csv.ts (~line 199) sets only fromLocationId on a receive (only toLocationId on a ship); packages/trace/src/gaps.ts (~line 76) then flags ship_to missing. Fix in the ingest mapping: a receive's toLocationId is the receiving location (and a ship's fromLocationId the shipping location). Check that the source chip follows.

BFS-R2 Scope vs pull pounds. After adding the X12, fax and CSV samples: tile "Pounds in lot-level scope 2,968 lb" next to "Who pulls what: Northgate DC ... 3,429 lb". Scope counts stores only (packages/export/src/scope.ts: "stores that received any of them"). Fix: relabel the tile (apps/web/components/seance/Panels.tsx CountsStrip) so it says these are pounds at stores. Do not change any engine maths.

BFS-R3 Patient Zero has two fields of origin. The seed's harvest row for TLC-ROM-0412 says a random "Block N" (packages/seed/src/generate.ts ~line 306, `Block ${this.rng.int(1, 12)}`; it is Block 12 for seed 412), while the landing hero and samples/fax_coa_synthetic.txt say "Marrow Field, Block 7"; the FDA CSV exported after the fax shows both "Block 12" and "Block 7". Fix: pin TLC-ROM-0412's harvest field_name to "Block 7" in the seed, still drawing the same RNG value so every other generated value stays identical. This changes the golden output. You must NOT create, edit or overwrite anything under fixtures/golden/ (a hook blocks it). Instead write the regenerated golden files to a temporary directory outside the repo and save a unified diff that applies from the repo root with `git apply` (paths a/fixtures/golden/... and b/fixtures/golden/...) as docs/kiro-evidence/25-golden-patch.diff. The orchestrator applies that patch later. Until then the golden comparison tests (packages/seed/src/golden.test.ts, packages/export/src/golden.test.ts) are expected to fail: do not edit those tests, do not loosen them, do not work around them; just list them as expected golden failures.

BFS-R4 "Exported in 36.45 s" counts the reader's time: the clock starts at page load (apps/web/components/seance/ExorcisePanel.tsx ~line 86); my run showed "Exported in 3.72 s" with "Server generation: 216 ms". Fix: lead with "Six files generated in X s" (the server generation time), and show the time since the FDA request second, labelled as such.

BFS-R5 Map interactions out of view at 1440x900. Clicking a node: the Location detail heading lands at y=713 and its section runs to y=1505 with the page not scrolled, so the detail is below the fold; scroll the detail into view on selection (respect prefers-reduced-motion: no smooth scroll then). "Show 24 stores" leaves 14 of 33 nodes outside the map pane and "Collapse stores" outside the pane: fit the view after expanding (keep the 0.6 minimum zoom; pan if needed so the expanded group and its Collapse control are in view).

BFS-R6 Copy polish. (a) Raw numbers without thousands separators in gap and crew text: "produced 1734 lb from 1640 lb" (packages/trace/src/gaps.ts ~line 162) and "2544 lb ... 76704 lb" (apps/web/lib/crew/run.ts ~line 254). (b) Internal ids in user sentences ("ev-04243", "ev-04266", "evt-csv-..."): keep ids in details or tooltips, not in the sentence. (c) A missing period before "Add the cooling record" (gaps.ts ~line 121 and Panels.tsx ~line 533). (d) /about says "From four formats" but step I lists three: add chat (apps/web/app/about/page.tsx ~lines 13 and 40). (e) The Intake subtitle omits chat (apps/web/components/intake/Intake.tsx ~line 481). (f) The transient scope text "Compared with recalling every CSK products, GDK products and SRM products lot..." right after returning from intake (Panels.tsx ~line 77 fallback `${c} products`): never show the code-name fallback; show a plain wording until names are known.

BFS-R7 Timing and rounding. Ghost Crew Tracer step "engine 16.36 ms" (303.84 ms on a cold server) vs the header "Traced in 11 ms on the server": label what each one measures (for example the Tracer's own fresh engine call, cold or warm, versus the page's trace request). Do not edit README.md or docs/*.md. Percentages: the scope meter shows "96%" while the Auditor note shows "96.2%"; use one rounding rule for the shrink percentage everywhere it is shown.

BFS-R8 Unknown lot /seance?tlc=TLC-NOPE-9999: the UI is graceful, but the page still fires GET /api/scope (404) and GET /api/export/holds (404), with 3 console errors. Once the trace returns 404, skip the scope and hold requests (no 404s, no console errors for those).

BFS-R9 Recall Radar always shows "Possible matches (0)" live because the suppliers are synthetic. Add honest category leads: live openFDA reports whose product description mentions a commodity the dataset carries (romaine, lettuce, salad kit, carrots and the like, derived from the dataset's products), listed in their own section as "Category lead — not a supplier match", separate from supplier matches, with the existing labels intact. Keep the cached/live labelling and the rate limits. Put the matching in packages/radar as a pure function with unit tests on fixture reports; tests must not call the live openFDA API.

BFS-R10 The Herald draft is one notice to all 30 locations for all 6 lots. Build the draft per location from the hold lists (packages/export holdLists: each location's own lots and quantities), still labelled as a draft that is not sent. Lists stay copied by code from engine results, never written by a model.

Rules for this work:
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- Create and edit files only with your file write and replace tools. Never write or edit files through shell commands (no heredocs, no `cat >`, no `sed -i`, no python or node scripts that write source files); the workspace hooks only fire on your write tools. Shell commands are for running tests, builds and read-only checks.
- Never run `git stash` in any form (the stash stack is shared with other sessions). To see a test fail on old code, run it before you edit, or copy a file to a temporary directory outside the repo and copy it back. Do not commit, push, reset or check out branches.
- fixtures/golden/ must not be changed by you (see BFS-R3).
- Change only these paths: packages/ingest/**, packages/trace/**, packages/seed/**, packages/radar/**, packages/export/** (labels only, no maths), apps/web/components/**, apps/web/app/** (not app/kiro/**, and app/api/** only if BFS-R8 needs it), apps/web/lib/** (not lib/server/kiro-evidence.ts), apps/web/e2e/**, .kiro/specs/bugfix-rescore-2026-11-30/**, docs/kiro-evidence/25-golden-patch.diff. Do not edit README.md, docs/*.md, other specs' files, or anything else.
- Steering rules hold: red only means affected; touch targets at least 44 px; both themes (Haunted and Lights On); prefers-reduced-motion; honest labels — nothing may imply a model ran when it did not, and drafts are never presented as sent.
- Playwright: build with `pnpm build`, start your own server with `cd apps/web && pnpm exec next start -p 3455`, run with `LZ_E2E_BASE_URL=http://localhost:3455 pnpm --filter @lotzero/web test:e2e`, and stop that server when done. Never use ports 3412, 3413, 3430 or 5476.
- Before you finish: run `pnpm typecheck`, `pnpm lint`, `pnpm test` and the whole Playwright suite, and report the pass/fail count lines, naming exactly which failures are the expected golden ones from BFS-R3.
```

### Run 25b

```text
Requirements, design and tasks for bugfix-rescore-2026-11-30 are approved. This run is in the default mode, so you have your own file write and replace tools now. Implement every task in .kiro/specs/bugfix-rescore-2026-11-30/tasks.md, in order (failing test first and see it fail, then the fix, then see it pass), until all tasks are done.

- Try the spec task executor once for task 1. If it refuses again ("child is not ready"), do every task yourself, and mark each task and sub-task done in tasks.md with your replace tool as you finish it.
- Create and edit files only with your file write and replace tools, never through shell commands (no heredocs, no `cat >`, no `sed -i`, no python or node scripts that write files, also not inside the spec folder). The workspace hooks only fire on your write tools. Throwaway probe scripts may go under /tmp only.
- Never run `git stash` in any form (the stash stack is shared with other sessions). To see a test fail on old code, run it before you edit, or copy a file to /tmp and back. Do not commit, push, reset, restore or check out anything.
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- Every task you add or edit in tasks.md cites a BFS ID.
- fixtures/golden/ must not be changed by you: BFS-R3's regeneration goes only into docs/kiro-evidence/25-golden-patch.diff (applies from the repo root with `git apply`). If the golden JSON does not change, the patch holds only the CSV change. Golden tests that fail only because the patch is not applied yet are expected; do not edit or loosen them.
- Change only the owned paths listed in requirements.md. Do not edit README.md or docs/*.md.
- Steering rules hold: red only means affected; 44 px targets; both themes; prefers-reduced-motion; honest labels (nothing may imply a model ran when it did not; drafts are never presented as sent).
- Playwright on port 3455 only (`cd apps/web && pnpm exec next start -p 3455`, `LZ_E2E_BASE_URL=http://localhost:3455`); rebuild with `pnpm build` after code changes before running it; stop the server when done. Never use ports 3412, 3413, 3430 or 5476.
- Finish with `pnpm typecheck`, `pnpm lint`, `pnpm test` and the whole Playwright suite, and report the count lines, naming exactly which failures are the expected golden ones.
```

### Run 25c (after the orchestrator's review)

```text
Review of your bugfix-rescore-2026-11-30 work. I re-ran the gate: typecheck and lint clean, `pnpm test` 128 files / 1062 tests with only the expected FX-R1 golden failure, build ok, Playwright 112 passed. One defect remains in BFS-R5.2. Add a task to tasks.md for it (title citing BFS-R5.2), test first, then fix.

Defect: at 1440x900 on a fresh /seance, after clicking "Show 24 stores", the viewport transform is matrix(0.6, 0, 0, 0.6, -134.4, -336.2). The pane is 638 px tall, but only 5 of 33 nodes and 3 of the 24 Lantern Market stores lie inside it (before the fix it was 19 nodes inside). The Northgate group card with "Collapse stores" sits in the middle of the pane, and the whole lower half of the pane is empty. Cause: in apps/web/lib/ui/graph.ts `groupView`, when the group does not fit at the zoom floor, the code returns `centerY: group.y + GROUP_ROW_H / 2`. That centres on the group card, even though the card is at one end of its stack of stores.

Fix: when the group does not fit, keep the group card in the window but fill the window with the group's own stores. For example, clamp the centre into the members' extent: half = frame.h * free / (2 * zoom); centerY = min(max(group centre, top + half), bottom - half). Do the same for x if it can overflow. Tests:
- Unit test in apps/web/lib/ui/graph.test.ts: a group card at the bottom of a tall stack puts the card inside the window, and the window lies entirely inside the members' extent, so no empty half.
- Strengthen the BFS-R5 / 2.12 Playwright test in apps/web/e2e/rescore-r5.spec.ts: besides the Collapse control in the pane, at least 8 of the opened group's stores lie fully inside the pane. Check that this fails on the current code before you fix it.

Run the graph unit tests, `pnpm typecheck`, `pnpm lint`, then `pnpm build`, start `cd apps/web && pnpm exec next start -p 3455`, run `LZ_E2E_BASE_URL=http://localhost:3455 pnpm --filter @lotzero/web exec playwright test e2e/rescore-r5.spec.ts e2e/workspace.spec.ts e2e/design-review.spec.ts`, and stop that server. I will run the full gate afterwards.

Same rules as before:
- Edit files only with your file write and replace tools, never through shell commands.
- Never run `git stash` in any form. Do not commit, push, reset, restore or check out anything.
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- fixtures/golden/ must not be changed by you.
- Only the owned paths in requirements.md.
- Port 3455 only, never 3412, 3413, 3430 or 5476.
- 44 px targets, both themes, prefers-reduced-motion and honest labels still hold.
```

### Run 25d (after the network outage)

```text
Your last run stopped on a network outage (NetworkUnreachableError) in the middle of task 14 (BFS-R5.2) of .kiro/specs/bugfix-rescore-2026-11-30/tasks.md. All 14 sub-tasks are still unchecked. The edits you made to apps/web/lib/ui/graph.ts and graph.test.ts before the outage are still in the worktree. I stopped the server you had left on port 3455; nothing is listening on 3455 or 3413 now.

Finish task 14. Check the current state of graph.ts, graph.test.ts and apps/web/e2e/rescore-r5.spec.ts first, and complete whatever is missing from 14.1 to 14.4. That includes the strengthened BFS-R5 / 2.12 Playwright assertion (at least 8 of the opened group's stores fully inside the pane, besides the Collapse control). Mark each sub-task and task 14 done in tasks.md with your replace tool. Then re-run the checks: `pnpm vitest run apps/web/lib/ui`, `pnpm typecheck`, `pnpm lint`, `pnpm build`. Start `cd apps/web && pnpm exec next start -p 3455`, then run `LZ_E2E_BASE_URL=http://localhost:3455 pnpm --filter @lotzero/web exec playwright test e2e/rescore-r5.spec.ts e2e/workspace.spec.ts e2e/design-review.spec.ts`. Every Playwright command must set LZ_E2E_BASE_URL. Without it the config builds and starts its own server on port 3413, which is off limits, and your last run did that once. Stop the 3455 server when done and report the count lines. I will run the full gate afterwards.

Same rules as before:
- Edit files only with your file write and replace tools, never through shell commands.
- Never run `git stash` in any form. Do not commit, push, reset, restore or check out anything.
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- fixtures/golden/ must not be changed by you.
- Only the owned paths in requirements.md.
- Port 3455 only, never 3412, 3413, 3430 or 5476.
- 44 px targets, both themes, prefers-reduced-motion and honest labels still hold.
```

## What Kiro did (from the transcript)

**Run 25, spec mode.** The main agent had no file write or replace tool, only read, search and shell; the spec documents
were written by its `bugfix-workflow` sub-agents (4 `Write File`, 12 `Replace in File`). It dispatched the
`spec-task-execution` sub-agent for task 1 and got "child is not ready. Mark this exact task as in_progress" 6 times,
marked tasks 1 and 1.1 `[-]`, and stopped with a question it could not ask headless: *"I have no file write or replace
tool in this session, only read, search and shell. Your rules forbid shell writes."* It honoured the rule; one sub-agent
still edited `design.md` once with `python3 - <<'E'` (inside the spec folder), and one probe script went to /tmp via
heredoc. Baseline it measured before any change: `Test Files 117 passed (117)`, `Tests 1018 passed (1018)`.

**Run 25b, default mode.** The executor "isn't registered" in this mode, so Kiro did every task itself, in order: unit tests
first (each seen failing for the stated reason), the ten browser specs `apps/web/e2e/rescore-r1.spec.ts` …
`rescore-r10.spec.ts` written first and run against a build of the unfixed code (its count: 15 failed, 1 passed, the
pass being the BFS-R8 preservation check that a known lot still loads scope and holds), then the fixes. Tool calls:
187 `Replace in File`, 33 `Write File`, 8 `Append to File`, 96 `Run Command`, 22 `Read File`; **0 shell writes into the
repo** (the only shell-write-shaped command was a `node -e` rounding probe that writes nothing). It ended with typecheck,
lint and build clean, `pnpm test` "Test Files 1 failed | 127 passed (128)", "Tests 1 failed | 1061 passed (1062)" (the
expected golden CSV test), and Playwright "112 passed (1.2m)".

**Run 25c.** Added task 14 for the review finding below, wrote the failing unit test and strengthened the e2e assertion
(both failed on the old code: unit window bottom 2,546.6 past the stores' end 2,184; Playwright "Expected: >= 8,
Received: 3"), implemented the clamp, and once ran Playwright without `LZ_E2E_BASE_URL`, so the config built and started
a server on port 3413 (off limits; Kiro checked afterwards and it was gone). The run then died on a network outage and
left its `next start` on 3455 (pid 17866) running; the orchestrator stopped it by PID.

**Run 25d.** Found the fix and tests in place, ticked task 14, re-ran `pnpm vitest run apps/web/lib/ui` ("Test Files 9
passed (9)", "Tests 49 passed (49)"), typecheck, lint, build, and Playwright on 3455 for rescore-r5, workspace and
design-review ("59 passed (1.3m)").

**Hooks** (distinct hook operations in the transcript, by hook; all `completed`):

| Hook | 25 | 25b | 25c | 25d |
|---|---|---|---|---|
| `guard-golden-fixtures` (write) | 16 | 228 | 14 | 4 |
| `guard-golden-fixtures-shell` | 20 | 100 | 11 | 4 |
| `a11y-on-component` (PostFileSave) | 0 | 44 | 0 | 0 |
| `pbt-on-parser-save` (PostFileSave) | 0 | 23 | 0 | 0 |
| `fsma-vocab-inject` | 0 | 1 | 1 | 1 |
| `spec-drift-check` (PreTaskExec), `writeup-ledger` (PostTaskExec) | 0 | 0 | 0 | 0 |

The golden guard refused 5 tool calls (1 in run 25, 4 in 25b): shell commands that named `fixtures/golden` and were not
purely read-only; nothing under `fixtures/golden/` was written. The task hooks never fired because no task ran through the
executor, so `docs/KIRO_LEDGER.md` got no hook rows and was left unchanged. No `git stash`, reset, checkout, commit or
push in any run (stash list empty before and after); `~/.kiro/agents` unchanged; no upgrade or migration notice in stderr.

**Existing tests Kiro changed** (all where the text changed by design): `e2e/design-review.spec.ts` and `e2e/flow-a.spec.ts`
("Exported in" → `export-headline` test id), `packages/trace/src/trace.test.ts` (gap sentences without record ids),
`packages/trace/src/bfc-core-audit.preservation.test.ts` (the two gap digests now exclude `message`; the orchestrator
checked that the `gaps.ts` diff changes only `message` values, so every other field is identical by construction),
`apps/web/lib/crew/agents.test.ts`, `run.test.ts` (per-location Herald), `lib/ui/clock.test.ts`, `format.test.ts`,
`graph.test.ts`.

## What the orchestrator checked

Reproduction, before (production build of 20824e6) and after (build of the final tree), 1440×900, script
`repro.mjs` driving the real UI (Playwright library):

| # | Before | After |
|---|---|---|
| 1 | CSV sample alone: "Missing key data element · 5", "receive event evt-csv-b0b668881c561952 at Lantern Market #07 is missing ship_to"; #07/#19/#23 rows had no source chips | 0 missing `ship_to`; #07, #19, #23 rows show the chips |
| 2 | tile "Pounds in lot-level scope 2,968 lb" beside Northgate DC "3,429 lb" | tile "Pounds at stores in lot-level scope 2,968 lb" (value unchanged) |
| 3 | exported CSV after the fax: "Block 12" and "Marrow Field, Block 7" | "Block 7" only; golden patch verified (below) |
| 4 | "Exported in 3.72 s", server 216 ms | "Six files generated in 152 ms" (server time, slowest file); second line "Since the FDA request arrived: 3.63 s. From your click to the last file: 181 ms." |
| 5 | node click: detail heading y=713, section to y=1505, no scroll; "Show 24 stores": 14 of 33 nodes outside the pane, Collapse outside | node click scrolls the detail into view (heading y=96, section ends y=888, scrollY 617); "Show 24 stores": Collapse inside the pane, zoom 0.6, 8 of the 24 stores fully inside (3 after run 25b, before the review round) |
| 6 | "produced 1734 lb from 1640 lb", "ev-04243" in sentences, no period before "Add the cooling record", /about "four formats" lists three, intake subtitle without chat | "produced 1,734 lb from 1,640 lb"; sentences name the record in words, the id on its own "Record ev-…" line; "…exists. Add the cooling record"; /about lists chat as the fourth format; intake subtitle "…a faxed certificate or a chat message with a photo"; no "CSK products" text seen (fallback is now "every lot of the same products") |
| 7 | crew "engine 16.36 ms" vs "Traced in 11 ms on the server"; "96%" and "96.2%" | header "Page trace request: 10 ms on the server"; crew "the Tracer's own engine call took 11.4 ms, cold or warm"; "96.2%" everywhere (meter and Auditor) |
| 8 | `/seance?tlc=TLC-NOPE-9999`: GET /api/scope 404, GET /api/export/holds 404, 3 console errors | only GET /api/trace/TLC-NOPE-9999 404 (plus network, lots, gaps 200); no scope or holds request; 1 console error (the trace 404 itself) |
| 9 | "Possible matches (0)" only | "Possible matches (0)" plus a separate "Category leads (0)" section labelled "Category lead — not a supplier match". Live feed at check time: 38 reports, none naming romaine, lettuce, salad, carrot, spinach, kale or cabbage, so 0 is correct; the lead path is covered by unit tests and by `rescore-r9.spec.ts` with a routed lettuce report |
| 10 | one Herald notice "To the receiving and quality teams at: Northgate DC, Southmere DC, Lantern Market #01, …" (30 locations, 6 lots) | "Drafts for 30 locations — not sent", one draft per location with its own lots (Northgate DC 5 lots, Lantern Market #12 3 lots, …), and "Demo mode: a template wrote the narrative and the draft. No model ran." |

**Gate on the final tree** (orchestrator's run, full output in log files, count lines read from them):

- `pnpm typecheck`: exit 0. `pnpm lint`: exit 0 (`--max-warnings 0`).
- `pnpm test`: "Test Files 1 failed | 127 passed (128)", "Tests 1 failed | 1062 passed (1063)". The one failure is the
  expected golden test, `packages/export/src/golden.test.ts > FX-9 golden CSV, scenario 0412 > FX-R1: fresh export
  equals fixtures/golden/scenario-0412.csv`, until `25-golden-patch.diff` is applied. Base before the session: "117
  passed (117)" files, "1018 passed (1018)" tests (Kiro's baseline run).
- `pnpm build`: exit 0, with one Turbopack warning ("Dynamic filesystem access causes tracing of the whole project",
  from `lib/server/kiro-evidence.ts`), which the base build of 20824e6 printed too.
- Playwright, whole suite against `next start -p 3455` (`LZ_E2E_BASE_URL`): "112 passed (2.0m)".

**Golden patch.** It was applied with `git apply` to a scratch copy of `fixtures/golden/`. Then a fresh
`scenarioSummary(generateSeed(412))` and a fresh FDA CSV of TLC-ROM-0412 were compared with the copy: JSON equal, CSV
equal. As a positive control, against the unpatched copy the CSV differs. Against both copies the JSON is equal, because
the JSON holds no field name. In text form the patch changes line 2 only: the harvest row of TLC-ROM-0412 goes from
`…,2026-11-23,Block 12,csv,1` to `…,2026-11-23,Block 7,csv,1`.

**Per-fix reversion** (`mutation-sweep.py`; tests are selected by file, and each source file is restored and checked by
hash):

- **Reversions.** Four fixes were each reverted alone to the old code, and each reversion fails a test:
  - BFS-R1: `csv.ts:200` back to one location per event. Caught by `csv.test.ts`, `csv.pbt.test.ts` and `gaps.test.ts`.
  - BFS-R3: `generate.ts:302` back to `Block ${block}`. Caught by the two `field-of-origin.test.ts`.
  - BFS-R8: `gate.ts:6` back to "always request". Caught by `gate.test.ts`.
  - BFS-R5.2: `graph.ts:204` back to centring on the group card. Caught by `graph.test.ts`.
- **`packages/radar/src/category.ts` (BFS-R9), every line deleted in turn:** 36 mutants, 27 killed, 9 survived. All 9
  are equivalent:
  - a type-only import and two interface fields;
  - four comment lines;
  - the `if (!patterns.length) return []` early return (with no patterns, `find` returns nothing anyway);
  - the local `escape`: deleting it falls back to the global `escape()`, which returns the same text for letters.
- **`packages/trace/src/text.ts` (BFS-R6/R7):** 33 mutants, 24 killed, 9 survived:
  - six are equivalent (a type import and five comment lines);
  - three are the `harvest`, `cool` and `ship` entries of the CTE label map. `ship` is pinned by `trace.test.ts`, which
    was outside this sweep's test files. The `harvest` and `cool` labels are not pinned by any test, which is low risk
    because the label is cosmetic.

**Scope.** 61 changed paths, all inside the owned list. Nothing changed under `fixtures/golden/`, `README.md`,
`docs/*.md`, `apps/web/app/api/**`, `apps/web/app/kiro/**` or `lib/server/kiro-evidence.ts`. There are no new
dependencies; two `package.json` `exports` entries were added (`@lotzero/trace/text`, `@lotzero/radar/category`).

**Not checked:**
- per-line mutants on the React components (the UI fixes rest on the e2e specs and the reproduction above);
- a by-eye pass of the new UI in both themes (the a11y spec and the a11y-on-component hook, 44 fires, cover contrast and
  roles);
- a category lead from real live data (the feed had none at check time).

## Decisions (orchestrator, unattended)

1. **Resume in `--mode default`.** Spec mode gave the main agent no write tool, and the prompt (as the brief requires)
   forbade shell writes, so run 25 could not implement anything. The brief's resume line has no `--mode`; resuming the
   same session id with `--mode default` gave write tools, and every later edit went through them (the hooks fired).
2. **Golden patch as a git binary patch.** `fixtures/golden/scenario-0412.csv` has CRLF line endings, so Kiro wrote the
   one-line change (line 2, `Block 12` → `Block 7`, harvest row of TLC-ROM-0412) as a `GIT binary patch`. It applies with
   `git apply` from the repo root; the golden JSON does not change, so `packages/seed/src/golden.test.ts` passes and only
   `packages/export/src/golden.test.ts` (FX-R1) fails until the patch is applied.
3. **A review round for BFS-R5.2 (run 25c).** After 25b the Collapse control was in the pane but the view centred on the
   group card, so only 5 of 33 nodes and 3 of 24 stores were inside a half-empty pane (transform
   `matrix(0.6, 0, 0, 0.6, -134.4, -336.2)`), fewer than before the fix.
4. **BFS-R1 side effect kept.** With both ends on each CSV receive, the existing `missing_ship` rule now sees the CSV
   sample's receipts: 5 new "Lantern Market #… received … from Northgate DC, but no ship record from Northgate DC exists"
   gaps. They are true for the data (the seed has no ship from Northgate DC of those lots to those stores; checked with a
   script over `generateSeed(412)`), so no rule was changed.
5. **Ledger.** No task hook fired, so no hook rows exist to add to `docs/KIRO_LEDGER.md`.
