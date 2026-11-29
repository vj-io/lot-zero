# Brief — worker `crew-app`: the separate `lotzero-crew` Kiro Crew app repo

Goal: the Best Kiro Crew App bonus (judged by the Kiro team on value/usefulness and technical innovation, among the top
50). Build a **new, separate git repository** at `/Users/mac/Documents/Projects/kiro/lotzero-crew` (create the folder;
`git init -b main`; you own everything in it; do not push, do not create a GitHub repo). Read first:
`/Users/mac/Documents/Projects/kiro/lot-zero/docs/build/kiro-facts.md` (section "Crew" — the verified manifest, agent,
skill and UI formats), `/Users/mac/Documents/Projects/kiro/lot-zero/docs/CREW_APP.md` (intent; its layout is outdated —
skills are directories), and `docs/build/DEVPOST_RULES.md` in the main repo. Re-check any format detail you rely on
against the official kiro.dev Crew docs (`https://kiro.dev/docs/crew/apps.md`, `/crew/apps/manifest`, `/crew/apps/sdk`,
`/crew/features/cron`, `/crew/features/subagents`, `/crew/capabilities/mcp-tools`) and cite them in the README.

## What it is

**Recall Warden** — a Kiro Crew app for a food-safety QA manager, built on the main repo's MCP server `lotzero-mcp`
(tools: `trace_lot`, `scope_shrink`, `export_fda_sheet`, `export_epcis`, `list_data_gaps`, `openfda_search`,
`ingest_edi`). It never sends notices or files anything; every outward action is a draft.

- **Weekly mock-recall drill** (manifest `crons`): pick a finished lot (rotate deterministically through lots from
  `trace_lot` results or a configured list), trace both ways, record `durationMs`, `scope_shrink`, export the sheet
  (`export_fda_sheet` xlsx + `export_epcis`), `list_data_gaps`, write a drill report (lot, time-to-trace, affected lots
  and locations, scope shrink, gaps, files; anything that failed stated plainly).
- **Parallel supplier check**: the Warden spawns one worker subagent per trading partner (Crew subagents via
  `@kirocrew-core`), each runs `list_data_gaps { partnerId }` and returns findings; the Warden consolidates.
- **Radar watch** (cron): `openfda_search` for new reports; on a possible match, run a real trace and draft a notice
  for human review.
- **Dashboard** (Crew app UI page): drill history, time-to-trace trend, open data gaps by partner, last radar check —
  from app-scoped storage/memory as the SDK allows.

## Layout (per kiro-facts.md)

`app.json` (name `lotzero-crew`, version, displayName "LOT ZERO · Recall Warden", description, author, license MIT,
`agents`, `skills`, `mcpServers.lotzero`, `crons` (weekly drill, daily radar watch), `ui` page `/apps/lotzero-crew`,
`permissions` (`memory: "app-scoped"`, the api/events the UI needs), `setup.onInstall` building the UI if needed),
`agents/recall-warden.json`, `agents/supplier-worker.json`, `skills/mock-recall-drill/SKILL.md`,
`skills/supplier-gap-check/SKILL.md`, `skills/draft-recall-notice/SKILL.md`, `ui/` (React + Vite library build to
`ui/dist/index.mjs`, externals exactly as the docs list; commit the built `dist/`), `README.md`, `LICENSE` (MIT, same
holder line as the main repo's LICENSE).

MCP connection: support both ways and document them — (a) stdio: `node <path-to-lot-zero>/packages/mcp-server/dist/index.js`
(relative-path resolution from the app root is unverified, so the README says to set the absolute path or run the
`scripts/configure.mjs` helper you write, which rewrites `app.json`'s args from an argument), and (b) remote: the deployed
app's `https://<host>/api/mcp` (Streamable HTTP) if the Crew `mcpServers` `url` form is documented.

## Verification you can do here

Kiro Crew itself is not installed on this machine — do not install it. So:
1. Validate `app.json` against every documented rule (required fields, name regex, relative paths inside the root,
   cron shape) with a small `scripts/validate-manifest.mjs` (no dependencies) and run it.
2. `scripts/drill.mjs`: a plain Node CLI that runs the **same drill logic** as the skill against `lotzero-mcp` using
   `@modelcontextprotocol/sdk` (install it in this repo with npm; pin versions), over stdio
   (`--server <path to dist/index.js>`) or HTTP (`--url`). It prints the drill report as Markdown and JSON. This doubles as
   an honest fallback demo and as proof the tool contract works. The main repo's MCP server is being built right now by
   another worker; if `packages/mcp-server/dist/index.js` does not exist yet when you get there, finish everything else,
   then poll for it (check every few minutes, up to ~40 minutes) with `ls`; never build or edit the main repo yourself. When
   it exists, run the drill against it and paste the real report (with the measured `durationMs`) into the README as a
   sample, labelled with the date it was produced.
3. `npm run build` in `ui/` must succeed; take no screenshot claims you cannot back — if you can render the dashboard
   component in a plain Vite dev harness with mocked SDK hooks, capture one screenshot labelled "harness preview (mock
   data)"; otherwise say the dashboard is unrendered until installed in Crew.
4. `git add` your files by explicit path and make one or more commits in **this new repo only** (author from the existing
   git config; end messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).

README must include: two-sentence summary + link placeholder to the main repo; one-command install
(`kirocrew app install <path or git url>` then `enable`); configuration; which Crew features are used (app, cron schedule,
parallel subagents, MCP tools, skills, app-scoped memory, dashboard) one line each; the sample drill report; and an
honest "Status" section (what was verified here, what needs a live Crew run).

Report as your final message: files, commands run and results, the sample drill output, unverified items, and the
exact steps for the user to run it in Kiro Crew. Do not spawn subagents.
