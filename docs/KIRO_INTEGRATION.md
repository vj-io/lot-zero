# Kiro in LOT ZERO — built with it, and shipped with it

Kiro is the hackathon's only sponsored tool, so LOT ZERO uses it twice: **as the way the product is built**, and
**as a channel the product is delivered through**, so a QA team that already lives in Kiro gets traceability without
opening a new app.

## 1. Delivered through Kiro (product surfaces)

| Surface | What a QA team gets | Where |
|---|---|---|
| **`lotzero-mcp`** | 8 traceability tools (trace a lot, scope shrink, FDA sheet incl. FDA's template, EPCIS, data gaps, openFDA radar, X12 preview with a draft 997, hold lists) callable from Kiro chat, specs and agents | `packages/mcp-server`, `.kiro/settings/mcp.json`, remote at `https://lot-zero.onrender.com/api/mcp` |
| **LOT ZERO Kiro Power** | `kiro-cli powers install <path>/powers/lotzero` (or IDE → Add Custom Power): the hosted MCP server (Streamable HTTP, 8 tools, no local build) + a `fsma204-trace` skill with a condensed FSMA 204 glossary, which tool to use when, and example prompts. Verified with a real CLI install and trace of `TLC-ROM-0412` in a scratch directory outside the repo | `powers/lotzero/` (Agent Plugins format: `plugin.json`, `mcp.json`, `skills/`), `docs/kiro-evidence/05-power-verification.md` |
| **"Use with Kiro" page** | install commands with copy buttons, the remote MCP URL and config, the Recall Warden install, and the build numbers read at build time from `SUMMARY.md` and `KIRO_LEDGER.md` | `apps/web/app/kiro/page.tsx`, `apps/web/lib/server/kiro-evidence.ts`, `apps/web/e2e/kiro.spec.ts` |
| **Kiro Crew app — Recall Warden** | weekly mock-recall drill (cron), one worker per supplier for data gaps (parallel subagents), daily openFDA watch, dashboard | [github.com/vj-io/lotzero-crew](https://github.com/vj-io/lotzero-crew) |
| **Custom agents** | `fda-auditor` (read-only, runs real traces), `edi-necromancer` (X12), `costume-designer` (UI) — reusable by any team on the repo | `.kiro/agents/` |
| **Hooks** | guard golden fixtures, run property tests on save, require requirement IDs, keep the build ledger | `.kiro/hooks/`, `scripts/hooks/` |

## 2. Built with Kiro (where the credits went)

Each Kiro session runs headless with `kiro-cli` (3.7.1) in this workspace, so steering, hooks, custom agents and the
`lotzero` MCP server load exactly as in the IDE. Raw session transcripts (`--output-format stream-json`) are kept in
`docs/kiro-evidence/sessions/`; spec tasks append rows to `docs/KIRO_LEDGER.md` through the `writeup-ledger` hook.

The full session table, with outcomes and the counted numbers, is in [`docs/KIRO_WRITEUP.md`](KIRO_WRITEUP.md) ("The Kiro
sessions"); the per-session tool calls and hook fires are in [`kiro-evidence/SUMMARY.md`](kiro-evidence/SUMMARY.md).

The first implementation (before these sessions) was written with Claude Code from the same `.kiro/` specs and
steering — see `docs/PRIOR_WORK_DISCLOSURE.md`. Credits used: 971.18 of the 4,000 `kiroween26` credits on 30 Nov 2026 (`kiro-evidence/credits-2026-11-30.png`).
