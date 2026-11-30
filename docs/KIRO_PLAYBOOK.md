# Kiro playbook — planned vs what happened

**Why this file exists.** The rules disqualify "insufficient use of Kiro", judges score how thoroughly and skilfully
Kiro was used, and the write-up must describe what really happened. The first build of this repository was made with
Claude Code (disclosed in `docs/PRIOR_WORK_DISCLOSURE.md`). This playbook was written after that build to plan the Kiro
work, each feature used for a real reason and leaving evidence. It is kept with what actually happened next to each
step. The full account is `docs/KIRO_WRITEUP.md`; the counts are in `docs/kiro-evidence/SUMMARY.md` (regenerate with
`node scripts/kiro-evidence.mjs`).

The biggest change from the plan: **every session ran in the Kiro CLI (v3, headless), not the IDE.** The CLI loads the
same `.kiro/` folder, and its `--output-format stream-json` transcripts became the evidence instead of screenshots.

| Step | Planned | What happened |
|---|---|---|
| 0. Setup | Open the folder in the Kiro IDE, trust it, screenshot steering, hooks and the MCP panel. | No IDE. The CLI v3 loaded steering, hooks, the three agents and `lotzero` MCP; the v2 engine could not load workspace agents (`--v3` fixed it). Findings: `docs/build/kiro-facts.md` ("Verified in use"). |
| 1. MCP | Ask Kiro chat to trace `TLC-ROM-0412` through the `lotzero` tools. | Done inside the audits: 10 `@lotzero` calls in sessions 01 and 10 <!-- from SUMMARY.md -->, plus a trace over HTTP through the LOT ZERO power (`05-power-verification.md`). |
| 2. `fda-auditor` | Adversarial audit of trace and export with real traces. | Session 01: 6 findings, the worst a real FSMA gap (transform inputs dropped from the FDA sheet). Session 10 re-audited: 5 fixed, 1 partly, 3 new. `01-fda-auditor-findings.md`, `10-fda-auditor-reaudit.md`. |
| 3. Spec-driven work | New specs in Kiro (requirements → design → tasks), run task by task so `spec-drift-check` and `writeup-ledger` fire; the chat-intake spec first, a bugfix spec when something fails, X12 810 if credits remain. | Five specs ran through Kiro's spec workflow: two bugfix specs (from each audit), FDA template export, chat intake and the recall action pack — 190 tasks ticked <!-- from SUMMARY.md -->. The spec-task runner ran the first bugfix spec's 19 tasks, then failed to start in three sessions (14 failures <!-- from SUMMARY.md -->); Kiro carried on in its main session or handed tasks to Kiro Crew's worker. X12 810 was not started. |
| 4. Hooks | Show each hook firing; ask Kiro to edit a golden file so the write is blocked. | All six fired, 386 times <!-- from SUMMARY.md -->. `spec-drift-check` refused a task with no requirement ID. The golden-file guard never had to block (0 blocks <!-- from SUMMARY.md -->): Kiro was told not to touch the golden files and did not. The deliberate block test was not run in sessions 01–12. <!-- pending round 2: block probe --> `PostTaskExec` passed no task, so the ledger is rebuilt from `tasks.md`. |
| 5. Kiro CLI | Run the auditor headless once and compare with the IDE. | The CLI became the only surface: 12 sessions in 13 runs <!-- from SUMMARY.md -->, all headless. |
| 6. Kiro Web | Give Kiro Web one long async task and merge its PR. | GitHub connected on 30 Nov; a first cloud session ran but its sandbox's default network ("Repository access only") blocked `registry.npmjs.org`, so it could not install or test. Changing that is the account owner's setting. <!-- pending round 2 --> |
| 7. Kiro Crew | Install Crew and the Recall Warden, run a drill, iterate on the app in Crew. | Crew 0.13.1 installed; the Recall Warden is installed and waits for the owner's trust decision before it can be enabled. Its install validation caught two manifest problems. The drill has run from Node against the hosted MCP server. Separately, Kiro used Crew's worker agent for spec tasks in sessions 04 and 06 (6 runs <!-- from SUMMARY.md -->). <!-- pending round 2 --> |
| 8. Powers | Install a third-party power that earns its place. | We built and installed our own instead: the LOT ZERO power (hosted MCP + FSMA 204 skill), verified headless from an empty folder. No third-party power was installed. |
| 9. Write-up | Fill `docs/KIRO_WRITEUP.md` from the ledger, PBT findings and screenshots. | Filled from the transcripts, specs and git through `SUMMARY.md`; the two parts that need the author's own words are marked as drafts. |
