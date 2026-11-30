# Kiro playbook — planned vs what happened

**Why this file exists.** The rules disqualify "insufficient use of Kiro", judges score how thoroughly and skilfully
Kiro was used, and the write-up must describe what really happened. The first build of this repository was made with
Claude Code (disclosed in `docs/PRIOR_WORK_DISCLOSURE.md`). This playbook was written after that build to plan the Kiro
work, each feature used for a real reason and leaving evidence. It is kept with what actually happened next to each
step. The full account is `docs/KIRO_WRITEUP.md`; the counts are in `docs/kiro-evidence/SUMMARY.md` (regenerate with
`node scripts/kiro-evidence.mjs`).

The biggest change from the plan: **the work ran in the Kiro CLI (v3, headless), Kiro Web and Kiro Crew, not the IDE.**
The CLI loads the same `.kiro/` folder, and its `--output-format stream-json` transcripts became the evidence instead of
screenshots.

| Step | Planned | What happened |
|---|---|---|
| 0. Setup | Open the folder in the Kiro IDE, trust it, screenshot steering, hooks and the MCP panel. | No IDE. The CLI v3 loaded steering, hooks, the three agents and `lotzero` MCP; the v2 engine could not load workspace agents (`--v3` fixed it). Findings: `docs/build/kiro-facts.md` ("Verified in use"). |
| 1. MCP | Ask Kiro chat to trace `TLC-ROM-0412` through the `lotzero` tools. | Done inside the audits: 43 `@lotzero` calls in sessions 01, 10 and 15 <!-- from SUMMARY.md -->, plus a trace over HTTP through the LOT ZERO power (`05-power-verification.md`), Kiro Web's live check and the Recall Warden in Kiro Crew. |
| 2. `fda-auditor` | Adversarial audit of trace and export with real traces. | Session 01: 6 findings, the worst a real FSMA gap (transform inputs dropped from the FDA sheet). Session 10 re-audited: 5 fixed, 1 partly, 3 new. Session 15 audited the core: 21 findings, 12 fixed by a bugfix spec, 9 recorded as known limitations. `01-…`, `10-…`, `15-fda-auditor-core-findings.md`. |
| 3. Spec-driven work | New specs in Kiro (requirements → design → tasks), run task by task so `spec-drift-check` and `writeup-ledger` fire; the chat-intake spec first, a bugfix spec when something fails, X12 810 if credits remain. | Seven specs ran through Kiro's spec workflow: four bugfix specs (from the three audits and the second design review), FDA template export, chat intake and the recall action pack — 229 tasks ticked <!-- from SUMMARY.md -->. The spec-task runner ran the first bugfix spec's 19 tasks, then failed to start in every later attempt (16 failures <!-- from SUMMARY.md -->); Kiro did the tasks in its main session or handed them to Kiro Crew's worker. X12 810 was not started. |
| 4. Hooks | Show each hook firing; ask Kiro to edit a golden file so the write is blocked. | All fired, 435 times <!-- from SUMMARY.md -->; session 13 added a shell matcher to the golden guard (seven hooks now). `spec-drift-check` refused a task with no requirement ID. The deliberate block test ran as an adversarial probe (14a): the guard blocked both the write tool and a shell `cp` into `fixtures/golden/` (3 blocked calls in all <!-- from SUMMARY.md -->). `PostTaskExec` passed no task, and when Kiro wrote through the shell (sessions 16, 18) the write and task hooks did not fire, so the ledger is rebuilt from `tasks.md`. |
| 5. Kiro CLI | Run the auditor headless once and compare with the IDE. | The CLI became the main surface: 21 sessions in 29 runs <!-- from SUMMARY.md -->, all headless. |
| 6. Kiro Web | Give Kiro Web one long async task and merge its PR. | Four cloud sessions (started with `kiro-cli chat --cloud --repo`), three in parallel, each ending in a merged pull request: a spec reconcile, a live check of the deployed app, and the Recall Warden's history page. The first probe was blocked from `registry.npmjs.org` by the sandbox's default network until the owner widened it. `19-spec-reconcile.md`, `20-web-live-check.md`. |
| 7. Kiro Crew | Install Crew and the Recall Warden, run a drill, iterate on the app in Crew. | Crew 0.13.1 with the Recall Warden, trusted by the owner on 30 Nov; drills ran on a live gateway and found three real bugs, fixed by Claude Code (`c00625a`) and Kiro session 22 (`be69c9c`); after the fix the read-only steps ran unattended (`22-crew-drill-run.png`). Its install validation caught two manifest problems. Separately, Kiro used Crew's worker agent for spec tasks in sessions 04 and 06 (6 runs <!-- from SUMMARY.md -->). |
| 8. Powers | Install a third-party power that earns its place. | We built and installed our own instead: the LOT ZERO power (hosted MCP + FSMA 204 skill), verified headless from an empty folder. No third-party power was installed. |
| 9. Write-up | Fill `docs/KIRO_WRITEUP.md` from the ledger, PBT findings and screenshots. | Filled from the transcripts, specs and git through `SUMMARY.md`; the two parts that need the author's own words are marked as drafts. |
