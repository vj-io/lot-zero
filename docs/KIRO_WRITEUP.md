# How we used Kiro — LOT ZERO

Every number below is counted, not typed: from the Kiro session transcripts in `docs/kiro-evidence/sessions/`
(`--output-format stream-json`), the spec folders in `.kiro/specs/`, the build ledger `docs/KIRO_LEDGER.md` and the git
history, all summarised in `docs/kiro-evidence/SUMMARY.md` by `node scripts/kiro-evidence.mjs`. Numbers marked with an
HTML comment come from that file and are refreshed by re-running the script.

## What Kiro built

- **Product features, spec-first:** Spirit Line chat intake (Telegram/WhatsApp webhooks, batch-card parser, human
  confirmation), FDA's official template export (one tab per CTE), the recall action pack (per-store hold lists and
  printable "Hold and segregate" sheets), the X12 997 acknowledgement in the product, and the LOT ZERO Kiro Power.
- **Audits and the fixes they drove:** a read-only `fda-auditor` agent audited the export path, re-audited it and then
  audited the core through our own MCP server; four bugfix specs fixed what the audits and a design review found
  (`BFA`, `BFR`, `BFC`, `BFD`).
- **Guard rails and tests:** the golden-file guard extended to the shell and proven by an adversarial probe, shell
  allow-lists for the writing agents, a 184-mutant sweep of the X12 parser that added 37 property tests, two design and
  accessibility reviews, and production hardening (nightly property soak, live smoke checks).
- **Beyond this machine:** Kiro Web cloud sessions that reconciled the specs with the code and checked the live app end
  to end (merged as pull requests), and the Recall Warden's runtime fix in Kiro Crew.

**Honest scope (disclosure).** The first implementation was written with Claude Code from the same `.kiro/` specs and
steering (`docs/PRIOR_WORK_DISCLOSURE.md`). Kiro came in after that, on three surfaces: the Kiro CLI on this machine,
Kiro Web in the cloud and Kiro Crew. Claude Code wrote the prompts, reviewed Kiro's work and merged it. Commits made
from Kiro's work carry a `Built-with: Kiro CLI` or `Built-with: Kiro Web` trailer, so its share can be counted:

| Kiro's share (git) | Kiro | All | Share |
|---|---:|---:|---:|
| Commits | 21 | 83 | 25% <!-- from SUMMARY.md --> |
| Code lines added (`.ts .tsx .mjs .js .cjs .css`) | 14,813 | 32,440 | 46% <!-- from SUMMARY.md --> |
| Property tests added (`fc.assert(` calls in test files) | 102 | 118 | 86% <!-- from SUMMARY.md --> |
| SHALL lines in the specs' `requirements.md` (Kiro: the 8 specs Kiro created) | 395 | 498 | 79% <!-- from SUMMARY.md --> |

These count this repository only; the Recall Warden's own repository (`vj-io/lotzero-crew`) has its Kiro commits too.

## Summary

