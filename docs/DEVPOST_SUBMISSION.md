# Devpost submission — ready to paste

Replace every ⟨…⟩ with real values before submitting. Numbers below were measured on the seeded demo chain
(seed 412) on 30 Nov 2026; re-check them against the deployed app the day you submit.

**Name:** LOT ZERO
**Tagline:** Find Patient Zero. Exorcise the recall.
**Category:** Frankenstein
**Bonus prizes:** Best Kiro Crew App · Bonus Blog · Social Blitz · (Best Demo is automatic) ·
⟨Best Startup only if you are genuinely a founder of a startup this is part of⟩ ·
⟨Ghost of Kiroween Past only if you registered for Kiroween 2025⟩ · ⟨Best Student only if every team member is a student⟩

---

## Inspiration

I build software inside a food plant. When a lot goes bad, the question is simple — where did it come from, and where
did it go? — and the answer is buried in EDI files from the 1970s, faxed certificates and photos of batch cards in a
chat group. The US Food Traceability Rule (FSMA 204) will require that answer as an electronic sortable spreadsheet
within 24 hours of an FDA request. CDC estimates foodborne illness sickens 48 million people in the US each year
(2011 estimates). We wanted to see how fast that answer could be.

## What it does

LOT ZERO is a Frankenstein: it stitches the supply chain's undead formats — EDI X12 856/850, faxed certificates, messy
CSV receiving logs and chat batch cards — into one GS1 EPCIS 2.0 traceability graph.

