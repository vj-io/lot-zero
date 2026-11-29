# GOAL

## One sentence

Ship LOT ZERO — an open-source web app that reads the food supply chain's dead data formats (EDI X12, fax, CSV, WhatsApp), stitches them into one GS1 EPCIS 2.0 traceability graph, and lets a crew of agents trace a contaminated lot from source to every shelf and produce the FDA FSMA 204 sortable spreadsheet in seconds — and win an Overall prize at Kiroween 2026 in the Frankenstein category.

## Why this wins (judging is 5 criteria × 20%)

| Criterion | How LOT ZERO scores |
|-----------|--------------------|
| Potential Impact | Food recalls: CDC estimates 48M illnesses, 128,000 hospitalisations, 3,000 deaths a year in the US. FSMA 204 demands records within 24 hours. |
| Technological Implementation (Kiro) | Every feature the write-up asks about is used for a real reason: specs, PBT, hooks, steering, custom agents, MCP, powers, Crew. |
| Design | The Haunted Map: red "possession" spreads along the supply chain. Spooky elements carry meaning; a Lights On toggle removes them. |
| Innovation | Legacy-in, agent-native, open source. No Kiroween entry found in regulated food operations. |
| Presentation | One line, one magic moment: "The FDA just called. You have 24 hours." → done in seconds. |

## Product goals

- **G1** Trace any lot backward and forward across a 5-tier chain in under 10 seconds.
- **G2** Export an FSMA 204-shaped sortable spreadsheet (CSV, XLSX) and EPCIS 2.0 JSON-LD for any traceability lot code (TLC).
- **G3** Ingest four legacy formats (X12 856/850, CSV, fax image/PDF, WhatsApp) into one canonical event model.
- **G4** Run scheduled mock-recall drills through a Kiro Crew app.
- **G5** Show "scope shrink": pounds and stores affected by a lot-level recall versus a naive SKU/date-range recall.

## Non-goals

Certified FDA compliance or legal advice · real customer data · payments · native mobile app · full X12 coverage (856, 850 only; 810 optional) · user accounts beyond a demo tenant.

## Definition of done

1. Public URL, no login, first paint under 3 s; a judge completes the full recall flow in under 60 s.
2. All P0 features pass Playwright end-to-end tests.
3. At least 8 property-based tests green in CI; `docs/PBT_FINDINGS.md` records real counterexamples found.
4. Main repo public on GitHub, MIT licence shown in About, `.kiro/` committed at root (`git check-ignore .kiro` prints nothing).
5. Separate `lotzero-crew` repo, same GitHub account, installs with one command and runs a scheduled drill.
6. YouTube video public, under 2:55, no copyrighted music or third-party trademarks.
7. Devpost form complete: Frankenstein + bonus fields (Crew App, Student or Startup if eligible, Social, Blog).
8. App stays live and free until at least 29 Jan 2027.

## Hard dates

| Date (PT) | Event |
|-----------|-------|
| Tue 24 Nov | Day 0. Request Kiro credits for every member. |
| Mon 30 Nov | P0 feature freeze. Production URL live. |
| Tue 1 Dec, 12:00 PM | Last moment to request credits. |
| Thu 3 Dec | Video, blog, write-up done. Devpost draft submitted. |
| Fri 4 Dec, 2:00 PM | Deadline. No extensions. |
