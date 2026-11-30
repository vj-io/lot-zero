# Kiro facts (verified against kiro.dev docs)

Read 2026-11-30. Every page was fetched as clean Markdown via its `.md` twin (index: https://kiro.dev/llms.txt). Quotes are limited to short phrases; the rest is paraphrased. Docs describe IDE 1.x, CLI V3 and Crew.

## Sources

| Topic | URL |
|---|---|
| Hooks overview, schema | https://kiro.dev/docs/hooks.md |
| Hook triggers (surface table, matchers, payloads) | https://kiro.dev/docs/hooks/types.md |
| Hook actions (exit codes) | https://kiro.dev/docs/hooks/actions.md |
| IDE 1.0 hook trigger names and 0.x mapping | https://kiro.dev/docs/ide/whats-new-v1/hooks.md |
| CLI hooks migration | https://kiro.dev/docs/cli/v3/hooks-migration.md |
| Custom agents | https://kiro.dev/docs/custom-agents.md and /custom-agents/configuration-reference |
| Steering | https://kiro.dev/docs/steering.md |
| Specs, PBT | https://kiro.dev/docs/specs.md, /specs/correctness.md, /specs/feature-specs/requirements-first.md |
| MCP | https://kiro.dev/docs/mcp.md and /mcp/configuration |
| Powers | https://kiro.dev/docs/powers.md, /powers/create, /powers/installation |
| CLI, Web | https://kiro.dev/docs/cli.md, https://kiro.dev/docs/web.md |
| Built-in tools | https://kiro.dev/docs/reference/built-in-tools.md |
| Crew | https://kiro.dev/docs/crew.md, /crew/apps.md, /crew/apps/manifest, /crew/apps/build-first-app, /crew/apps/sdk, /crew/bots.md, /crew/features/subagents, /crew/features/cron, /crew/capabilities/mcp-tools, /crew/capabilities/agents, /crew/interfaces/cli-reference |

## Hooks

Location: `.kiro/hooks/*.json` (workspace); `~/.kiro/hooks/` global (CLI V3 only). Any filename; one file may hold several hooks. The same file works on IDE and CLI V3. Loaded at session start.

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "lint-on-save",
      "description": "optional",
      "trigger": "PostFileSave",
      "matcher": "\\.(ts|tsx)$",
      "action": { "type": "command", "command": "npx eslint --fix" },
      "timeout": 60,
      "enabled": true
    }
  ]
}
```

- Required: `version` ("v1"), `hooks[].name`, `trigger`, `action.type` (`command` | `agent`), plus `action.command` or `action.prompt`. Optional: `description`, `matcher`, `timeout` (seconds, default 60, 0 disables, command only), `enabled`, `confirm` (Stop command hooks only).
- Triggers (PascalCase strings, IDE 1.0 page): `SessionStart`, `Stop`, `UserPromptSubmit` (can block), `PreTaskExec` (can block), `PostTaskExec`, `PreToolUse` (can block), `PostToolUse`, `PostFileCreate`, `PostFileSave`, `PostFileDelete`. More in CLI V3 / newer IDE: `SubagentStop`, `SessionEnd`, `PreCompact`, `PostCompact`, `PermissionRequest`.
- 0.x mapping: `fileEdited`->`PostFileSave`, `fileCreated`->`PostFileCreate`, `fileDeleted`->`PostFileDelete`, `promptSubmit`->`UserPromptSubmit`, `agentStop`->`Stop`, `preTaskExecution`->`PreTaskExec`, `postTaskExecution`->`PostTaskExec`, `agentSpawn`->`SessionStart`. The old `when`/`then` shape (still shown in https://kiro.dev/docs/ide/0x-reference.md) is the legacy format.
- Surfaces: file and task triggers: IDE and CLI V3 only (not Web). Prompt submit, Stop, tool triggers run on IDE, CLI and Web. File triggers fire only for changes the agent makes, not manual editor saves.
- Matcher: file triggers = regex on the file path (unanchored, `\\.ts$` style). Tool triggers = regex on tool ID, or category (`read`, `write`, `shell`, `web`, `spec`), or `@mcp`, `@builtin`, `@powers`, `@<server>`, `@<server>/<tool>`; `*` and `?` wildcards allowed in JSON; blank matches all. MCP tool IDs in payloads are `mcp_<server>_<tool>`.
- Command actions: run in the project root, JSON event on STDIN. File-hook commands can use the template variable `{{filePath}}` (shown in the IDE 1.0 and CLI migration examples). `UserPromptSubmit` shell commands also get the `USER_PROMPT` env var.
- Exit codes: 0 = success, stdout added to context (SessionStart, UserPromptSubmit) or ignored. **2 = block** for `PreToolUse` and `PreTaskExec` (and `UserPromptSubmit` in the IDE; a CLI V3 `UserPromptSubmit` hook cannot block). Other non-zero = error/warning, not a block (but the older Hook actions page also says any non-zero exit blocks a PreToolUse; use 2 to be safe).
- Agent action: injects the prompt into the conversation (appended to the user prompt for `UserPromptSubmit`). It cannot block and consumes credits.
- Documented STDIN payloads: `PreToolUse` = `hook_event_name`, `cwd`, `session_id`, `tool_name`, `tool_input` (object of the tool's arguments). PreToolUse hooks may also return `hookSpecificOutput.updatedInput` to rewrite arguments.
- Built-in write tool: name `write`, aliases `fs_write`, `fsWrite`.

## Custom agents

Location: `.kiro/agents/<name>.json` or `.md` (workspace, loaded only if trusted); `~/.kiro/agents/` global. Workspace wins on name clash. Surfaces: IDE and CLI can select one as the primary agent; Web and Mobile load project agents and can invoke them as sub-agents only.

```json
{
  "name": "my-agent",
  "description": "...",
  "prompt": "inline text or file://./prompt.md",
  "tools": ["read", "write", "shell", "@git", "@server/tool"],
  "excludedTools": [],
  "includeMcpJson": true,
  "includePowers": false,
  "resources": ["file://.kiro/steering/**/*.md", "skill://backend-patterns"],
  "mcpServers": { },
  "permissions": { "rules": [
    { "capability": "fs_write", "match": ["src/**"], "exclude": ["src/generated/**"], "effect": "allow" },
    { "capability": "fs_write", "match": ["**"], "effect": "deny" }
  ] },
  "hooks": [ ],
  "model": "claude-sonnet-4.6",
  "welcomeMessage": "..."
}
```

- `tools` selectors: categories `read`, `write`, `shell`, `web`, `subagent`; `@server`, `@server/tool`, `@mcp`, `@builtin`, `*`. There is **no `allowedPaths` field**; path limits live in `permissions.rules` (capabilities `fs_read`, `fs_write`, `shell`, `web_fetch`, `web_search`, `mcp`, `subagent`, `skill`, `power`, ...; `match` globs, optional `exclude`, `effect` allow | ask | deny; deny beats allow).
- Steering is not auto-loaded in custom agents: add `file://.kiro/steering/**/*.md` to `resources`. `file://` resources cap: 32 files, 100,000 chars.
- Servers from `mcp.json` are included only when `includeMcpJson` is true. `model` must be a valid model ID or the first prompt can fail (omit to use the default). CLI 2.x `allowedTools` / `toolsSettings` are legacy and ignored by V3.

