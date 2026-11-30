# `lotzero-crew` — the Kiro Crew app

Separate public repo under the **same GitHub account** as the main repo. Needed for the Best Kiro Crew App bonus, which is chosen only among the top 50 submissions — so it is an amplifier, not the main bet.

> **Status (30 Nov 2026):** public at [github.com/vj-io/lotzero-crew](https://github.com/vj-io/lotzero-crew). Manifest,
> agent, skill and UI formats were checked against the kiro.dev Crew docs — see `docs/build/kiro-facts.md` ("Crew").
> Verified: manifest validation, UI build, and the drill logic run against `lotzero-mcp` (`scripts/drill.mjs`), including
> the hosted server, where it found a real bug (export links pointed at Render's internal host; fixed in `5e4f134`).
> Installed in Kiro Crew 0.13.1, whose install validation caught two manifest problems (crons need `permissions.cron`;
> shell steps wait for trust). The owner trusted the app on 30 Nov and its crons are registered. Drills on a live
> gateway: lot TLC-ROM-0412 (trace 48.18 ms; 2,544 lb at 25 stores against 76,704 lb at 40, 96.68% less; 54 data gaps;
> 3.17 credits by Crew's count), then, after the fix below, lot TLC-CSK-4390 with its read-only steps running unattended
> (trace 81.86 ms; 990 lb at 15 stores against 15,111 lb at 40, 93.45%; `docs/kiro-evidence/22-crew-drill-run.png`).
> Running it found three real bugs: Crew names an app's MCP server `<app>:<server>`, so `@lotzero` never mounted (fixed
> as `@lotzero-crew:lotzero`, commit `c00625a`, Claude Code); skills were not mapped as `skill://` resources and no
> memory tool was named; and every call waited for the owner (both fixed by Kiro CLI session 22, `be69c9c`: the four
> read-only lotzero tools are pre-approved). Exports, worker spawns and `learn_add` still need the owner's approval and
> are denied after 180 s in an unattended cron. With the owner approving the gated calls in the dashboard bell, the full drill ran end to end at 19:12 IST (lot `TLC-CSK-4390`): trace 301.57 ms, FDA sheet 47 rows, EPCIS 42 events, two `supplier-worker` sub-agents in parallel (Coldharbour Cooling 2 gaps, Fernhollow Root Co. 49), the summary saved with `learn_add`, and the record line `LZ-DRILL1|TLC-CSK-4390|301.57|2|19|93.45|54|ok`; the dashboard page (Kiro Web session 21) read it from the live cron history, and the daily radar watch ran too (0 new reports, 0 matches) (`docs/kiro-evidence/22b-crew-full-drill.png`, `22c-crew-dashboard.png`). The Crew repo's README lists what was verified and how.
> Everything below is what the app is built to do.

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

## Repo layout (as built; skills are directories)

```
lotzero-crew/
  app.json                  # manifest: name, version, ui entry, agents, skills, schedules, mcp
  ui/src/App.tsx            # dashboard
  agents/recall-warden.json
  agents/supplier-worker.json
  skills/mock-recall-drill/SKILL.md
  skills/supplier-gap-check/SKILL.md
  skills/draft-recall-notice/SKILL.md
  scripts/drill.mjs           # the same drill as a plain Node CLI over lotzero-mcp
  scripts/configure.mjs       # writes the MCP server path or URL into app.json
  scripts/validate-manifest.mjs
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
- Install in one command (`kirocrew app install <path or git URL>` then `kirocrew app enable lotzero-crew`); configuration via `scripts/configure.mjs` (stdio path or `--url https://<host>/api/mcp`).
- A screenshot of the dashboard and of a drill report.
- Which Crew features are used (app, bot, schedule, parallel workers, MCP tools) — one line each.

## Demo capture for the video (20–30 s)

Bot starts a drill → worker sessions fan out → consolidated report with the measured time-to-trace.
