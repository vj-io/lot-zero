# Brief — worker `kiro-research`: validate the .kiro drafts against current Kiro docs

Read `docs/build/CONTRACT.md` (binding for shared-checkout rules) and `.kiro/README.md`. The hook and agent
JSON files in `.kiro/hooks/` and `.kiro/agents/`, the MCP config `.kiro/settings/mcp.json`, and
`docs/CREW_APP.md` were drafted from research notes and are **unverified**. The submission is judged on how
thoroughly and correctly Kiro is used, so a wrong schema is a real risk.

You own: `.kiro/hooks/**`, `.kiro/agents/**`, `.kiro/settings/**`, `docs/build/kiro-facts.md` (new). Read-only
everywhere else. Never commit.

1. Research the current official Kiro documentation on the web (kiro.dev docs and its linked pages; prefer
   official pages over blogs; record every URL and the date read). Topics: agent hooks (file format and
   location, trigger/event names such as file save/create/delete, prompt submit, agent stop, pre/post tool
   use, spec task events; action types: agent prompt vs shell command; how a command signals "block"; what
   input a command receives — stdin JSON? env vars?), custom agents (file format, location, fields for
   tools, allowed paths, model, prompt; which Kiro surfaces support them: IDE, CLI, Web), steering
   (front-matter keys `inclusion: always | fileMatch | manual`, `fileMatchPattern`), specs (requirements /
   design / tasks, EARS), MCP config (`.kiro/settings/mcp.json` shape, `autoApprove`, env interpolation),
   property-based testing support in specs, **Kiro powers** (what they are, how they are installed and
   declared in a repo), Kiro CLI, Kiro Web, and **Kiro Crew** (what a Crew app is, its manifest/app format,
   SDK or install command, schedules, bots, parallel workers, how MCP tools are attached, how it is run
   locally).
2. Write `docs/build/kiro-facts.md`: a concise, sourced fact sheet per topic, with verified schemas as code
   blocks and a "Not found in the docs" list. Quote at most a short phrase per source; paraphrase the rest.
3. Rewrite each file in `.kiro/hooks/`, `.kiro/agents/` and `.kiro/settings/mcp.json` to the documented schema,
   keeping the intent in `.kiro/README.md` and the commands that call `scripts/hooks/*.mjs` (read those
   scripts: `guard-golden.mjs` exits 2 to block and reads the target path from argv, stdin JSON or
   `KIRO_FILE`; `check-task-cites-requirement.mjs` and `append-ledger.mjs` read argv or stdin). If the docs
   show a hook cannot do something a draft assumed (e.g. no pre-task event), adapt to the closest documented
   trigger and say so. If a format cannot be verified at all, leave the draft unchanged and list it. Validate
   every JSON file with `node -e "JSON.parse(require('fs').readFileSync(process.argv[1]))" <file>`.
   The MCP server will be `node packages/mcp-server/dist/index.js` (stdio) with env `LOTZERO_TENANT=demo` and
   no Supabase variables (the app has no database; remove those env entries).
4. Update `.kiro/README.md`'s status table only if a status changed (you may edit that one file).

Report per the contract: sources, what changed per file and why, what could not be verified, and a short
"Kiro Crew app format" section precise enough for another worker to build the `lotzero-crew` repo from it.
