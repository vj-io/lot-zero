# Prior work disclosure

- LOT ZERO was started on 24 Nov 2026 (planning documents: `GOAL.md`, `PRD.md`, `docs/`, the initial `.kiro/` drafts).
  The first line of application code was written on 30 Nov 2026. No code existed before the Kiroween 2026 submission
  period (30 Oct – 4 Dec 2026); the git history shows every commit.
- No code, data, documents or designs from any employer or client are included.
- All supply-chain data, company names, lot codes, GLNs and GTINs are synthetic. The only real data is the public openFDA
  food enforcement feed, fetched live (one response is cached in `fixtures/radar-live-snapshot.json` with its real fetch
  time as an offline fallback).

## AI assistance

- **Kiro** — ⟨fill from `docs/KIRO_LEDGER.md`: specs run, hooks, custom agents, MCP, CLI/Web/Crew use⟩.
- **Claude Code (Anthropic)** — used to build the first implementation of the packages, routes and UI from the specs and
  steering in `.kiro/`, with parallel subagents. Build briefs and the shared contract are in `docs/build/`.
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
| openFDA food enforcement API | Recall Radar | openFDA terms of service; public FDA data |
| GS1 EPCIS 2.0 JSON-LD context | export format | GS1 |
| FDA electronic sortable spreadsheet template | column reconciliation reference | US government work |
