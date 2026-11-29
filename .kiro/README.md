# .kiro — read before first use

This folder must be committed at the repo root and must never appear in `.gitignore`.

| Folder | Status |
|--------|--------|
| `steering/` | Ready. Front-matter uses `inclusion: always` or `inclusion: fileMatch` with `fileMatchPattern`. Confirm the keys against current Kiro docs. |
| `specs/` | Ready as a starting point. Open each in Kiro and let it review/regenerate design and tasks so the spec workflow (and its history) is real. |
| `hooks/` | Validated against the v1 hook schema (see `docs/build/kiro-facts.md`). File and task hook payloads are undocumented; confirm in a live Kiro session. |
| `agents/` | Validated against the IDE 1.0 / CLI V3 agent schema (`permissions.rules` replaces `allowedPaths`). |
| `settings/mcp.json` | Verified `mcpServers` shape. No secrets needed (no database). |

## Hook intent (keep this even if the schema differs)

| File | When | Does |
|------|------|------|
| `pbt-on-parser-save` | a file under `packages/x12`, `trace` or `export` is saved | runs the property suite for that package |
| `guard-golden-fixtures` | before any write tool call | blocks writes under `fixtures/golden/` |
| `spec-drift-check` | before a spec task runs | fails if the task cites no requirement ID |
| `writeup-ledger` | after a spec task runs | appends a line to `docs/KIRO_LEDGER.md` |
| `fsma-vocab-inject` | on prompt submit | reminds the agent to use glossary terms |
| `a11y-on-component` | a component file is saved | runs lint with accessibility rules |

The helper scripts they call (`scripts/hooks/*.mjs`) are part of the build — task SCAF-3 in the trace-engine spec creates them.