## Steering

`.kiro/steering/*.md` (workspace), `~/.kiro/steering/` global, `AGENTS.md` always included. YAML front matter must be first in the file; no front matter = `always`.

```yaml
---
inclusion: fileMatch      # always | fileMatch | manual | auto
fileMatchPattern: ["**/*.ts", "**/*.tsx"]   # string or array of globs
---
```

`auto` needs `name` and `description`. `manual` is referenced as `#file-name` or a slash command. The existing `.kiro/steering/` files already use valid keys.

## Specs

`.kiro/specs/<name>/` with `requirements.md` (or `bugfix.md`), `design.md`, `tasks.md`. Feature specs: Requirements-First or Design-First; Bugfix specs; Quick Spec. Requirements use EARS ("WHEN ... THE SYSTEM SHALL ...", per the requirements-first page). Task execution works on IDE, CLI and Web; run-all builds a dependency graph and runs independent tasks in concurrent waves. **Property-based testing ("Correctness") is IDE only** (not CLI, Web): Kiro extracts properties from EARS requirements, adds them to tasks, and runs generated tests with shrinking.

## MCP

Workspace `.kiro/settings/mcp.json`, user `~/.kiro/settings/mcp.json`; workspace overrides user; agent `mcpServers` overrides both. Top-level `mcpServers`.

