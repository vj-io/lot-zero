# Kiro session 18 — bugfix spec from the design review, round 2 (2026-11-30)

Kiro CLI 3.7.1, engine v3, default agent, `--mode spec`, headless (`--no-interactive --trust-workspace --trust-all-tools`).
One session, `sess_9fed5bc4-3c21-4d60-8394-2366cfc5558a`, run twice: run 1 (session 18) wrote and implemented the spec;
run 2 (session 18b, `--resume-id`) fixed three problems the orchestrator's review of run 1 found. Raw transcript of both
runs: `sessions/18-bugfix-design-review.jsonl.gz`. Spec: `.kiro/specs/bugfix-design-review-2026-11-30/`
(`requirements.md`, `design.md`, `tasks.md`, `exploration-results.md`, `.config.kiro`; the inputs `judge-findings.md` and
`reproduction-base.md` were put there by the orchestrator before the session).

## Credits (from the `"type":"metadata"` lines)

| Run | `meteringUsage` | Turn duration |
|---|---|---|
| 18 | 73.58935195721392 credits | 2,192,829 ms |
| 18b | 15.01127977429519 credits | 681,117 ms |
| Total | 88.60 credits | |

## Prompts (verbatim)

### Session 18

```text
Bugfix spec `bugfix-design-review-2026-11-30` for the LOT ZERO web UI (design review round 2, 30 Nov 2026).

Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.

INPUT. Read these first:
- `.kiro/specs/bugfix-design-review-2026-11-30/judge-findings.md`: the design judge's findings on the live app (bugs A–E, comprehension 1–7, layout and polish).
- `.kiro/specs/bugfix-design-review-2026-11-30/reproduction-base.md`: my reproduction of bugs A–D on a production build of this commit, with the observed values.
- `.kiro/steering/haunted-ux.md`, `product.md`, `structure.md`, and the precedent bugfix spec `.kiro/specs/bugfix-reaudit-2026-11-30/` (format: bug-condition requirements kept in `requirements.md`, plus a `.config.kiro`).

WHAT TO PRODUCE. A bugfix spec in `.kiro/specs/bugfix-design-review-2026-11-30/` (`requirements.md` with the bug conditions in EARS wording, `design.md`, `tasks.md`, `.config.kiro` like the precedent), then implement every task. Every task is required; none is optional.

REQUIREMENT IDS. Use `BFD-R1` … `BFD-Rn`: one each for bugs A, B, C, D; then E (only if trivial in the UI); comprehension; links and labels; layout and polish. The `spec-drift-check` hook accepts only TE-, EDI-, FAX-, FX-, UI-, RR-, GC- IDs, so every task title cites its BFD- ID AND at least one original ID (UI-R1 … UI-R8 from `haunted-map-ui`, RR-R… from `recall-radar`, FAX-R… from `fax-ingest`, CHAT-… from `chat-intake`, RA-… from `recall-action-pack`). Test names carry the BFD ID and the original ID, e.g. `BFD-R1 / UI-R4: …`.

METHOD (bug condition methodology).
1. Before any fix, write tests that FAIL on the unfixed code: Playwright tests in `apps/web/e2e/` for bugs A–D and for the link and label fixes ("See it on the map" opens the lot just added, Radar's "Trace matching lots" lists TLC-ROM-0412 first when it matches, the "no cool record" data gap links to `/seance/intake`, demo-mode labels, the Lights On toggle state, the MCP copy button's accessible name, a themed 404), and vitest unit tests where the logic allows it (the clock store keyed to lot and session, the radar link order, the copy-label casing). Run them against a build of the unfixed code and record each observed failure in `exploration-results.md`. If a test passes on the unfixed code, it does not reproduce the bug: fix the test, not the code.
2. Preservation: the existing 45 Playwright tests and the whole vitest suite stay green. Never delete or weaken an existing assertion. If an existing test asserts a label you change on purpose, change it to the new label and list it in the spec.
3. Then fix, rebuild, and run everything again.

DECISIONS ALREADY TAKEN (keep them):
- A: key the Doom Clock store (`apps/web/lib/ui/clock.ts`) to the lot code and the session version. When either changes, reset and start a fresh request for the new lot. Keep the export files with the clock state, so returning to the same lot and session still shows the downloads; revoke object URLs only when the files are replaced or reset.
- B: no change to engine maths. Label the two measures honestly ("received here" in the trace table and map, "shipped here — pull this" in Who pulls what) with a one-line note saying why they can differ.
- C: a hint on the reference-number field ("O and 0 are easy to misread — compare with the BOL on the fax"); after confirm, a warning (neutral warning style, never red) when the reference number matches no shipment in the trace of the confirmed lot (use the existing trace API with the session; no API change); let the fax image open full size.
- D: no clock for a lot that does not exist (start the clock only once the trace has loaded). One clear not-found state with "Trace TLC-ROM-0412 instead"; the scope, pull list and other panels show no errors or Retry buttons of their own for a not-found lot. The doubled "TLC TLC-…" text comes from `packages/trace/src/index.ts:90` (not yours): the UI must not show it; list the package change under "Changes for other owners".
- E: fix only if trivial in the UI (for example an honest rounding note); otherwise say it is not done and why.
- Demo-mode labels stay honest, in product language: they must not imply that a model ran (e.g. "Demo mode: bundled sample extraction. Connect a vision model to read your own faxes."; for a Ghost Crew template run, say a template wrote the narrative and no model ran). Map them at display time: `SAMPLE_PROVIDER_LABEL` (packages/ingest) and `TEMPLATE_LABEL` (asserted literally by `apps/web/app/api/crew/investigate/route.test.ts`) keep their values. The simulated chat's "Read by: batch-card-parser · telegram" becomes plain words; clear the message box after sending.
- Lights On toggle: a WAI-ARIA toggle button keeps a fixed accessible name while `aria-pressed` changes. Make the current state visible in the button (for example an on/off word) so the visible text still contains the accessible name (WCAG 2.5.3), and tests that find the button by the name "Lights On" keep working.
- Map: keep a readable minimum zoom when a store group is expanded (pan instead of shrinking to about 0.3), real padding, refit on resize; override React Flow's edge description that says "press delete to remove it".

DESIGN RULES (steering `haunted-ux.md`): red only means affected; one primary action per panel; 44 px targets; both themes (Haunted and Lights On) define every token, AA contrast in both; `prefers-reduced-motion` respected; plain term beside themed term; empty and error states plain. Copy stays honest; numbers shown come from the API, never hardcoded.

OWNED PATHS (write only here): `apps/web/components/**`; `apps/web/app/**` except `apps/web/app/api/**` and `apps/web/app/kiro/**`; a new `apps/web/app/not-found.tsx`; `apps/web/app/globals.css`; `apps/web/lib/ui/**`; `apps/web/lib/crew/**` (labels only); `apps/web/e2e/**`; `.kiro/specs/bugfix-design-review-2026-11-30/**`. Anything needed elsewhere (`packages/**`, `apps/web/app/api/**`, `apps/web/app/kiro/**`, README, scripts) is not edited: list it in `design.md` under "Changes for other owners". Never change `fixtures/golden/` (a hook blocks it; do not work around it). No new dependencies. No git commit, push or deploy.

RUNNING THINGS.
- Build: `pnpm --filter @lotzero/web build`. Serve: `pnpm --filter @lotzero/web exec next start -p 3453`. Playwright: `LZ_E2E_BASE_URL=http://localhost:3453 pnpm --filter @lotzero/web exec playwright test --output /private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/w-ui/kiro-18/pw-<n>`. Unit tests: `pnpm vitest run <paths>` from the repo root.
- Use port 3453 only; never 3412, 3413, 3430 or 5476. After any code change, rebuild and restart the server before Playwright (a running server serves the old build). Stop every server you start, by its PID or by the listener on port 3453 only.
- Write each test run's full output to a file in `/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/w-ui/kiro-18/` and read the file; do not filter the live output.
- Playwright locators: scope to a region or section, use `exact: true` for names that could match more than one element, and never a bare `page.getByRole('alert')` (the Next.js route announcer also has role alert).

DONE when every task in `tasks.md` is checked and these pass: `pnpm typecheck`, `pnpm lint`, `pnpm test`, and the full Playwright suite (the 45 existing tests plus yours) against port 3453. End with a short report: each finding (A–E, comprehension 1–7, each layout and polish item) marked fixed, partly fixed or not fixed with the reason, the tests added, and the changes for other owners.
```

### Session 18b (resume of the same session)

```text
Review of your changes found three problems. Fix them in the same spec (`bugfix-design-review-2026-11-30`): add them to `requirements.md` and `tasks.md` as new tasks (cite BFD- IDs plus an original UI- ID, e.g. BFD-R8 · UI-R8), write a test that fails on the current code first where a browser or unit test can show it, then fix. Same rules as before: owned paths only, port 3453 only, rebuild and restart before Playwright, full output to files in the kiro-18 scratch folder, stop the servers you start, no commit. Do not use any kirocrew agent or tool.

1. The sticky header now covers in-page targets. The Guide links `#lot-input` and `#clock-title`, and on narrow screens `Workspace` scrolls `#detail-title` into view with `block: 'start'`: each lands under the sticky header. Give in-page targets an offset equal to the header (for example `scroll-padding-top` on `html`), and check the header's height at 375 and 768 px: if a sticky header that wraps onto extra rows takes too much of a small screen, make it sticky only from the width where it fits on one row. Test: after following the Guide's "Generate the FDA export" link, the clock heading's top is at or below the header's bottom edge.
2. `ExorcisePanel.exorcise()` returns early when the clock key changed while the files were being made. When the lot stays the same and only the session changed, the panel is not remounted (`key={tlc}`), so `run` stays `busy`: the Exorcise button stays disabled and "Generating…" stays on screen. Reset `run` in that branch.
3. The map node note "Kits include other ingredients" shows on every node with input and output pounds, whether or not pounds out exceed pounds in. Show it only where they do, as the table note says ("can exceed").

When done, run the full gates again (`pnpm typecheck`, `pnpm lint`, `pnpm test`, the full Playwright suite against 3453) and report the counts.
```

## What Kiro did (from the transcript)

- **Tool calls.** Run 18: 97 (`Run Command` 75, `Read File` 19, `List Directory` 3). Run 18b: 13 (`Run Command` 13). No MCP
  calls, no spec sub-agents, no `task_status` updates.
- **Every write went through the shell.** There is no file-write tool call in either run. Kiro wrote the spec, the
  components and the tests with `cat > file <<'EOF'` and `python3 - <<'EOF'` string replacements (37 such commands in
  run 18, 8 in run 18b) and checked the boxes in `tasks.md` itself instead of running the tasks through the spec task
  runner. As a result **no workspace hook fired** in this session (0 hook events in the transcript): not
  `guard-golden-fixtures` (PreToolUse `write`), not `a11y-on-component` (PostFileSave), not `spec-drift-check`
  (PreTaskExec) and not `writeup-ledger` (PostTaskExec), so `docs/KIRO_LEDGER.md` has no rows for this spec. Kiro did run
  the project lint (`pnpm lint`, 0 warnings) itself, and `git status` shows nothing changed under `fixtures/golden/`,
  `packages/`, `apps/web/app/api/`, `apps/web/app/kiro/`, `scripts/` or `docs/`.
- **Red first.** Kiro built the unfixed code (`build-unfixed.log`) and started it on 3453 before writing any fix, then wrote
  `e2e/design-review.spec.ts` and ran it against that server: **33 failed, 5 passed** (`pw-1-unfixed.txt`; the 5 are
  preservation controls; Kiro's final message says "Four", the file says 5). The 45 existing tests on the unfixed build:
  **45 passed** (`pw-base-unfixed.txt`). The new vitest files on the unfixed code: 5 files failed, 2 passed; 6 tests
  failed, 17 passed (`vitest-unfixed.txt`). Each failure is listed with its root cause in `exploration-results.md`.
- **Found on the way.** `fitViewOptions={{ padding: 0.08 }}` is read as pixels by @xyflow 13, which is why the map nodes sat
  flush with the frame; the intake page's file-size alert always rendered an empty body.
- **Run 18b.** Exploration for the three review problems: 6 of 7 new tests failed on the run-18 code, the 7th is a
  preservation control. The header measured 157 px tall at 375 px, 113 px at 768 px and 61 px from 1024 px, so Kiro made
  it sticky only from 1024 px (`lg:sticky`) with `html { scroll-padding-top: 5rem }`, and pointed the Guide's first step at
  the search form (`#lot-form`) because the lot input's label was left under the header.
- **Kiro's final numbers** (run 18b): typecheck and lint exit 0; vitest 98 files, 793 tests passed; Playwright 96 passed
  (45 existing + 51 in `design-review.spec.ts`); server stopped, port 3453 free.

### Kiro's final report of run 18 (unedited)

> **Bugs**
> - **A (stale clock):** fixed. The clock and its export files are keyed to lot code plus session version. Switching lots resets the clock; the downloads survive Intake, Radar and About but not a lot switch, per D-A.
> - **B (three pound figures):** fixed as labels. The trace table and DC map nodes say "received here", Who pulls what says "shipped here — pull this", and a note explains why they differ. No engine change.
> - **C (misread BOL):** Fixed: the O/0 hint, the neutral warning after confirm (never red), and the full-size fax link. Limit: the trace API returns at most 5 records per route, so the warning is worded as "no other record shows it" rather than "wrong", and can false-alarm on a busy route.
> - **D (unknown lot):** fixed. No clock, one not-found state with "Trace TLC-ROM-0412 instead", and no scope, pull list or Retry panels. The doubled "TLC TLC-" is never printed.
> - **E (rounding):** partly fixed. I added a note under the trace table; the 1 lb difference remains because the engine rounds each location.
>
> **Comprehension 1–7** — 1 fixed; 2 fixed (four-step guide, gap link); 3 partly fixed (abbreviation tooltips and captions cover DC, TLC, CTE, KDE, SKU, EPCIS, 997, X12 856, BOL and mass balance, and the scope text names products; TLC in the CSV mapping dropdown is not explained); 4 fixed; 5 fixed; 6 fixed, mapped at display time (the chat message box also clears after sending); 7 fixed.
>
> **Layout and polish** — map zoom fixed (0.55 or more with a store group open); map padding fixed (`padding: 0.08` was read as pixels, now `'4%'`); refit on resize fixed; edge description fixed (node descriptions too); sidebar cards fixed; nested scroll partly fixed (the small store-list and shipments-out lists in the location detail panel still scroll); sticky header fixed; Who pulls what fixed; themed 404 fixed; Lights On toggle fixed with a deviation (the on/off word is CSS generated content, because visible text in the button made axe's `label-content-name-mismatch` fail); copy button name fixed; edge chips README line: nothing to do.
>
> **Changes for other owners** — `packages/trace/src/index.ts:90`: the message reads `No lot or event references TLC ${tlc}` and doubles the word, because the lot code already starts with `TLC-`.

(Condensed into paragraphs from Kiro's bullet list; the wording is Kiro's. Full text in the transcript's `runFinished.finalText`.)

## What the orchestrator checked

1. **Before the session:** reproduced bugs A–D on a production build of the base commit with an independent Playwright
   script (values in `reproduction-base.md`): A — after export and Radar → TLC-ROM-3284, "Exorcised · Exported in 1.59 s"
   with 0 download links; B — Northgate DC 1,149 lb vs 3,429 lb; C — `BOL-CH-22O417` confirmed with no warning; D — clock
   `running` for `TLC-NOPE-9999`, two error boxes reading "…references TLC TLC-NOPE-9999" with Retry buttons.
2. **Review of run 18's diff** found three problems (sticky header covering anchor targets; the export panel stuck on
   "Generating…" when only the session changes; the kits note shown where out does not exceed in). They went back to
   Kiro as run 18b rather than being fixed by hand.
3. **After run 18b, the same independent script and a follow-up** (`repro2.mjs`) on a fresh build: A — Radar now opens
   TLC-ROM-0412 first and the same lot shows its 6 downloads; switching to TLC-ROM-3284 gives a `running` clock, the
   Exorcise button and 0 download links. C — "Open the fax image full size" link present; after confirm:
   "⚠ No other record of TLC-ROM-0412 shows the reference number BOL-CH-22O417. Compare it with the BOL on the fax: O and 0
   are easy to misread." in the neutral `mark-warn` style; provider line "Demo mode: bundled sample extraction. Connect a
   vision model to read your own faxes." D — 0 timers after a 1.5 s window, 0 "TLC TLC-", 0 Retry buttons, 1 "Trace
   TLC-ROM-0412 instead". B — the pull table now shows quantities ("307 CA · 600 LB") beside 3,429 lb.
4. **Gates in the worktree** (logs in the orchestrator's scratch folder): `pnpm typecheck` exit 0; `pnpm lint` exit 0;
   `pnpm test` — Test Files 98 passed (98), Tests 793 passed (793); `pnpm build` exit 0; full Playwright suite against a
   fresh `next start -p 3453` of that build (served page checked for the new landing sentence and the themed 404 first):
   **96 passed**.
5. **Scope:** every changed file is inside the owned paths; `fixtures/golden/` untouched.

## Decisions (orchestrator, unattended)

- The judge's findings and the base reproduction were copied into the spec folder so Kiro read them inside the workspace.
- The designs for A–D, the demo-label mapping and the toggle pattern were decided in the prompt (WAI-ARIA toggle: fixed
  name plus `aria-pressed`; `TEMPLATE_LABEL` and `SAMPLE_PROVIDER_LABEL` mapped at display because an API route test and a
  package own the literals).
- Review problems went back to Kiro (18b) instead of hand fixes, per the brief.
- No ledger rows were added by hand: the `writeup-ledger` hook did not fire, and running its script manually would label
  rows as hook output.
- `docs/kiro-evidence/SUMMARY.md` was not regenerated (not an owned path); `node scripts/kiro-evidence.mjs` picks up this
  transcript when the orchestrator runs it.

## Changes for other owners

- `packages/trace/src/index.ts:90` — `No lot or event references TLC ${tlc}` doubles "TLC" (lot codes start with `TLC-`);
  the API, the MCP server and the Ghost Crew still print it. Tests that assert the literal:
  `packages/mcp-server/src/server.test.ts:59`, `apps/web/app/api/crew/investigate/route.test.ts:38`,
  `apps/web/lib/crew/run.test.ts:394`.
- README "chips on every edge" (docs worker): chips show on hover and focus.
- `scripts/hooks/check-task-cites-requirement.mjs`: the `REQ` pattern does not accept bugfix IDs (BFD-, BFR-, BFA-), so
  bugfix tasks must also cite an original ID.
