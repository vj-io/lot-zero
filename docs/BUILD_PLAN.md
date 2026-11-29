# Build plan — 24 Nov to 4 Dec 2026

Deadline: **Fri 4 Dec, 2:00 PM PT = Sat 5 Dec, 3:30 AM IST = 2:00 AM GST.** Aim to submit a full day early.

| Day | Date | Deliver | Exit check |
|----|------|---------|-----------|
| 0 | Tue 24 Nov | Confirm team and bonus eligibility. Request Kiro credits for each member. Create `lot-zero` and `lotzero-crew` repos (public, MIT). Unzip this pack, commit. Validate hook/agent JSON against Kiro docs. Social post #1. | `.kiro/` visible on GitHub; licence shown in About |
| 1 | Wed 25 Nov | Scaffold monorepo, pin versions, `packages/core`, migration applied, seed generator. Review the three core specs in Kiro. | `pnpm seed` loads a chain; counts match spec |
| 2 | Thu 26 Nov | Trace engine + PBT 3, 4, 5, 9. X12 parser + PBT 1, 2. Hooks firing. | properties green; first findings logged |
| 3 | Fri 27 Nov | FDA sheet + EPCIS export + PBT 6, 7, 8. API routes. `lotzero-mcp`. | curl a trace and download a sheet |
| 4 | Sat 28 Nov | Haunted Map, Doom Clock, demo scenario end to end. **First production deploy.** | flow A works on the public URL |
| 5 | Sun 29 Nov | Fax extraction, CSV mapper, Recall Radar. | flows B and C work |
| 6 | Mon 30 Nov | Ghost Crew panel, Scope Shrink. **P0 freeze.** | Playwright A/B/C green in CI |
| 7 | Tue 1 Dec | `lotzero-crew` app: bot, schedule, dashboard. (Credits request closes 12:00 PM PT.) | drill runs and writes a report |
| 8 | Wed 2 Dec | Design polish, accessibility, Lights On, mobile. WhatsApp if time. Bug bash on three devices as a judge would. | someone outside the team completes flow A unaided in 60 s |
| 9 | Thu 3 Dec | Record and edit video. Write-up from the ledger. Blog live. README. **Submit on Devpost.** | checklist fully ticked |
| 10 | Fri 4 Dec | Verification only. Re-submit by 10:00 AM PT if anything changed. | no new features |

## Owners (3 people)

| Track | Scope |
|-------|-------|
| Engine | `core`, `x12`, `trace`, `export`, PBT, migration |
| Experience | web app, Haunted Map, Doom Clock, theme, a11y, video capture |
| Agents & story | `mcp-server`, Ghost Crew, Crew app, Radar, write-up, blog, social |

## Cut lines

| If this slips… | …cut this |
|----------------|-----------|
| Trace engine not end to end by Day 4 | WhatsApp, Ghost Crew panel; ship X12 + CSV + Map + Export + Crew app |
| Fax extraction unreliable by Day 5 | Restrict to the curated sample faxes, keep the confirm step, say so in the README |
| Crew app blocked by tooling on Day 7 | Ship the minimum installable app with one scheduled drill; keep the web Ghost Crew |
| Polish behind on Day 8 | Drop Scope Shrink animation, keep the numbers |

Never cut: no-login demo, Lights On, the PBT suite, `.kiro/` hygiene, the video.

## Daily rhythm

- Morning: pick tasks from the active spec's `tasks.md`.
- Every task ends with a ledger line.
- Evening: deploy, run flow A on the public URL, fix before stopping.