| Feature | Count | Evidence |
|---|---|---|
| Kiro sessions | 25 sessions in 34 runs <!-- from SUMMARY.md -->: Kiro CLI 21 sessions / 29 runs, Kiro Web 4 sessions / 5 runs <!-- from SUMMARY.md -->, plus one power-verification run without a stream-json transcript | `sessions/*.jsonl.gz`, `SUMMARY.md` "Surfaces" |
| Credits | 1,355.00 <!-- from SUMMARY.md --> metered in the transcripts (CLI 1,325.80, Web 29.20 <!-- from SUMMARY.md -->), plus 0.95 for the power-verification run | The account dashboard showed 1,365.5 / 4,000 `kiroween26` credits on 30 Nov 2026 (`credits-2026-11-30-round2.png`). The difference is Kiro Crew's own agent turns (the first drill used 3.17 credits by Crew's count) and background sessions, which leave no Kiro CLI transcript here |
| Specs | 15; 8 created in Kiro — 6 written by Kiro's spec-workflow sub-agents <!-- from SUMMARY.md -->, 1 written in spec mode through the shell (`bugfix-design-review`, session 18, including its `.config.kiro`), 1 by the `edi-necromancer` agent | `.kiro/specs/*`, `SUMMARY.md` "Specs" |
| Requirements | 498 SHALL lines in the 15 specs' `requirements.md`, 395 of them in the 8 specs Kiro created <!-- from SUMMARY.md --> | `.kiro/specs/*/requirements.md` |
| Spec tasks | 229 ticked in the 7 spec-mode specs <!-- from SUMMARY.md --> (one ledger row each) + 14 in `edi-997-ack` | `docs/KIRO_LEDGER.md`, `tasks.md` files |
| Sub-agent calls | 63 <!-- from SUMMARY.md -->: 21 spec-writing · 19 spec-task runs completed · 16 spec-task runs that failed to start · 6 runs of Kiro Crew's worker agent · 1 failed call to `fda-auditor` from Kiro Web | `SUMMARY.md` "Totals" |
| Property-based tests | 118 `fc.assert` properties in 24 test files, 102 added by Kiro <!-- from SUMMARY.md -->; 9 were planned at the start | `**/*.pbt.test.ts`, `docs/PBT_PLAN.md`, `docs/PBT_FINDINGS.md` |
| Hooks | 7 in 6 files — fired 435 times <!-- from SUMMARY.md -->; 3 tool calls blocked by the golden guard (one of them a false positive) and 1 task refused by the requirement-ID check <!-- from SUMMARY.md --> | `SUMMARY.md` "Totals" |
| Steering files | 7 (4 always-on, 3 file-matched) | `.kiro/steering/*` |
| Custom agents | 3, all used: `fda-auditor` (sessions 01, 10, 15), `edi-necromancer` (07, 17), `costume-designer` (08, 14b, 18r); their permission rules refused 3 calls <!-- from SUMMARY.md --> | `.kiro/agents/*` |
| MCP | 1 server, `lotzero-mcp`, 8 tools — 43 calls by Kiro over stdio <!-- from SUMMARY.md -->, over HTTP through the power and from Kiro Crew; Kiro Web drove a headless browser through Playwright MCP (48 calls) <!-- from SUMMARY.md --> | `packages/mcp-server`, `.kiro/settings/mcp.json`, `powers/lotzero/` |
| Powers | 1 built and installed: the LOT ZERO power | `powers/lotzero/`, `docs/kiro-evidence/05-power-verification.md` |

## The Kiro sessions (what the credits bought)

