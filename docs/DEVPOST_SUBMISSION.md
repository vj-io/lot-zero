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

- **Séance Intake** parses X12 with a hand-written parser, maps CSV headers to FSMA key data elements, and reads faxes
  with a vision model — nothing becomes a record until a person confirms it, and low-confidence fields are flagged.
- **The Haunted Map**: pick a contaminated lot and red "possession" spreads farm → cooler → plant → distribution
  centres → stores. Every edge shows where its record came from (`X12 · ASN-…`, `FAX · 0.62`).
- **Doom Clock + Exorcise**: the FDA request starts a 24:00:00 countdown; one click produces the FDA-style sortable
  spreadsheet (CSV and XLSX) and an EPCIS 2.0 JSON-LD file, and the clock freezes at the measured time.
- **Scope Shrink**: because LOT ZERO traces lots, not product names, the demo recall covers **2,544 lb at 25 stores
  instead of 76,704 lb at 40 stores — 96.7% less food destroyed**.
- **Ghost Crew**: four agents (Tracer, Scribe, Herald, Auditor) investigate over the same MCP tools Kiro uses; the
  Auditor re-traces independently and code compares the results. The Herald's customer notice is a draft, never sent.
- **Recall Radar** fuzzy-matches live openFDA enforcement reports against your suppliers and products.
- **Kiro Crew app (Recall Warden)** runs a weekly mock-recall drill and fans out one worker per supplier to find data gaps.
- **Lights On** turns off every spooky element: the costume is not a wall. WCAG AA in both themes.

**Try it:** ⟨URL⟩ → *Start the Séance*. No login. Sample files are one click away in Intake.

## How we built it

- TypeScript monorepo: Next.js App Router web app; pure packages for X12, ingest, trace, export, radar and the seed.
- A deterministic trace engine (cycle-safe BFS, mass balance per transformation) is the single source of truth. The
  reference Postgres schema's recursive SQL trace functions are run in PGlite in tests and return identical lot sets.
- One MCP server, `lotzero-mcp` (7 tools), used by Kiro during development, by the app's Ghost Crew and by the Kiro
  Crew app.
- Built spec-first in Kiro: 7 specs, 45 requirements / 103 EARS clauses, 9 property-based tests, 6 hooks, 7 steering
  files, 3 custom agents ⟨update with Kiro-session counts⟩.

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
  FDA sheet has 78 rows and the EPCIS file 72 events, round-tripping losslessly.
- 9 property-based tests; one real counterexample found and fixed (an unpaired Unicode surrogate in a lot code broke
  the EPCIS round-trip). ⟨add Kiro-session findings⟩
- Playwright end-to-end tests for the judge path, intake and radar, keyboard-only, reduced motion, phone width and
  axe accessibility scans in both themes.

## What we learned

⟨Honest, in your own words — e.g. what writing invariants before code changed.⟩

## What's next

Receiving-side CTEs for distributors · a per-CTE FDA template export · more X12 sets (810) · a real fax line · chat
intake on WhatsApp/Telegram · pilots with small co-packers.

## Built with

kiro · typescript · next.js · react · tailwindcss · xyflow · zod · fast-check · vitest · playwright · exceljs ·
model-context-protocol · gs1-epcis · openfda · postgresql (pglite) · claude ⟨only if a key is used in the deployed app⟩

---

## Other form fields

| Field | Value |
|---|---|
| GitHub repo | ⟨public URL — MIT detected in About, `.kiro/` at root⟩ |
| App URL | ⟨URL⟩ |
| Testing instructions (private) | "No login. Click *Start the Séance*: the contaminated lot is preselected and the map traces it. Click *Exorcise · Generate FDA export* for the CSV/XLSX/EPCIS files. In *Upload records*, use the three sample buttons (X12, fax, CSV); in the fax review, retype the flagged BOL number (a letter O where a zero belongs) and confirm. *Recall Radar* shows live openFDA data and a labelled sample match." |
| Video | ⟨public YouTube URL, under 3:00⟩ |
| Crew app repo | ⟨public URL, same GitHub account⟩ — Recall Warden: weekly mock-recall drill (cron), one worker per supplier for data gaps (parallel subagents), daily openFDA radar watch, dashboard; all actions are drafts. |
| Social post URL | ⟨post that starts with `#KiroweenHackathon26`⟩ |
| Blog post URL | ⟨third-party blog, says it was written as part of the Kiroween 2026 hackathon⟩ |
| Disclaimer | Demonstration software with synthetic data; not legal or regulatory advice. |
