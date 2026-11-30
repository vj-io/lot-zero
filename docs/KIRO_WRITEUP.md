# How we used Kiro — LOT ZERO

Every number below is counted, not typed: from the Kiro CLI session transcripts in `docs/kiro-evidence/sessions/`
(`--output-format stream-json`), the spec folders in `.kiro/specs/`, the build ledger `docs/KIRO_LEDGER.md` and the git
history, all summarised in `docs/kiro-evidence/SUMMARY.md` by `node scripts/kiro-evidence.mjs`. Numbers marked with an
HTML comment come from that file and are refreshed by re-running the script.

**Honest scope.** The first implementation was written with Claude Code from the same `.kiro/` specs and steering
(`docs/PRIOR_WORK_DISCLOSURE.md`). Kiro came in after that: it audited the build twice, ran five specs through its spec
workflow (three features, two bugfixes), built the 997 acknowledgement and the LOT ZERO power, reviewed the UI and
hardened production. Commits made from Kiro's work carry a `Built-with: Kiro CLI` trailer, so its share can be counted:

| Kiro's share (git) | Kiro | All | Share |
|---|---:|---:|---:|
| Commits | 12 | 53 | 23% <!-- from SUMMARY.md --> |
| Code lines added (`.ts .tsx .mjs .js .cjs .css`) | 10,502 | 27,308 | 38% <!-- from SUMMARY.md --> |
| Property tests added (`fc.assert(` calls) | 52 | 68 | 76% <!-- from SUMMARY.md --> |
| SHALL lines in the specs' `requirements.md` (Kiro: the 6 specs Kiro created) | 318 | 421 | 76% <!-- from SUMMARY.md --> |

## Summary

| Feature | Count | Evidence |
|---|---|---|
| Kiro CLI (v3, headless) | 12 sessions in 13 recorded runs <!-- from SUMMARY.md --> (session 02 was resumed as 02b), plus one power-verification run without a stream-json transcript | `sessions/*.jsonl.gz`, `SUMMARY.md`, `05-power-verification.md` |
| Credits | 1,014.44 <!-- from SUMMARY.md --> summed from the 13 transcripts' metering, plus 0.95 for the power-verification run | `SUMMARY.md`; the account dashboard showed 971.18 / 4,000 in the screenshot saved on 30 Nov (`credits-2026-11-30.png`), less than the transcripts' own metering, so we report the metering |
| Specs | 13; 6 created in Kiro — 5 by Kiro's spec workflow (`.config.kiro`), 1 by the `edi-necromancer` agent | `.kiro/specs/*`, `SUMMARY.md` "Specs" |
| Requirements | 421 SHALL lines in the 13 specs' `requirements.md`, 318 of them in the 6 specs Kiro created <!-- from SUMMARY.md --> | `.kiro/specs/*/requirements.md` |
| Spec tasks | 190 ticked in the 5 workflow specs <!-- from SUMMARY.md --> (one ledger row each) + 14 in `edi-997-ack` | `docs/KIRO_LEDGER.md`, `tasks.md` files |
| Sub-agent calls | 57 <!-- from SUMMARY.md -->: 18 spec-writing (requirements, design, tasks) · 19 spec-task runs completed · 14 spec-task runs that failed to start · 6 runs of Kiro Crew's worker agent | `SUMMARY.md` "Totals" |
| Property-based tests | 68 `fc.assert` properties in 18 files, 52 added by Kiro <!-- from SUMMARY.md -->; 9 were planned at the start | `**/*.pbt.test.ts`, `docs/PBT_PLAN.md`, `docs/PBT_FINDINGS.md` |
| Hooks | 6 — fired 386 times <!-- from SUMMARY.md --> (golden-file guard 248 · PBT on save 72 · a11y lint 21 · requirement-ID check 20 · ledger 18 · glossary reminder 7); 1 task refused, 0 writes blocked <!-- from SUMMARY.md --> | `SUMMARY.md` "Totals" |
| Steering files | 7 (4 always-on, 3 file-matched) | `.kiro/steering/*` |
| Custom agents | 3, all used | `fda-auditor` (2 sessions), `edi-necromancer` (1), `costume-designer` (1) |
| MCP | 1 server, `lotzero-mcp`, 8 tools — 10 calls by Kiro over stdio in the two audits <!-- from SUMMARY.md -->, and over HTTP through the power | `packages/mcp-server`, `.kiro/settings/mcp.json`, `powers/lotzero/` |
| Powers | 1 built and installed: the LOT ZERO power | `powers/lotzero/`, `docs/kiro-evidence/05-power-verification.md` |