```json
{ "mcpServers": { "name": {
  "command": "node", "args": ["x.js"], "env": { "K": "${VAR}" },
  "disabled": false, "autoApprove": ["tool_a"], "disabledTools": []
} } }
```

Remote: `url`, `headers`, `oauth`. `${VAR}` interpolation in `env`/`headers` (IDE expands only variables approved in the "Mcp Approved Env Vars" setting). `autoApprove` accepts `"*"`. `timeout` (ms) is CLI-documented.

## Powers

Installable bundles of MCP config, skills and guidance that activate when conversation keywords match. Current format = Agent Plugins spec: a directory with required `plugin.json` (`$schema`, `name`, `version`, `description`, `author{name}`, `keywords`; optional `homepage`, `repository`, `license`), optional `mcp.json` and `skills/<name>/SKILL.md`. Legacy `POWER.md` still works (front matter not documented). Install (IDE): curated registry at kiro.dev/powers, public GitHub/GitLab URL, or local folder via Powers panel > Add Custom Power. CLI V3 installs/uses powers (uninstall `kiro-cli powers uninstall <name>`); creating is IDE only. A repo can hold several powers each in its own directory with `plugin.json` at its root.

## CLI and Web

CLI: `curl -fsSL https://cli.kiro.dev/install | bash`, binary `kiro-cli`; V3 harness shares steering, agents, hooks, permissions, MCP with the IDE; headless mode for CI. Web: app.kiro.dev, paid plans, default / spec / autonomous modes, scheduled tasks, project `.kiro/agents` loaded; Kiro never merges automatically.

## Kiro Crew

Open-source personal agent runtime on your own machine (desktop app, web dashboard, `kirocrew` CLI; channels Slack, Discord, Telegram, Teams, ...). Gateway at `http://localhost:5476`.

- Install: `curl -fsSL https://download.crew.kiro.dev/cli.sh | sh` (needs Python 3.12; installs wheel via pipx or `~/.kiro/crew-venv`), or desktop app. Then `kirocrew setup`, `kirocrew doctor`, `kirocrew gateway`. Source: https://github.com/kirodotdev/KiroCrew. Do not `pip install kirocrew` (a different PyPI package).
- **App** = package of agents, skills, MCP servers, crons, dashboard UI pages, backends. Manifest `app.json` at repo root (see report section). Install: `kirocrew app install <dir|git URL>` or `POST /api/apps/install {"source": ...}`; `kirocrew app enable|disable|update|info|uninstall <name>`; `kirocrew app dev <name>`. Third-party apps are disabled by default; enabling shows a trust dialog.
- **Schedules**: manifest `crons` (`every` seconds or `cron_expr`, `message`, optional `agent`, `enabled`); also `kirocrew cron add`.
- **Bots** ("Crewmates", Crew 0.10.0+, behind Settings > Developer > Feature Previews): persistent agents with own memory, goals, check-ins; delegate to worker sessions. The bot/Crewmate config has no documented manifest field.
- **Parallel workers**: subagents spawned from chat or `kirocrew spawn run [--async]`; agents get the core MCP server via `"tools": ["@kirocrew-core"]` (spawn, learn, task, wait, send message). One-task delegation is refused unless a reason is given.
- **MCP attach**: manifest `mcpServers` (same format as `mcp.json`, `command`/`args`/`env`/`url`), or add servers in dashboard Customize > MCP Servers; agent `tools` can reference `@<server>`.
- Python client `kirocrew-client` (install from a KiroCrew checkout); TypeScript hooks `@kirocrew/app-sdk` are provided by the host at runtime (do not install; mark external in the build).

## Not found in the docs

