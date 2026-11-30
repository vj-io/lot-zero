# Kiro in LOT ZERO — built with it, and shipped with it

Kiro is the hackathon's only sponsored tool, so LOT ZERO uses it twice: **as the way the product is built**, and
**as a channel the product is delivered through**, so a QA team that already lives in Kiro gets traceability without
opening a new app.

## 1. Delivered through Kiro (product surfaces)

| Surface | What a QA team gets | Where |
|---|---|---|
| **`lotzero-mcp`** | 7 traceability tools (trace a lot, scope shrink, FDA sheet, EPCIS, data gaps, openFDA radar, X12 preview) callable from Kiro chat, specs and agents | `packages/mcp-server`, `.kiro/settings/mcp.json`, remote at `https://lot-zero.onrender.com/api/mcp` |
| **LOT ZERO Kiro Power** | one-command install of the MCP server + FSMA 204 steering + ready prompts ("trace this lot", "draft the FDA sheet") | `powers/lotzero/` (built with Kiro, see below) |
| **Kiro Crew app — Recall Warden** | weekly mock-recall drill (cron), one worker per supplier for data gaps (parallel subagents), daily openFDA watch, dashboard | [github.com/vj-io/lotzero-crew](https://github.com/vj-io/lotzero-crew) |
| **Custom agents** | `fda-auditor` (read-only, runs real traces), `edi-necromancer` (X12), `costume-designer` (UI) — reusable by any team on the repo | `.kiro/agents/` |
| **Hooks** | guard golden fixtures, run property tests on save, require requirement IDs, keep the build ledger | `.kiro/hooks/`, `scripts/hooks/` |

## 2. Built with Kiro (where the credits went)

Each Kiro session runs headless with `kiro-cli` (3.7.1) in this workspace, so steering, hooks, custom agents and the
`lotzero` MCP server load exactly as in the IDE. Raw session transcripts (`--output-format stream-json`) are kept in
`docs/kiro-evidence/sessions/`; spec tasks append rows to `docs/KIRO_LEDGER.md` through the `writeup-ledger` hook.

| # | Session | Kiro features | Outcome |
|---|---|---|---|
| 1 | `fda-auditor` audit of trace + export against the golden scenario | custom agent · MCP · steering | ⟨findings → fixes⟩ |
| 2 | FDA official template export (one tab per CTE, FDA column names) | spec mode · PBT · hooks | ⟨⟩ |
| 3 | Spirit Line — chat intake (Telegram / WhatsApp batch-card photos → pending job → human confirmation) | spec mode · PBT · hooks | ⟨⟩ |
| 4 | LOT ZERO Kiro Power + "Use with Kiro" page | powers · MCP | ⟨⟩ |
| 5 | Recall Warden run in Kiro Crew | Crew · MCP · subagents · cron | ⟨⟩ |
| 6 | Cloud session (Kiro Web) on the public repo | cloud/Web | ⟨⟩ |

The first implementation (before these sessions) was written with Claude Code from the same `.kiro/` specs and
steering — see `docs/PRIOR_WORK_DISCLOSURE.md`. Credits used: ⟨read from the Kiro usage dashboard at the end⟩.