## The Kiro sessions (what the credits bought)

| # | Session | Kiro features | Outcome |
|---|---|---|---|
| 01 | Audit trace + export against the golden scenario | custom agent `fda-auditor` (read-only) · MCP `trace_lot`, `scope_shrink`, `export_fda_sheet`, `list_data_gaps` · steering | trace matched golden exactly; **6 findings**, the worst: transform inputs outside the trace were missing from the FDA sheet (1,040 lb of input lots) — `01-fda-auditor-findings.md` |
| 02 / 02b | Bugfix spec from those findings (one session, resumed) | spec mode: 4 spec-writing sub-agents, 19 tasks run by Kiro's spec-task runner · 5 PBT status updates · 5 of the 6 hooks fired | all 6 fixed with regression tests; Kiro left `fixtures/golden/` alone, as the prompt and spec required, and wrote a reviewed patch (78 → 82 rows) that a human applied |
| 03 | FDA official template export | spec mode · 40 tasks <!-- from SUMMARY.md --> · 8 properties | one tab per CTE with FDA's headers and order, `mm/dd/yyyy`; property: every sortable row lands on exactly one tab |
| 04 | Spirit Line chat intake | spec mode · 70 tasks <!-- from SUMMARY.md --> · 16 properties · tasks delegated to Kiro Crew's worker | Telegram/WhatsApp webhooks (constant-time signature checks), batch-card parser, authenticated inbox, public simulated-message demo, human confirmation |
| 05 | LOT ZERO Kiro Power + `/kiro` page | powers · MCP | power installed with `kiro-cli powers install` in an empty folder and traced `TLC-ROM-0412` over the hosted MCP server; first headless try failed on tool-approval names, recorded and fixed — `05-power-verification.md` |
| 06 | Recall action pack (hold lists) | spec mode · 42 of 47 tasks ticked <!-- from SUMMARY.md --> · 9 properties · tasks delegated to Kiro Crew's worker | per-DC/store pull lists, CSV + printable sheets, `hold_lists` MCP tool |
| 07 | X12 997 acknowledgements | custom agent `edi-necromancer` (writes limited to `packages/x12`) · 10 properties | its permissions kept it out of `.kiro/`, so it drafted the spec in the package for a human to move; its own mutation sweep found and closed two test gaps |
| 08 | Design and accessibility review | custom agent `costume-designer` (UI layer only) · Playwright | 17 findings fixed: red reserved for "affected", 44 px targets, one primary per panel — before/after in `08-design-review/` |
| 09 | 997 in the product | default agent | draft 997 from the X12 route and MCP, download in the Intake review, Playwright downloads it |
| 10 | Re-audit | `fda-auditor` · MCP incl. `hold_lists`, `export_fda_sheet` (fda-template) | 5 of 6 first findings fixed, 1 partly; 3 new findings — `10-fda-auditor-reaudit.md` |
| 11 | Bugfix spec from the re-audit | spec mode · 19 tasks <!-- from SUMMARY.md --> · 3 properties | hold lists count per shipment, GLN as TLC Source (chat and fax), blank dates, confirmation gate proven at the routes |
| 12 | Production hardening | default agent | nightly 2,000-run PBT soak, live smoke every 6 h (8/8 on the live demo), map targets 44 px — and found two real map bugs (toggles ignored taps; map never refit) |

Per-run credits, tool calls and hook fires are in `SUMMARY.md` ("Runs"). Property counts per session are the
`fc.assert(` calls added in that session's commit.

## 1. Kiro IDE, CLI, Web, Crew — how they differed

| Surface | What we used it for | Best at | Fell short |
|---|---|---|---|
| CLI (v3, headless) | every session above, run from scripts with `--no-interactive`, custom agents, spec mode, `--output-format stream-json` | repeatable, scriptable sessions whose full transcript is evidence; it loads the same steering, hooks, agents and MCP config as the IDE | spec mode pauses after requirements even headless — resume the session with `--resume-id`; the v2 engine cannot load workspace agents (use `--v3`); the spec-task runner failed to start 14 times <!-- from SUMMARY.md --> ("child is not ready") in sessions 03, 04 and 06 |
| Crew | Kiro Crew 0.13.1 installed (`kiro-cli crew --yes doctor`); the Recall Warden app is installed, and enabling it waits on the account owner's trust decision. In sessions 04 and 06, when the spec-task runner would not start, Kiro handed spec tasks to Crew's worker agent | install validation caught two real manifest problems (crons need `permissions.cron`; manifest shell steps are blocked until the app is trusted); the 6 worker runs <!-- from SUMMARY.md --> implemented their tasks | all 5 of the workers' calls to Crew's work ledger (`@kirocrew-work/work_brief`) failed "identity could not be verified", so the workers took the task from the brief alone; their runs left no transcript in this repo <!-- pending round 2 --> |
| Web (cloud) | GitHub connected on 30 Nov (the Kiro Agent app is installed on `vj-io/lot-zero` and `vj-io/lotzero-crew` only); a first cloud session ran on this account (`kiro-cli chat --cloud --repo vj-io/lot-zero`, session `a4f408d3-2c11-473b-b11b-351bbb8521d6`) | starting a session on the repo from the CLI | the sandbox's default network setting ("Repository access only") blocked `registry.npmjs.org`, so it could not install dependencies or run tests; changing that is the account owner's setting <!-- pending round 2 --> |
| IDE | not used: the CLI's v3 engine loads the same `.kiro/` folder | — | because the IDE was not used, its spec "Correctness" (property-based testing) feature was not used either; our properties are fast-check tests written in spec tasks |