- STDIN payload fields for file triggers (`PostFileSave` etc.) and spec task triggers (`PreTaskExec`, `PostTaskExec`): not documented; only `{{filePath}}` for file hooks. Whether the task text reaches `check-task-cites-requirement.mjs` is unverified.
- Whether `{{filePath}}` is absolute or relative, and the exact file-path key in `PreToolUse` `tool_input` for `write` (guard-golden scans `path`, `file_path`, `filePath`, `file`, `target`).
- Whether MCP stdio `args` paths resolve from the workspace root.
- A POWER.md front-matter schema; a way for a repo to auto-declare powers (no `.kiro/powers` convention documented).
- Crew: a manifest field for bots, workers or webhooks; a Crew-app manifest `agents` field format beyond JSON files; whether `@lotzero` selectors work for manifest `mcpServers` in agent `tools` (only `@kirocrew-core` is shown).
- Crew bot creation by file (UI/card flow only).

## Verified in use (kiro-cli 3.7.1, Kiro Crew 0.13.1 — 2026-11-30)

Observed while building LOT ZERO, not taken from the docs:

- `kiro-cli login --social google` completes through the default browser; `--use-device-flow` goes to AWS Builder ID
  instead (a different identity), so it is not the way to sign in a Google-social account.
- `kiro-cli chat --no-interactive` without `--trust-all-tools` picks the v2 engine, which fails with
  `Mode '<agent>' not found` for workspace custom agents; `--v3` loads them (and their `permissions.rules`).
- `--mode spec` writes requirements, then pauses for approval even in `--no-interactive`; resume the same session with
  `--resume-id <sess_…>` and an approval message to get design → tasks → implementation (spec-task sub-agents,
  `task_status` / `pbt_status` updates).
- Workspace hooks fire inside headless v3 sessions and are reported in the transcript as `hook_update` events
  (`PreToolUse`/`write`, `PostFileSave`, `PreTaskExec`, `PostTaskExec`, `UserPromptSubmit`). `spec-drift-check`
  refused one task (task 1 in session 02b) whose title cited no requirement ID; Kiro then added the IDs to every task
  title.
- `PostTaskExec` command hooks receive **no task on stdin**; `scripts/hooks/append-ledger.mjs` therefore reads newly
  checked tasks from the Kiro-run spec's `tasks.md` (Kiro marks them `[x]`).
- `--output-format stream-json` transcripts carry every tool call (`@lotzero/trace_lot` for MCP tools) and hook fire;
  `scripts/kiro-evidence.mjs` counts them into `docs/kiro-evidence/SUMMARY.md`.
- Kiro Crew 0.13.1 (`kiro-cli crew --yes doctor` installs it): an app that declares `crons` must set
  `permissions.cron: true`; any third-party app needs a per-app trust decision in the dashboard before `enable`
  (manifest shell steps are blocked until then); `mcpServers.<name>.url` works for a Streamable HTTP server.
- Usage: the dashboard at app.kiro.dev → Settings → Account & plan lists the `kiroween26` bonus credits as used / 4000.

## Verified in use (round 2: Kiro CLI 3.7.1, Kiro Web, Kiro Crew 0.13.1 — 2026-11-30)

Observed in sessions 13–22 (`docs/kiro-evidence/13-…` to `20-…`, `22-crew-drill-run.png`, and
`docs/kiro-evidence/01-crew-runtime.md` in `vj-io/lotzero-crew`), not taken from the docs:

- **Hooks and the shell.** A `PreToolUse` hook with matcher `write` never sees a file written through the shell tool.
  A second entry with matcher `shell` receives `{"command", "cwd", …}`; a blocked call fails with "Tool "execute_bash" was
  intercepted by PreToolUse hooks before execution" (the write tool's: "Tool "fs_write" was intercepted …"). When Kiro
  wrote through shell heredocs and Python and ticked `tasks.md` itself (sessions 16 and 18), no write-tool or task hook
  fired.
- **Agent permission rules.** A `permissions.rules` refusal reads "Blocked by a permission rule (deny fs_write matching
  "**") … Source: agent-profile" (or `deny shell`); commands on the agent's shell allow-list still run (probe 14b).
- **Kiro Web.** Cloud sessions start from the CLI with `kiro-cli chat --cloud --repo <owner>/<repo>` and appear in
  app.kiro.dev; their transcripts report an `active` sandbox (local runs report it `disabled`). The sandbox's default
  network ("Repository access only") blocks `registry.npmjs.org` (proxy 403) until the account owner widens it. The repo's
  `.kiro/agents` are not callable as sub-agents (`Agent 'fda-auditor' not found in registry`). `next build` needs
  `fonts.googleapis.com` for `next/font/google`. The default pnpm store path is not writable (use `--store-dir
  /tmp/pnpm-store`). Background servers do not survive between tool calls. No workspace hook fired in the four cloud
  sessions. Each session can push a branch and open a pull request; three ran in parallel.
