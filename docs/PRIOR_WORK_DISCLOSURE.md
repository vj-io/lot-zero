# Prior work disclosure

- LOT ZERO was started on 24 Nov 2026 with planning documents: `GOAL.md`, `PRD.md`, `docs/`, the first `.kiro/` drafts
  (specs, steering, hooks, agents, MCP config), sample files and the reference SQL migration.
- The git history starts on 30 Nov 2026 with **one bulk import of that planning pack** (commit `2f8d1d4`: 47 Markdown
  files, 10 JSON config files, the 186-line SQL migration and the sample files; no TypeScript or JavaScript). The first
  line of application code was written later that day. Everything is inside the Kiroween 2026 submission period
  (30 Oct – 4 Dec 2026); the git history shows every commit.
- No code, data, documents or designs from any employer or client are included.
- All supply-chain data, company names, lot codes, GLNs and GTINs are synthetic. The only real data is the public openFDA
  food enforcement feed, fetched live (one response is cached in `fixtures/radar-live-snapshot.json` with its real fetch
  time as an offline fallback).

## AI assistance

- **Kiro** (CLI 3.7.1, Crew 0.13.1) — 12 headless Kiro CLI sessions in 13 recorded runs <!-- from SUMMARY.md --> on
  30 Nov 2026, on the hackathon's `kiroween26` credits (1,014.44 credits by the transcripts' own metering
  <!-- from SUMMARY.md -->; the dashboard screenshot saved that day shows 971.18 of 4,000): two audits by the
  `fda-auditor` custom agent through `lotzero-mcp`, five specs run through Kiro's spec workflow, the `edi-necromancer`
  and `costume-designer` agents, the LOT ZERO Kiro Power, and the production hardening. Transcripts, findings and counts:
  `docs/kiro-evidence/`, `docs/KIRO_LEDGER.md`, `docs/KIRO_WRITEUP.md`. Commits made from Kiro's work carry a
  `Built-with: Kiro CLI` trailer; Kiro's share of commits, code lines, property tests and requirements is counted from
  git in `docs/kiro-evidence/SUMMARY.md` ("Kiro's share").
- **Claude Code (Anthropic)** — built the first implementation of the packages, routes and UI from the specs and
  steering in `.kiro/` (parallel subagents; briefs and the shared contract are in `docs/build/`), ran the Kiro sessions,
  reviewed and verified Kiro's output, and applied the human-only steps (golden-file changes, moving the agent's spec
  draft). Commits from this work carry a `Co-Authored-By: Claude` trailer, except a few housekeeping commits (the
  initial import, ledger and docs refreshes) that carry neither trailer.
- **Claude (vision / text), optional at runtime** — fax extraction and Ghost Crew narrative when `ANTHROPIC_API_KEY` is
  set; without it, labelled fallbacks are used.

## Third-party components

Open-source libraries listed in each `package.json` (main ones below) and the public APIs and standards:

| Component | Use | Licence / terms |
|---|---|---|
| Next.js, React | web app | MIT |
| @xyflow/react | supply-chain map | MIT |
| Tailwind CSS | styling | MIT |
| Zod | validation | MIT |
| exceljs | XLSX export | MIT |
| papaparse | CSV parsing | MIT |
| @modelcontextprotocol/sdk | lotzero-mcp | MIT |
| @anthropic-ai/sdk | optional model calls | MIT |
| fast-check, Vitest, Playwright, axe-core, PGlite | tests | MIT / Apache-2.0 / MPL-2.0 (axe-core) |
| IBM Plex Sans/Mono, Bodoni Moda | fonts (self-hosted via next/font) | SIL Open Font License |
| openFDA food enforcement API | Recall Radar | [openFDA terms](https://open.fda.gov/terms/); data provided by the U.S. Food and Drug Administration (https://open.fda.gov). LOT ZERO is not affiliated with or endorsed by FDA. |
| GS1 EPCIS 2.0 JSON-LD context | export format | GS1 |
| FDA electronic sortable spreadsheet template | column reconciliation reference | US government work |