## 2. Custom agents

All three load the steering files as resources and are path-scoped with `permissions.rules`.

- **`fda-auditor`** — read-only (`fs_write` denied everywhere), tools `read` + `@lotzero`. Incident: in session 01 it ran
  real traces through MCP and found that the FDA sheet dropped out-of-trace transform inputs — a compliance gap no unit
  test covered. In session 10 it re-audited, confirmed 5 of its 6 findings fixed (1 partly) and found 3 more.
- **`edi-necromancer`** — may write only `packages/x12/**`, `samples/**`, `docs/PBT_FINDINGS.md`. Incident: building the
  997, it hit its own write boundary at `.kiro/`, drafted the spec inside the package and said so — the scoping worked as
  designed.
- **`costume-designer`** — UI layer only. Incident: it found red used for warnings and errors on four screens, breaking
  the product's "red only means affected" rule, and fixed it with a neutral warn style.

## 3. Agent hooks

| Hook | Trigger | What it automates | Fires in Kiro sessions | What it did |
|---|---|---|---:|---|
| `guard-golden-fixtures` | `PreToolUse` on `write` | blocks writes under `fixtures/golden/` (exit 2) | 248 <!-- from SUMMARY.md --> | ran before every write; it never had to block one (0 `PreToolUse` blocks in the transcripts <!-- from SUMMARY.md -->): Kiro left the golden files alone, as its prompts and specs said, and wrote a patch for a human (session 02b) <!-- pending round 2: block probe --> |
| `pbt-on-parser-save` | `PostFileSave` on `packages/(x12\|trace\|export)/src` | runs that package's property suite | 72 <!-- from SUMMARY.md --> | every parser/engine edit re-ran its properties |
| `a11y-on-component` | `PostFileSave` on components | ESLint jsx-a11y on the saved file | 21 <!-- from SUMMARY.md --> | UI sessions 02b, 04, 05, 08, 09, 12 |
| `spec-drift-check` | `PreTaskExec` | refuses a task that cites no requirement ID | 20 <!-- from SUMMARY.md --> | refused task 1 in session 02b (1 refused call <!-- from SUMMARY.md -->); Kiro then added the requirement IDs to every task title |
| `writeup-ledger` | `PostTaskExec` | appends to `docs/KIRO_LEDGER.md` | 18 <!-- from SUMMARY.md --> | all 18 fires were in session 02b, each with no task on stdin, and it did not fire in the other spec sessions; the script now reads newly ticked tasks from the spec's `tasks.md`, and the ledger's rows were rebuilt that way after the sessions |
| `fsma-vocab-inject` | `UserPromptSubmit` | glossary reminder (TLC, CTE, KDE) | 7 <!-- from SUMMARY.md --> | fired once in each run outside spec mode, never in the spec-mode runs |

## 4. Spec-driven development

- Thirteen specs; requirement IDs per spec (`TE-`, `EDI-`, `FX-`, `FXT-`, `UI-`, `RR-`, `GC-`, `FAX-`, `CHAT-`, `RA-`, `ACK-`,
  `BFA-`, `BFR-`), cited in task titles (enforced by a hook), test names and commit messages.
- One requirement end to end: the auditor's finding "transform inputs dropped" → `BFA-R1` (EARS) → design: one row per
  (event, TLC, role, unit), inputs taken from the dataset while the engine still decides scope → task → a regression test
  that failed on the old code → property 6 made stricter (never weaker) → the golden CSV change applied by a human →
  confirmed by the auditor's re-audit (82 rows, the 4 input lots present).
