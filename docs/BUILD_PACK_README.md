# LOT ZERO — Kiroween 2026 build pack

> **Find Patient Zero. Exorcise the recall.**
> Category: **Frankenstein** · Deadline: **Fri 4 Dec 2026, 2:00 PM PT (Sat 5 Dec, 3:30 AM IST)**

This pack is everything needed to build and submit LOT ZERO in one pass.
Unzip it into an empty git repo: the `.kiro/` folder, `supabase/`, `samples/` and `docs/` are already in their final locations.

## Read in this order

| # | File | What it is |
|---|------|-----------|
| 1 | `GOAL.md` | The goal, success criteria and definition of done. One page. |
| 2 | `PRD.md` | Full product requirements. |
| 3 | `docs/ARCHITECTURE.md` | Stack, components, data model, API contracts, MCP tools. |
| 4 | `ONE_SHOT_PROMPT.md` | The prompt to paste into Kiro to build it. |
| 5 | `docs/BUILD_PLAN.md` | Day-by-day plan to the deadline, with cut lines. |
| 6 | `docs/IDEA_SELECTION.md` | Why this idea: scoring table and adversarial reviews. |

## Everything else

| Path | Purpose |
|------|---------|
| `.kiro/steering/` | 7 steering files (product, tech, structure, FSMA 204 glossary, X12 notes, UX, security) |
| `.kiro/specs/` | 7 specs, each with `requirements.md` (EARS), `design.md`, `tasks.md` |
| `.kiro/hooks/`, `.kiro/agents/`, `.kiro/settings/` | Draft hooks, custom agents, MCP config — **read `.kiro/README.md` first** |
| `supabase/migrations/0001_init.sql` | Schema plus recursive trace functions |
| `samples/` | Synthetic X12 856, CSV and fax text for tests and the demo |
| `docs/PBT_PLAN.md` | 9 property-based tests |
| `docs/SEED_DATA_SPEC.md` | Deterministic demo supply chain |
| `docs/FDA_EXPORT_COLUMNS.md` | Sortable-spreadsheet column set |
| `docs/CREW_APP.md` | The separate `lotzero-crew` repo |
| `docs/DEMO_SCRIPT.md` | 2:50 video script and shot list |
| `docs/DEVPOST_SUBMISSION.md` | Draft submission text |
| `docs/KIRO_WRITEUP_TEMPLATE.md` | "How Kiro was used" skeleton, filled from real logs |
| `docs/SOCIAL_AND_BLOG.md` | Bonus-prize outlines |
| `docs/COMPLIANCE_CHECKLIST.md` | Every rule mapped to a checkbox |
| `docs/PRIOR_WORK_DISCLOSURE.md` | Required disclosure file |
| `LICENSE` | MIT |

## Three things that can lose this before judging

1. **Build it in Kiro.** The rules say insufficient use of Kiro is a disqualifier. Other AI tools can assist, but specs, hooks, steering, agents and the task runs must be real Kiro work, and `.kiro/` must be committed and never gitignored.
2. **Nothing from your employer.** No production code, data, supplier names or screenshots. All data here is synthetic.
3. **Do not invent results.** The trace time, the stores affected, the PBT counterexamples and the hook-fire counts in the video and write-up must be whatever the build actually produced.

## Unverified items (check on Day 0–1)

- Kiro hook/agent JSON schemas and the Kiro Crew `app.json` format — the files here are drafts written from the research notes; validate against current kiro.dev docs.
- Current package versions — pin on Day 1 in `.kiro/steering/tech.md`.
- FDA sortable-spreadsheet template — reconcile `docs/FDA_EXPORT_COLUMNS.md` with FDA's published template.
- WhatsApp Cloud API test-number limits (P1 feature; Telegram is the fallback).