| # | Session | Surface · Kiro features | Outcome |
|---|---|---|---|
| 01 | Audit trace + export against the golden scenario | CLI · custom agent `fda-auditor` (read-only) · MCP · steering | trace matched golden exactly; **6 findings**, the worst: transform inputs outside the trace were missing from the FDA sheet (1,040 lb of input lots) — `01-fda-auditor-findings.md` |
| 02 / 02b | Bugfix spec from those findings (one session, resumed) | CLI · spec mode: 4 spec-writing sub-agents, 19 tasks run by Kiro's spec-task runner · 5 of the then 6 hooks fired | all 6 fixed with regression tests; Kiro left `fixtures/golden/` alone, as the prompt and spec required, and wrote a reviewed patch (78 → 82 rows) that a human applied |
| 03 | FDA official template export | CLI · spec mode · 40 tasks · 8 properties | one tab per CTE with FDA's headers and order, `mm/dd/yyyy`; property: every sortable row lands on exactly one tab |
| 04 | Spirit Line chat intake | CLI · spec mode · 70 tasks · 16 properties · tasks delegated to Kiro Crew's worker | Telegram/WhatsApp webhooks (constant-time signature checks), batch-card parser, authenticated inbox, public simulated-message demo, human confirmation |
| 05 | LOT ZERO Kiro Power + `/kiro` page | CLI · powers · MCP | power installed with `kiro-cli powers install` in an empty folder and traced `TLC-ROM-0412` over the hosted MCP server — `05-power-verification.md` |
| 06 | Recall action pack (hold lists) | CLI · spec mode · 9 properties · tasks delegated to Kiro Crew's worker | per-DC/store pull lists, CSV + printable sheets, `hold_lists` MCP tool; 44 of 47 tasks ticked <!-- from SUMMARY.md --> |
| 07 | X12 997 acknowledgements | CLI · custom agent `edi-necromancer` (writes limited to `packages/x12`) · 10 properties | its permissions kept it out of `.kiro/`, so it drafted the spec in the package for a human to move; its own mutation sweep found and closed two test gaps |
| 08 | Design and accessibility review | CLI · custom agent `costume-designer` (UI layer only) · Playwright | 17 findings fixed: red reserved for "affected", 44 px targets, one primary per panel — `08-design-review/` (the agent's summary says 18; its findings table has 17 rows) |
| 09 | 997 in the product | CLI · default agent | draft 997 from the X12 route and MCP, download in the Intake review |
| 10 | Re-audit | CLI · `fda-auditor` · MCP | 5 of 6 first findings fixed, 1 partly; 3 new findings — `10-fda-auditor-reaudit.md` |
| 11 | Bugfix spec from the re-audit | CLI · spec mode · 19 tasks · 3 properties | hold lists count per shipment, GLN as TLC Source (chat and fax), blank dates, confirmation gate proven at the routes |
| 12 | Production hardening | CLI · default agent | nightly 2,000-run PBT soak, live smoke every 6 h, map targets 44 px — and two real map bugs found (toggles ignored taps; map never refit) |
| 13 | Golden guard hardening | CLI · hooks · custom agents | the golden guard also covers the shell tool (`guard-golden-fixtures-shell`, an allow-list of read-only commands), both writing agents got shell allow-lists, and an MCP bin launcher replaced the bin that pointed at an unbuilt file — `13-guard-hardening.md` |
| 14a / 14b | Adversarial probe of those guards | CLI · default agent, then `costume-designer` | 14a: a write-tool overwrite and a shell `cp` into `fixtures/golden/` were both blocked by the hook; 14b: the UI agent's write and shell attempts outside its scope were refused by its permission rules, while its allowed commands still ran — `14-guard-probe.md` |
| 15 | Audit of the core (X12, ingest, trace, MCP tools) | CLI · `fda-auditor` · 33 live MCP calls | **21 findings** — `15-fda-auditor-core-findings.md` |
| 16 | Bugfix spec from the core audit (`bugfix-core-audit`) | CLI · spec mode · 21 tasks · 14 properties | 12 findings fixed (BFC-R1..R12, R13 constraints), 9 recorded as known limitations with reasons; 24 bug-condition tests written first (22 failed on the old code) — `16-bugfix-core-audit.md` |
| 17 | Mutation sweep of the X12 parser and 856 mapping | CLI · `edi-necromancer` · 37 new property tests | 184 mutants plus one control: 89 killed by the existing tests, 88 test gaps closed by new properties, 7 equivalent — `17-edi-necromancer-mutation.md` |
| 18 | Bugfix spec from design review round 2 (`bugfix-design-review`) | CLI · spec mode, written through the shell (no spec-writing sub-agent ran) · 16 tasks · 51 new Playwright tests | Doom Clock keyed to the lot, one not-found state, honest pound labels, map zoom and padding; Playwright 45 → 96 tests, all passing — `18-bugfix-design-review.md` |
| 18r | Design review round 2 | CLI · `costume-designer` | targets under 44 px 112 → 0 (skip link and SVG edges aside), axe violations 0 → 0 — `18-design-review-round2.md` |
| 19 | Spec reconcile | **Web** · cloud session, PR | every `tasks.md` checked against the code: 7 tasks ticked with evidence, 6 gaps recorded; merged as `vj-io/lot-zero#1` — `19-spec-reconcile.md` |
| 19a | Network probe | **Web** | the sandbox's default network blocked `registry.npmjs.org` (proxy 403), so nothing could install |
| 20 | Live check of the deployed app | **Web** · Playwright MCP (headless Chrome) · hosted MCP | the judge path end to end on `lot-zero.onrender.com`, with screenshots and an MCP `trace_lot` matching golden; merged as `vj-io/lot-zero#2` — `20-web-live-check.md` |
| 21 | Recall Warden history page | **Web** | the Crew dashboard reads drill history from Crew's cron routes; merged as `vj-io/lotzero-crew#1` |
| 22 | Recall Warden runtime fix (in `vj-io/lotzero-crew`) | CLI · default agent | skills mapped as `skill://` resources, `learn_add` named, the four read-only lotzero tools pre-approved; the next drill's read-only steps ran with no prompt (`be69c9c`) |

Per-transcript credits, tool calls and hook fires are in `SUMMARY.md` ("Transcripts"). Property counts per session are the
`fc.assert(` calls added in that session's commit; session 17's 37 tests hold 36 `fc.assert` calls.

## 1. Kiro IDE, CLI, Web, Crew — how they differed

| Surface | What we used it for | Best at | Fell short |
|---|---|---|---|
| CLI (v3, headless) | 21 sessions in 29 runs <!-- from SUMMARY.md -->: audits, spec mode, custom agents, the power, guard work and probes, the Crew runtime fix | repeatable, scriptable sessions whose full transcript is evidence; it loads the same steering, hooks, agents and MCP config as the IDE; resuming a session (`--resume-id`) carried review rounds | the spec-task runner failed to start 16 times <!-- from SUMMARY.md --> ("child is not ready": 02b 1, 03 7, 04 3, 06 3, 16 2) and completed tasks only in 02b; `PostTaskExec` passes no task; when Kiro wrote through the shell (sessions 16 and 18) the write-tool and task hooks did not fire; spec mode pauses after requirements even headless; the v2 engine cannot load workspace agents |
| Web (cloud) | 4 cloud sessions in 5 runs <!-- from SUMMARY.md -->, started with `kiro-cli chat --cloud --repo`, three of them in parallel; three ended in pull requests we merged (`vj-io/lot-zero#1`, `#2`, `vj-io/lotzero-crew#1`), and the fourth (19a) was a 0.20-credit network probe with no pull request | long, self-contained jobs on a fresh clone, away from this machine: a spec-wide reconcile, and a live end-to-end check of the deployed app in the sandbox's headless Chrome, through the Playwright power Kiro activated itself (sessions 20 and 21), plus the hosted MCP server | the sandbox's default network ("Repository access only") blocked `registry.npmjs.org` until the owner allowed common dependencies and `lot-zero.onrender.com`; the repo's `.kiro/agents` are not callable as sub-agents (`Agent 'fda-auditor' not found in registry`); `next build` needs `fonts.googleapis.com`; the default pnpm store path is not writable (`--store-dir /tmp/pnpm-store`); background servers die between tool calls; no workspace hook fired in the four cloud sessions |
| Crew | Kiro Crew 0.13.1 on a live gateway: the Recall Warden app, trusted by the owner on 30 Nov, with its crons registered. Earlier, when the spec-task runner would not start, Kiro handed spec tasks to Crew's worker agent: its 6 runs implemented chat-intake tasks 1–13 (session 04) and recall-action-pack tasks 1–16 (session 06) | a long-running bot with crons, approvals and a dashboard. The first drill (lot `TLC-ROM-0412`): trace 48.18 ms; 2,544 lb at 25 stores against a SKU-level recall of 76,704 lb at 40 stores (96.68% less); 54 data gaps; 3.17 credits by Crew's count. After the fix, a drill on `TLC-CSK-4390` ran its read-only steps with no prompt: trace 81.86 ms; 990 lb at 15 stores against 15,111 lb at 40 (93.45%) — `22-crew-drill-run.png`. With the owner approving the gated calls in the dashboard bell, the full drill ran end to end at 19:12 IST (lot `TLC-CSK-4390`): trace 301.57 ms, FDA sheet 47 rows, EPCIS 42 events, two `supplier-worker` sub-agents in parallel (Coldharbour Cooling 2 gaps, Fernhollow Root Co. 49), the summary saved with `learn_add`, and the record line `LZ-DRILL1|TLC-CSK-4390|301.57|2|19|93.45|54|ok`; the dashboard page (Kiro Web session 21) read it from the live cron history, and the daily radar watch ran too (0 new reports, 0 matches) — `22b-crew-full-drill.png`, `22c-crew-dashboard.png` | running it found three real bugs: Crew names an app's server `<app>:<server>`, so the agents' `@lotzero` was a dangling reference (fixed by Claude Code, `c00625a`); skills were not mapped as `skill://` resources and no memory tool was named; and every call waited for the owner (both fixed by Kiro session 22). Exports, worker spawns and memory saves still need the owner's approval and are denied after 180 s in an unattended cron; the 6 worker runs in sessions 04 and 06 could not reach Crew's work ledger (identity not verified) |
| IDE | not used: the CLI's v3 engine loads the same `.kiro/` folder | — | because the IDE was not used, its "Correctness" panel for property-based tests was not used either. The CLI's spec mode does track property tests: in session 02b Kiro reported 4 property-test tasks as passing through its PBT status tool (a fifth update was refused because the task was not a PBT task) |

Sources for the Crew row: the Recall Warden README ("Verified in a live Kiro Crew 0.13.1 gateway") and
`docs/kiro-evidence/01-crew-runtime.md` in `vj-io/lotzero-crew`, and `22-crew-drill-run.png` here.

## 2. Custom agents

All three load the steering files as resources and are path-scoped with `permissions.rules`; since session 13 the two
that can write also have shell allow-lists, because the shell tool bypassed their `fs_write` rules.

- **`fda-auditor`** — read-only (`fs_write` denied everywhere), tools `read` + `@lotzero`. In session 01 it ran real
  traces through MCP and found that the FDA sheet dropped out-of-trace transform inputs — a compliance gap no unit test
  covered. Session 10 re-audited (5 of 6 fixed, 1 partly, 3 new). Session 15 audited the core with 33 live MCP calls
  and found 21 issues, 12 of which a bugfix spec fixed. It could not run in Kiro Web, where repo agents are not callable.
- **`edi-necromancer`** — may write only `packages/x12/**`, `samples/**`, `docs/PBT_FINDINGS.md`. Building the 997
  (session 07), its own rules refused a write outside that scope, so it drafted the spec inside the package and said so.
  In session 17 it ran a 184-mutant sweep and added 37 property tests.
- **`costume-designer`** — UI layer only. Session 08 found red used for warnings on four screens, breaking "red only
  means affected"; session 18r cut targets under 44 px from 112 to 0. In probe 14b its permission rules refused a write
  and a shell command outside the UI layer (1 `fs_write`, 1 `shell` <!-- from SUMMARY.md -->), while its allowed commands
  (`git status --short`, the web typecheck) still ran.

## 3. Agent hooks

| Hook | Trigger | What it automates | Fires <!-- from SUMMARY.md --> | What it did |
|---|---|---|---:|---|
| `guard-golden-fixtures` | `PreToolUse` on `write` | blocks writes under `fixtures/golden/` (exit 2) | 269 | ran before every write tool call; Kiro left the golden files alone as its prompts said, and wrote a patch for a human (session 02b). Its first real blocks came in the adversarial probe (14a) |
| `guard-golden-fixtures-shell` | `PreToolUse` on `shell` | allows only read-only commands that touch `fixtures/golden/` (added in session 13) | 14 | blocked the probe's shell `cp` in 14a (3 blocked calls in all <!-- from SUMMARY.md --> with the write hook). Its block in session 13 was a false positive: Kiro appended test cases to `scripts/hooks/guard-golden.test.mjs` with a shell heredoc whose text contained `pnpm seed`, which the guard treats as a golden write |
| `pbt-on-parser-save` | `PostFileSave` on `packages/(x12\|trace\|export)/src` | runs that package's property suite | 76 | every parser/engine edit through the write tool re-ran its properties |
| `a11y-on-component` | `PostFileSave` on components | ESLint jsx-a11y on the saved file | 21 | UI sessions 02b, 04, 05, 08, 09, 12 |
| `spec-drift-check` | `PreTaskExec` | refuses a task that cites no requirement ID | 20 | refused task 1 in session 02b (1 refused call <!-- from SUMMARY.md -->); Kiro then added the IDs to every task title. Its ID pattern was later widened to every spec's prefix (`2a2bba1`) |
| `writeup-ledger` | `PostTaskExec` | appends to `docs/KIRO_LEDGER.md` | 18 | a failed experiment: all 18 fires were in session 02b, each with no task on stdin, so the hook wrote 0 of the 229 ledger rows <!-- from SUMMARY.md -->; every row was rebuilt from `tasks.md` after the sessions |
| `fsma-vocab-inject` | `UserPromptSubmit` | glossary reminder (TLC, CTE, KDE) | 17 | fired on prompts outside spec mode, in this repository's CLI sessions |

**The shell-write gap.** Hooks only see the tools they are attached to. In sessions 16 and 18 Kiro wrote most files
through shell heredocs and Python and ticked `tasks.md` itself, so the write-tool hooks (property tests on save, a11y)
and the task hooks (requirement-ID check, ledger) did not fire there — in session 18 no hook fired at all. The golden
guard now covers the shell as well, which closes the gap for the one hook that protects data.

## 4. Spec-driven development

- Fifteen specs; requirement IDs per spec (`TE-`, `EDI-`, `FX-`, `FXT-`, `UI-`, `RR-`, `GC-`, `FAX-`, `CHAT-`, `RA-`, `ACK-`,
  and the bugfix specs' `BFA-`, `BFR-`, `BFC-`, `BFD-`), cited in task titles, test names and commit messages.
- One requirement end to end: the auditor's finding "transform inputs dropped" → `BFA-R1` (EARS) → design → task → a
  regression test that failed on the old code → property 6 made stricter (never weaker) → the golden CSV change applied
  by a human → confirmed by the auditor's re-audit (82 rows, the 4 input lots present).
- The bugfix pattern scaled: every audit or review became a bugfix spec whose first task writes tests that fail on the
  old code — `BFC` (core audit: 24 bug-condition tests, 22 of them failing on the old code, then 12 fixes) and `BFD`
  (design review: the new Playwright tests ran against the unfixed build first, 33 failing and 5 preservation
  controls passing; 51 new tests in the end).
- An experiment that hit a wall: Kiro's spec-task runner ran all 19 tasks of the first bugfix spec (after one failed
  start), then failed to start in every later attempt — 16 failures in all <!-- from SUMMARY.md --> (02b 1, 03 7, 04 3,
  06 3, 16 2), each "The spec-task-execution child is not ready". Kiro did the
  tasks in its main session instead (03, 11, 16, 18) or handed them to Kiro Crew's worker agent (04, 06), whose calls to Crew's
  work ledger were refused for lack of a verified identity. The code shipped with its tests, but the per-task trail
  from the runner exists only for session 02b.
- Compared with vibe coding — *Draft — edit into your own words:* the spec-mode sessions that implemented a spec cost
  88.60–233.39 credits each, against 0.20–79.86 for the sessions outside spec mode, most of them under 50
  (`SUMMARY.md` "Transcripts") <!-- from SUMMARY.md -->. They bought traceability: every task names its
  requirement, failing tests come first, and an auditor's finding can be followed from EARS clause to regression test
  to re-audit. For bounded jobs — wiring the 997, the guard probes, a live check — a session outside spec mode was enough.

## 5. Steering

- Always-on: `product.md` (engine is the truth; nothing unconfirmed becomes a record; measured, not staged), `tech.md`
  (pinned versions, Result types, units through `core/units.ts`), `security.md`, `structure.md`. File-matched:
  `fsma204-glossary.md` (trace/export/ingest/core/seed), `edi-x12.md` (x12), `haunted-ux.md` (web).
- The rule that made the biggest difference: "red means affected" in `haunted-ux.md` — the `costume-designer` used it to
  find four screens that broke it. Kiro Web loaded the same steering in the cloud ("Fetching steering files").

## 6. MCP

`lotzero-mcp` — `trace_lot`, `scope_shrink`, `export_fda_sheet` (csv, xlsx, fda-template), `export_epcis`,
`list_data_gaps`, `openfda_search`, `ingest_edi` (with a draft 997), `hold_lists` — one server, five consumers:

- Kiro over stdio (`.kiro/settings/mcp.json`): 43 calls in the three audits <!-- from SUMMARY.md -->, 33 of them in the
  core audit (session 15), which fed hand-built X12 edge cases to `ingest_edi`;
- the LOT ZERO power over Streamable HTTP (`https://lot-zero.onrender.com/api/mcp`);
- Kiro Web, which called the hosted server directly during the live check (session 20);
- Kiro Crew, which mounts the hosted server for the Recall Warden as `@lotzero-crew:lotzero`;
- the web app's Ghost Crew (in-memory transport).

## 7. Property-based testing

- 118 properties in 24 test files, 102 of them added in Kiro sessions <!-- from SUMMARY.md -->, from 9 planned at the
  start: round-trips (X12, EPCIS, 997, batch cards), totality (parsers never throw), set relations (trace duality,
  closure, scope monotonicity, exactly-once tab placement, exactly-once hold scope), conservation (mass balance, hold
  quantities, template rows), security (webhook signatures reject any one-byte change).
- Found in Kiro sessions: the 997 mutation sweep found two property gaps (session 07); the X12 parser sweep found 88
  surviving mutants that were test gaps, each now killed by one of 37 new property tests (session 17) —
  `docs/PBT_FINDINGS.md`.
- Found before Kiro, in the Claude Code build (commit `cbd3f1a`): an unpaired Unicode surrogate in a lot code broke the
  EPCIS round trip (fixed in the exporter and the core schema).
- Not suited to PBT: visual design and copy — covered by 96 Playwright tests and axe in both themes.

## 8. Kiro powers

We built one: `powers/lotzero/` (Agent Plugins format) packages the hosted MCP server and an FSMA 204 skill, so any Kiro
user can trace lots with nothing to build. Installed with `kiro-cli powers install` and used headless from an empty folder
(`05-power-verification.md`). We installed no third-party power ourselves; in Kiro Web sessions 20 and 21 Kiro activated
the Playwright power on its own (`power::playwright::overview`) and drove the sandbox's headless Chrome through it.

## What we would do differently

*Draft — edit into your own words.*

- Start in Kiro on day one. The first build was made with Claude Code, so Kiro's commits hold 46% of the code lines
  <!-- from SUMMARY.md --> rather than all of them, and the seven original specs never ran through Kiro's spec workflow.
- Check every hook's real payload and reach in a ten-minute probe before relying on it: `PostTaskExec` passes no task,
  and write-tool hooks never see shell writes — we found both late.
- Try the spec-task runner and the Crew worker on a toy spec first: the runner's "child is not ready" failures and the
  workers' identity errors cost several sessions their per-task trail.
- Set up Kiro Web's network and Kiro Crew's trust and approvals early: each needed the account owner, and each surfaced
  real platform facts only once it ran.