- **Séance Intake** parses X12 with a hand-written parser (and drafts the partner's 997 acknowledgement back in X12),
  maps CSV headers to FSMA key data elements, reads faxes field by field with a confidence each, and takes batch cards
  sent by chat (Telegram/WhatsApp, signed webhooks) — nothing becomes a record until a person confirms it.
- **The Haunted Map**: pick a contaminated lot and red "possession" spreads farm → cooler → plant → distribution
  centres → stores. Every edge shows where its record came from (`X12 · ASN-…`, `FAX · 0.62`).
- **Doom Clock + Exorcise**: the FDA request starts a 24:00:00 countdown; one click produces the FDA sortable
  spreadsheet (CSV, XLSX), the same data in **FDA's own template (one tab per CTE)**, an EPCIS 2.0 JSON-LD file and the
  **hold lists** — what every DC and store must pull, as printable "Hold and segregate" sheets — and the clock freezes at
  the measured time.
- **Scope Shrink**: because LOT ZERO traces lots, not product names, the demo recall covers **2,544 lb at 25 stores
  instead of 76,704 lb at 40 stores — 96.7% less food destroyed**.
- **Ghost Crew**: four agents (Tracer, Scribe, Herald, Auditor) investigate over the same MCP tools Kiro uses; the
  Auditor re-traces independently and code compares the results. The Herald's customer notice is a draft, never sent.
- **Recall Radar** fuzzy-matches live openFDA enforcement reports against your suppliers and products.
- **Kiro Crew app (Recall Warden)** runs a weekly mock-recall drill and fans out one worker per supplier to find data gaps.
- **LOT ZERO ships into Kiro**: a Kiro Power and a hosted MCP server (8 tools) let a QA team trace a lot, draft the FDA
  sheet and get hold lists from Kiro chat with nothing to install — see `/kiro`.
- **Lights On** turns off every spooky element: the costume is not a wall. WCAG AA in both themes.

**Try it:** https://lot-zero.onrender.com → *Start the Séance*. No login. Sample files and a simulated chat message are one click away in Intake.

## How we built it

- TypeScript monorepo: Next.js App Router web app; pure packages for X12, ingest, trace, export, radar and the seed.
- A deterministic trace engine (cycle-safe BFS, mass balance per transformation) is the single source of truth. The
  reference Postgres schema's recursive SQL trace functions are run in PGlite in tests and return identical lot sets.
- One MCP server, `lotzero-mcp` (7 tools), used by Kiro during development, by the app's Ghost Crew and by the Kiro
  Crew app.
- Kiro, on the hackathon credits: 13 headless Kiro CLI sessions — a read-only auditor agent that found a real FSMA gap
  through our own MCP server, five specs run end to end in Kiro's spec mode (190 spec tasks), an EDI agent and a design
  agent each confined to their part of the repo, a Kiro Power we built and installed, and 386 hook fires that guarded
  golden files, re-ran property tests on save and enforced requirement IDs. Details: `docs/KIRO_WRITEUP.md`.
- 13 specs, 382 EARS acceptance criteria, 67 property-based tests, 774 unit/route tests, 45 Playwright tests.

## How Kiro was used

⟨Paste the finished `docs/KIRO_WRITEUP.md`.⟩

## Challenges

- X12 delimiters are declared inside the file itself; the serializer must refuse values that contain them instead of
  emitting a corrupt file — property-based round-trip tests drove this.
- Keeping a 47-location chain readable: stores collapse into one group per distribution centre ("13 affected / 24").
- Trusting model extraction: confidence per field, a dashed "check this field" mark below 0.8, and no record until a
  human confirms.
- Being honest in a demo: every number is computed at runtime; synthetic data and sample records are labelled.

## Accomplishments

- Patient Zero traced across 7 lots, 30 locations and 25 of 40 stores, with the engine answering in milliseconds; the
  FDA sheet has 82 rows (every transformation input included) and the EPCIS file round-trips losslessly.
- Lot-level recall: 2,544 lb at 25 stores instead of 76,704 lb at 40 stores for a SKU + date-range recall — 96.7% less
  food destroyed.
- 67 property-based tests; a real counterexample found and fixed (an unpaired Unicode surrogate in a lot code broke the
  EPCIS round trip); Kiro's auditor agent found 9 correctness issues across two audits, all fixed through Kiro specs.
- The live demo is checked against the golden files every 6 hours (8/8 checks passing) and the properties run 2,000
  times nightly.
- Playwright end-to-end tests for the judge path, intake and radar, keyboard-only, reduced motion, phone width and
  axe accessibility scans in both themes.

## What we learned

⟨Honest, in your own words — e.g. what writing invariants before code changed.⟩

## What's next

Persistent tenants (the Supabase schema is ready) · receiving-side CTEs for distributors · more X12 sets (810) · a real
fax line · pilots with small co-packers.

## Built with

kiro · kiro-cli · kiro-crew · kiro-powers · typescript · next.js · react · tailwindcss · xyflow · zod · fast-check · vitest ·
playwright · exceljs · model-context-protocol · gs1-epcis · x12-edi · openfda · postgresql (pglite) · render

---

## Other form fields

| Field | Value |
|---|---|
| GitHub repo | https://github.com/vj-io/lot-zero (MIT in About, `.kiro/` at root) |
| App URL | https://lot-zero.onrender.com |
| Testing instructions (private) | "No login. Click *Start the Séance*: the contaminated lot is preselected and the map traces it. Click *Exorcise · Generate FDA export* for the CSV/XLSX, FDA-template, EPCIS and hold-list files. In *Upload records*, use the sample buttons (X12 — then download the draft 997; fax — retype the flagged BOL number, a letter O where a zero belongs, and confirm; CSV) and send the simulated Spirit Line chat message. *Recall Radar* shows live openFDA data and a labelled sample match. *Use with Kiro* shows how to call LOT ZERO from Kiro." |
| Video | ⟨public YouTube URL, under 3:00⟩ |
| Crew app repo | https://github.com/vj-io/lotzero-crew — Recall Warden: weekly mock-recall drill (cron), one worker per supplier for data gaps (parallel subagents), daily openFDA radar watch, dashboard; all actions are drafts. |
| Social post URL | ⟨post that starts with `#KiroweenHackathon26`⟩ |
| Blog post URL | ⟨third-party blog, says it was written as part of the Kiroween 2026 hackathon⟩ |
| Disclaimer | Demonstration software with synthetic data; not legal or regulatory advice. |
