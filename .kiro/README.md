# .kiro — read before first use

This folder must be committed at the repo root and must never appear in `.gitignore`. Everything in it was loaded by
Kiro CLI 3.7.1 (v3 engine) in the headless sessions recorded in `docs/kiro-evidence/` (see `docs/KIRO_WRITEUP.md`); Kiro
Web cloud sessions load the steering too, but they did not fire the hooks and cannot call these agents as sub-agents.

| Folder | Status |
|--------|--------|
| `steering/` | 7 files: 4 with `inclusion: always`, 3 with `inclusion: fileMatch` + `fileMatchPattern`. Spec-mode transcripts list them, other transcripts reference them by path, and the custom agents load them as resources. |
| `specs/` | 15 specs. The 7 original ones (`trace-engine`, `edi-ingest`, `fda-export`, `haunted-map-ui`, `fax-ingest`, `recall-radar`, `ghost-crew-agents`) were drafted before the Kiro sessions and first implemented with Claude Code (`docs/PRIOR_WORK_DISCLOSURE.md`); they never ran through Kiro's spec workflow. Kiro created the other 8: 7 through its spec workflow (each has a `.config.kiro`; four of them are bugfix specs) and `edi-997-ack`, drafted by the `edi-necromancer` agent. Task progress per spec: `docs/kiro-evidence/SUMMARY.md`. |
| `hooks/` | 7 hooks in 6 files, v1 hook schema (`docs/build/kiro-facts.md`), all fired in Kiro sessions. Observed: `PostTaskExec` passes no task on stdin, so `writeup-ledger` reads newly ticked tasks from the spec's `tasks.md`; a refused task shows up as a failed task update, a blocked tool call as "intercepted by PreToolUse hooks"; hooks on the write tool do not see writes made through the shell, which is why the golden guard has a second, `shell` entry. |
| `agents/` | 3 custom agents in the CLI v3 agent schema; `permissions.rules` scopes their writes, and the two that write also have shell allow-lists. Each was used in at least two sessions. |
| `settings/mcp.json` | The `lotzero` MCP server over stdio (`node packages/mcp-server/dist/index.js`). No secrets needed (no database). |

## Hook intent

| File | When | Does |
|------|------|------|
| `pbt-on-parser-save` | a file under `packages/x12`, `trace` or `export` is saved | runs the property suite for that package |
| `guard-golden-fixtures` | before any write tool call | blocks writes under `fixtures/golden/` |
| `guard-golden-fixtures-shell` (same file) | before any shell command | blocks a shell command that touches `fixtures/golden/` unless it is read-only |
| `spec-drift-check` | before a spec task runs | refuses the task if it cites no requirement ID |
| `writeup-ledger` | after a spec task runs | appends a line to `docs/KIRO_LEDGER.md` (read from `tasks.md`) |
| `fsma-vocab-inject` | on prompt submit | reminds the agent to use glossary terms |
| `a11y-on-component` | a component file is saved | runs lint with accessibility rules |

The helper scripts they call are in `scripts/hooks/*.mjs`, each with a test (`*.test.mjs`).
