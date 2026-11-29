# `lotzero-crew` — the Kiro Crew app

Separate public repo under the **same GitHub account** as the main repo. Needed for the Best Kiro Crew App bonus, which is chosen only among the top 50 submissions — so it is an amplifier, not the main bet.

> The Crew app format (manifest fields, SDK package, install command, local gateway port) below comes from research notes, not verified docs. **Check current kiro.dev Crew docs on Day 7 before writing the manifest**, and correct this file.

## What it does

**Recall Warden** — a long-running bot for a QA manager.

| Capability | Behaviour |
|------------|-----------|
| Weekly mock-recall drill | Picks a random finished lot, runs a full back/forward trace through `lotzero-mcp`, exports the sheet, records time-to-trace. |
| Parallel supplier check | Launches one worker session per trading partner to list data gaps (orphan lots, missing KDEs, stale last event). Consolidates into one report. |
| Radar watch | On a schedule (or webhook if supported), checks new openFDA food enforcement reports and matches against the tenant's partners/products. On a match, runs a real trace and drafts a notice for human review. |
| Dashboard | Drill history, time-to-trace trend, open data gaps, last radar check. |
| Memory | Remembers which gaps were already reported and which partner fixed them. |

It never sends notices or files anything on its own. Every outward action is a draft for a human.

## Repo layout (draft)

```
lotzero-crew/
  app.json                  # manifest: name, version, ui entry, agents, skills, schedules, mcp
  ui/src/App.tsx            # dashboard
  agents/recall-warden.json
  agents/supplier-worker.json
  skills/mock-recall-drill.md
  skills/supplier-gap-check.md
  skills/draft-recall-notice.md
  README.md                 # one-command install, screenshots, how it uses lotzero-mcp
  LICENSE                   # MIT
```

## Skill: mock-recall-drill (content)

1. Call `trace_lot` for the chosen TLC, direction `both`. Record `durationMs`.
2. Call `scope_shrink`.
3. Call `export_fda_sheet` (xlsx) and `export_epcis`.
4. Call `list_data_gaps`.
5. Write a drill report: lot, time-to-trace, affected lots/locations, scope shrink, gaps, files. State plainly anything that failed.

## README must include

- What it is, in two sentences, and the link to the main repo.
- Install in one command; configuration (`LOTZERO_MCP_URL`).
- A screenshot of the dashboard and of a drill report.
- Which Crew features are used (app, bot, schedule, parallel workers, MCP tools) — one line each.

## Demo capture for the video (20–30 s)

Bot starts a drill → worker sessions fan out → consolidated report with the measured time-to-trace.