- **Kiro Crew runtime.** An app's MCP server is registered as `<app>:<server>`, so agents must name it
  `@lotzero-crew:lotzero` (a plain `@lotzero` is logged as a dangling ref and never mounts). An agent sees only the
  skills its `resources` map as `skill://` URIs on the namespaced path. The only memory-write tool is `learn_add`. Cron
  sessions run in Normal approval mode: an app's own `autoApprove` does not survive, a packaged `allowedTools` list does,
  host-managed tools are never pre-approved, and an unanswered approval in an unattended cron is denied after 180 s.
- **Spec mode without the workflow.** In session 18 (`--mode spec`) Kiro wrote the spec files and its `.config.kiro`
  marker with shell heredocs and ran no spec-writing sub-agent, so the marker alone does not prove the spec workflow ran;
  `scripts/kiro-evidence.mjs` credits a spec to the workflow only when a sub-agent created its `requirements.md`.
- **PBT status in the CLI.** In spec mode Kiro reports property-test tasks through a PBT status tool ("PBT task … test
  passed successfully"; session 02b: 4 passed, 1 refused as not a PBT task). The IDE's Correctness panel was not used.
- **Powers in Kiro Web.** Kiro activated the Playwright power on its own (`power::playwright::overview`) to drive the
  sandbox's headless Chrome (sessions 20 and 21).
- **Usage.** Kiro Crew shows credits per agent turn in its own UI; those turns leave no Kiro CLI transcript, so the
  account dashboard read 1,582.01 / 4,000 on 30 Nov after session 25 (before sessions 26–28), 14.34 credits above
  the transcripts' metered sum at that point (1,566.72 + 0.95 for the power run); the gap is Kiro Crew's own agent
  turns.

## Verified in use (round 3: Kiro CLI 3.7.1, Kiro Crew 0.13.1 — 2026-11-30)

Observed in sessions 23–25 (`docs/kiro-evidence/23-…`, `24-…`, `25-bugfix-rescore.md`) and the Crew drill
(`22b-crew-full-drill.png`, `22c-crew-dashboard.png`):

- **Spec mode can lack write tools.** In session 25 (`--mode spec`) the main agent had only read, search and shell; the
  spec documents were written by its `bugfix-workflow` sub-agents, and the code was written in resumed `--mode default`
  runs, where the spec-task executor "isn't registered". Write hooks fired in those runs; the task hooks did not.
- **The spec-task runner can work.** In session 24, on an existing spec whose requirements, design and tasks were
  already approved, spec mode went straight to task execution and one `spec-task-execution` sub-agent ran the task.
  Everywhere else after session 02b it answered "child is not ready" (22 failures in all).
- **Crew with approvals.** With the owner answering the dashboard's approval bell, the Recall Warden's cron drill ran end
  to end: exports, two `supplier-worker` sub-agents in parallel, a `learn_add` memory save and the record line the
  dashboard reads from Crew's cron history.

## Verified in use (round 4: the redesign, sessions 26–28 — 2026-11-30)

Observed in `docs/kiro-evidence/26-visual-redesign.md`:

- **Spec mode, again without a write tool.** In session 26 the main agent had no write tool; its spec-writing
  sub-agents wrote the five spec files. The main agent still renumbered `requirements.md` once through a Python heredoc,
  against the prompt's write-tools-only rule, while its own report said all writing went through the sub-agents.
- **A narrow agent needs someone else's eyes.** The `costume-designer` restyled every page with the write tools only
  (14 `Write File`, 54 `Replace in File`, 0 shell writes), but its shell allow-list also refused three read-only commands
  that were not on the list (a `cat`, a `find | xargs wc`, a `grep` whose pattern held `>`), and it cannot start a server
  or run Playwright. Every visual finding in its three review rounds came from screenshots of production builds, and a
  separate default-agent session wrote the 75 new Playwright checks, one of which found a real defect.
- **The a11y hook earns its keep on a restyle.** `a11y-on-component` fired 95 times in session 27, once per saved
  component.
