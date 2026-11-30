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

- **Kiro** (CLI 3.7.1, Kiro Web, Crew 0.13.1) — on 30 Nov 2026, on the hackathon's `kiroween26` credits: 31 Kiro
  sessions in 49 runs <!-- from SUMMARY.md --> (27 on the Kiro CLI, 4 Kiro Web cloud sessions), 1,729.12 credits by the
  transcripts' own metering <!-- from SUMMARY.md -->. The account dashboard showed 1,582.01 of 4,000 used in a screenshot
  taken on 30 Nov after session 25, before the redesign sessions 26–28 (`docs/kiro-evidence/credits-2026-11-30-final.png`);
  Kiro Crew's own agent turns and background sessions add to the dashboard but leave no transcript here.
  - **Round 1 (sessions 01–12):** two audits by the `fda-auditor` custom agent through `lotzero-mcp`, five specs written
    by Kiro's spec-workflow sub-agents, the `edi-necromancer` and `costume-designer` agents, the LOT ZERO Kiro Power and the
    production hardening.
  - **Round 2 (sessions 13–22):** the golden-guard hardening and its adversarial probe, the core audit and its bugfix
    spec, the X12 mutation sweep, the design-review bugfix spec and second review, four Kiro Web cloud sessions (three
    merged as pull requests) and the Recall Warden's runtime fix in Kiro Crew (session 22, in `vj-io/lotzero-crew`). Kiro
    wrote the code in these sessions.
  - **Round 3 (sessions 23–25):** the `fda-auditor` confirmed open spec tasks, the first-paint budget was measured on the
    live demo through the spec workflow, and a bugfix spec fixed ten findings from a judge's re-score of the live app.
    Kiro wrote the code; the golden-file change it proposed was applied by hand.
  - **Round 4 (sessions 26–28):** the "Stitched Lab" redesign of every page: Kiro wrote the spec (20 requirements) and
    rewrote the UI steering, the `costume-designer` agent implemented it and fixed three review rounds, and a default-agent
    session added 75 Playwright checks. The restyle spec and mock-ups it started from came from a style study by Claude
    Code and the owner's choice; they are kept in the spec's `reference/` folder.
  - Transcripts, findings and counts: `docs/kiro-evidence/`, `docs/KIRO_LEDGER.md`, `docs/KIRO_WRITEUP.md`. Commits made
    from Kiro's work carry a `Built-with: Kiro CLI` or `Built-with: Kiro Web` trailer; Kiro's share of commits, code
    lines, property tests and requirements is counted from git in `docs/kiro-evidence/SUMMARY.md` ("Kiro's share").
- **Claude Code (Anthropic)** — built the first implementation of the packages, routes and UI from the specs and
  steering in `.kiro/` (parallel subagents; briefs and the shared contract are in `docs/build/`). For the Kiro sessions
  it wrote the prompts, ran the sessions, reviewed and verified Kiro's output (including mutation checks of Kiro's
  fixes), merged it, and applied the human-only steps (golden-file changes, moving the agent's spec draft). In round 2
  three small commits are Claude Code's own: `c00625a` in `vj-io/lotzero-crew` (the agents name the MCP server
  `@lotzero-crew:lotzero`), `2a2bba1` (the requirement-ID hook accepts every spec's prefix) and `50d6b4e` (the trace
  engine's not-found message). In round 3: `8ebfad1` (the hook accepts the `BFS` prefix), `992e7d7` (RA-R5.9 amended to
  the shipped export limit of 60 a minute, and its task ticked), `2d7e623` (the Crew drill evidence), and the golden
  patch from Kiro's `25-golden-patch.diff`, applied in the merge `d807d56`. Commits from Claude Code carry a `Co-Authored-By: Claude` trailer, except a few
  housekeeping commits (the initial import, ledger and docs refreshes) that carry neither trailer. Some round-2 Kiro
  commits carry both trailers because Claude Code made the commit after reviewing Kiro's work; the `Built-with` trailer
  marks the code as Kiro's.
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
| Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono | fonts (self-hosted via next/font) | SIL Open Font License |
| openFDA food enforcement API | Recall Radar | [openFDA terms](https://open.fda.gov/terms/); data provided by the U.S. Food and Drug Administration (https://open.fda.gov). LOT ZERO is not affiliated with or endorsed by FDA. |
| GS1 EPCIS 2.0 JSON-LD context | export format | GS1 |
| FDA electronic sortable spreadsheet template | column reconciliation reference | US government work |