- A mid-build change the specs absorbed: per-shipment hold-list matching (`BFR-R1`) changed an assumption in the
  recall-action-pack spec; Kiro updated that spec's requirements and design instead of only the code.
- An experiment that hit a wall: Kiro's spec-task runner (the `spec-task-execution` sub-agent) ran all 19 tasks of the
  first bugfix spec, but in sessions 03, 04 and 06 it failed to start every time (14 failures <!-- from SUMMARY.md -->,
  "The spec-task-execution child is not ready"). In session 03 Kiro then implemented the 40 tasks in its main session and
  ticked them in one edit at the end; in sessions 04 and 06 it delegated the tasks to Kiro Crew's worker agent instead
  (6 runs <!-- from SUMMARY.md -->), whose calls to Crew's work ledger were all refused for lack of a verified identity.
  The code shipped and its tests pass, but the per-task trail we wanted from the runner exists only for session 02b.
- Compared with vibe coding — *Draft — edit into your own words:* the spec-mode runs cost more (105–233 credits each
  for 02b, 03, 04, 06 and 11, against 42–80 for the runs outside spec mode: 05, 07, 08, 09 and 12 — `SUMMARY.md`
  "Runs") <!-- from SUMMARY.md -->, and bought traceability: every task names its requirement, the hook refuses one that
  does not, and the auditor's finding can be followed from EARS clause to regression test to re-audit. For small, bounded
  changes (wiring the 997 into the product, production hardening) a session outside spec mode was enough.

## 5. Steering

- Always-on: `product.md` (engine is the truth; nothing unconfirmed becomes a record; measured, not staged), `tech.md`
  (pinned versions, Result types, units through `core/units.ts`), `security.md`, `structure.md`. File-matched:
  `fsma204-glossary.md` (trace/export/ingest/core/seed), `edi-x12.md` (x12), `haunted-ux.md` (web).
- The rule that made the biggest difference: "red means affected" in `haunted-ux.md` — the `costume-designer` used it to
  find four screens that broke it.

## 6. MCP

`lotzero-mcp` — `trace_lot`, `scope_shrink`, `export_fda_sheet` (csv, xlsx, fda-template), `export_epcis`,
`list_data_gaps`, `openfda_search`, `ingest_edi` (with a draft 997), `hold_lists` — one server, four consumers: Kiro over
stdio (`.kiro/settings/mcp.json`; the auditor's sessions), the LOT ZERO power over Streamable HTTP
(`https://lot-zero.onrender.com/api/mcp`), the web app's Ghost Crew (in-memory transport) and the Recall Warden Crew app
(its drill has run from Node against the hosted server; inside Crew it waits to be enabled).

## 7. Property-based testing

- 68 properties in 18 files, 52 of them added in Kiro sessions <!-- from SUMMARY.md -->, from 9 planned at the start:
  round-trips (X12, EPCIS, 997, batch cards), totality (parsers never throw), set relations (trace duality, closure, scope
  monotonicity, exactly-once tab placement, exactly-once hold scope), conservation (mass balance, hold quantities,
  template rows), security (webhook signatures reject any one-byte change).
- Found in Kiro sessions: the `edi-necromancer`'s mutation sweep on the 997 code found two property gaps (mixed
  accept/reject groups never generated; no delimiter injected into 997 values) and closed both — `docs/PBT_FINDINGS.md`.
- Found before Kiro, in the Claude Code build (commit `cbd3f1a`): an unpaired Unicode surrogate in a lot code broke the
  EPCIS round trip (fixed in the exporter and the core schema) — `docs/PBT_FINDINGS.md`.
- Not suited to PBT: visual design and copy — covered by Playwright and axe in both themes.

## 8. Kiro powers

We built one: `powers/lotzero/` (Agent Plugins format) packages the hosted MCP server and an FSMA 204 skill, so any Kiro
user can trace lots with nothing to build. Installed with `kiro-cli powers install` and used headless from an empty folder
(`05-power-verification.md`). No third-party powers were installed.

## What we would do differently

*Draft — edit into your own words.*

- Start in Kiro on day one. The first build was made with Claude Code, so Kiro's commits hold 38% of the code lines
  <!-- from SUMMARY.md --> rather than all of them, and the seven original specs never ran through Kiro's spec workflow.
- Check every hook's real payload in a ten-minute probe before relying on it: `PostTaskExec` passes no task on stdin,
  so the ledger had to be rebuilt from `tasks.md` after the sessions.
- Try the spec-task runner and the Crew worker on a toy spec first: the runner's "child is not ready" failures and the
  workers' identity errors cost three sessions their per-task trail.
- Set up Kiro Web's network access and Crew's trust decision early, not in the last week.
