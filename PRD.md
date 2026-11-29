# PRD — LOT ZERO

**Version** 1.0 · **Date** 24 Nov 2026 · **Hackathon** Kiroween 2026 · **Category** Frankenstein
**Tagline** Find Patient Zero. Exorcise the recall.

---

## 1. Summary

LOT ZERO is a web app plus a Kiro Crew app. It ingests the formats food supply chains still run on — EDI X12 files, faxed certificates, CSV exports, WhatsApp batch-card photos — and converts them into one canonical event store shaped on GS1 EPCIS 2.0 and FSMA 204 (Critical Tracking Events and Key Data Elements). A trace engine walks that graph backward to the source lot and forward to every location that received it. A crew of agents investigates, drafts the customer notice, and audits the result. The output is the FDA "electronic sortable spreadsheet" and an EPCIS 2.0 JSON-LD document.

The Frankenstein claim: 1970s EDI + fax + chat messages + a 2022 linked-data standard + an agent crew, in one working body.

## 2. Problem

- **Stakes.** CDC estimates that each year in the US 48 million people get sick from foodborne illness, 128,000 are hospitalised and 3,000 die (CDC's 2011 burden estimates).
- **Rule.** FSMA 204 (21 CFR Part 1 Subpart S) requires covered firms to keep Key Data Elements at Critical Tracking Events for foods on the Food Traceability List and hand FDA an electronic sortable spreadsheet within 24 hours of a request. Enforcement was pushed from 20 Jan 2026 to 20 Jul 2028.
- **Cost.** A widely cited 2010 Deloitte study for FMI/GMA/GS1 US put the average direct cost of a recall at about $10M. Cite it as dated.
- **Real gap.** The hard part is not the database. Advance ship notices arrive as X12 856. Certificates of analysis arrive as faxes or scanned PDFs. Batch cards arrive as phone photos in a chat group. When a lot goes bad, someone reconciles these by hand, and because they cannot scope precisely, they recall whole SKUs or date ranges and destroy safe food.

Cite sources and dates in the submission. Where two sources disagree on a figure, show both with dates.

## 3. Users

| User | Need |
|------|------|
| **QA / food-safety manager** at a small or mid-size manufacturer or co-packer (primary) | Answer "where did lot X go, and where did it come from?" in minutes, with a file a regulator accepts. |
| Plant-floor staff | Report a batch without learning a new tool — send a photo. |
| Distributor / retailer QA | Run mock recalls and measure time-to-trace. |
| Exporters selling into the US | Produce FSMA 204-shaped records from whatever they already have. |

## 4. Story

> "I build production AI systems in a food factory — materials planning, a QC app, an analytics bot on WhatsApp. When I read the 24-hour rule I realised the hard part isn't the database. It's that the data arrives in dead formats. So we built a Frankenstein: 1970s EDI, fax and WhatsApp stitched into a modern EPCIS graph, and a crew of Kiro agents that hunts Patient Zero."

Keep it true. Do not name the employer's customers or suppliers, and do not show its systems.

## 5. Features

### P0 — must ship

| ID | Feature | Acceptance |
|----|---------|-----------|
| F1 | **Séance Intake — X12** | Upload an 856 (ASN) or 850 (PO). Parser returns typed events or a `ParseError` with segment index. Events appear on the map. |
| F2 | **Séance Intake — CSV** | Upload a CSV; columns auto-map to KDEs; user confirms mapping; rows become events. |
| F3 | **Séance Intake — Fax** | Upload TIFF/PNG/PDF. A vision model extracts KDEs as JSON validated by Zod, each with a confidence score. Nothing becomes an event until a human confirms. |
| F4 | **Canonical event store** | CTEs: Harvest, Cool, Initial Pack, Ship, Receive, Transform. EPCIS types: Object, Transformation, Aggregation. Keyed by TLC. Records `source_format` and `confidence`. |
| F5 | **Trace engine** | Backward and forward traversal through transformations; cycle-safe; mass-balance check per transformation; returns nodes, edges, lots, duration. |
| F6 | **The Haunted Map** | Tiered left-to-right graph (farm → cooler → processor → DC → store). Selecting a lot "possesses" it: red spreads along edges to every affected node. Sidebar lists lots, quantities, locations. Every state is also a sortable table. |
| F7 | **Doom Clock + Exorcism Export** | "FDA request" starts a 24:00:00 countdown. "Exorcise" produces CSV + XLSX + JSON-LD and freezes the clock, showing the **measured** elapsed time. |
| F8 | **Demo mode** | Seeded synthetic chain (see `docs/SEED_DATA_SPEC.md`), no login, Reset button, session-scoped uploads. |
| F9 | **Recall Radar** | Live query of openFDA food enforcement; fuzzy-match recalled products/firms against the tenant's products and partners; "Possess matching lots". Cached fallback labelled "cached". |
| F10 | **Lights On** | Theme toggle that removes all spooky styling. Persists per browser. |

### P1 — should ship

| ID | Feature | Acceptance |
|----|---------|-----------|
| F11 | **Ghost Crew panel** | Four agents — Tracer, Scribe, Herald, Auditor — with streamed steps. Auditor independently re-derives the affected set and flags disagreement. |
| F12 | **Scope Shrink meter** | Lot-level scope vs SKU + date-range scope, in pounds and store count. |
| F13 | **Kiro Crew app `lotzero-crew`** | Separate repo. Recall Warden bot, weekly mock-recall drill, trigger on new openFDA reports, parallel workers per supplier, dashboard page. See `docs/CREW_APP.md`. |
| F14 | **WhatsApp Spirit Line** | Photo or text of a batch card → pending event awaiting confirmation. Telegram fallback. |

### P2 — only if ahead

Real inbound fax number · X12 810 · extracting the engine as a reusable skeleton.

## 6. User flows

**A. Judge quick path (under 60 s).**
Land → "Start the Séance" → scenario preloaded with a contaminated romaine lot → map shows the spread → "Exorcise" → download XLSX and JSON-LD → clock shows measured time → Scope Shrink shows food saved.

**B. Ingest path.**
Intake → drop `samples/asn_856_synthetic.edi` and a sample fax → review extracted KDEs → confirm → new nodes and edges animate in.

**C. Radar path.**
Recall Radar → live openFDA list → a seeded partner matches → "Possess matching lots" → flow A continues.

**D. Crew path (video and Crew repo).**
Recall Warden runs a scheduled drill → worker agents check each supplier in parallel → drill report with time-to-trace and data-gap list.

## 7. UX direction

Plague-doctor laboratory meets control room.

| Token | Value | Meaning |
|-------|-------|---------|
| Background | `#0B0A10` | — |
| Bone | `#E8E2D0` | text |
| Ectoplasm | `#7CFFB2` | healthy flow |
| Possession | `#FF3B3B` | affected flow |
| Brass | `#B08D57` | controls, accents |

- Serif display face for headings; monospace for lot codes.
- Signature moments: infection travelling along edges; the Doom Clock; the Exorcise button.
- **Rule: the costume is not a wall.** Every spooky element encodes something (red = affected, clock = deadline). Lights On gives a plain professional theme.
- Accessibility: WCAG AA contrast in both themes; `prefers-reduced-motion` respected; colour never the only signal (icons + labels); full keyboard navigation; table equivalent for the graph.

## 8. Architecture (summary)

Next.js (App Router, TypeScript) on Vercel · Supabase Postgres · pnpm monorepo with `packages/x12`, `trace`, `export`, `mcp-server` · vision extraction via an LLM API · one MCP server (`lotzero-mcp`) used by Kiro during development, by the web app's agents and by the Crew app. Detail in `docs/ARCHITECTURE.md`.

## 9. Kiro usage plan

| Kiro feature | Real use |
|--------------|----------|
| Specs | 7 specs with EARS requirements, design, tasks. Bugfix specs created when PBT fails. |
| Property-based testing | 9 properties (`docs/PBT_PLAN.md`), derived from EARS requirements, run in the IDE and CI. |
| Hooks | PBT on parser save · block writes to golden fixtures · task must cite a requirement ID · usage ledger · vocabulary reminder · a11y check on components. |
| Steering | 3 always-on files + file-matched glossary, X12 grammar, UX rules. |
| Custom agents | `edi-necromancer`, `fda-auditor` (read-only), `costume-designer`, each path-scoped. |
| MCP | `lotzero-mcp` gives Kiro live access to the trace engine and exports while building them. |
| Powers | Supabase and the deploy host's power; others only if actually used. |
| Surfaces | IDE for specs/PBT/UI · CLI for CI · Web for long async tasks · Crew for the Warden app and nightly PBT soak. |

Log real numbers as you go in `docs/KIRO_LEDGER.md`; the write-up is built from that file.

## 10. Security and privacy

- Synthetic data only. No personal data.
- Secrets in environment variables; service-role key server-side only.
- Row-level security by `tenant_id`; the seed tenant is read-only; uploads go to a session tenant purged after 24 h.
- Rate limits on ingest, export and model-backed endpoints.
- Model output is never trusted: Zod validation plus human confirmation.
- Visible disclaimer: demonstration software, not legal or regulatory advice.

## 11. Risks

| Risk | Mitigation |
|------|-----------|
| Judged as "not enough Kiro" | Build in Kiro; ledger hook; write-up with numbers. |
| Graph looks cluttered | Tiered layout, collapse stores per DC, one design day. |
| Vision extraction errors | Confidence + confirm; curated sample faxes; show a low-confidence field being corrected in the demo. |
| Crew app can't be clicked by judges | Show in video; one-command install; web Ghost Crew panel mirrors it. |
| openFDA outage | Cache last good response. |
| Scope creep | P0 freeze on 30 Nov; cut list in `docs/BUILD_PLAN.md`. |
| Free tier sleeps before 29 Jan | Weekly keep-alive ping and calendar check. |

## 12. Success metrics (measured, shown in the app)

Time-to-trace (ms) · affected lots and locations · rows exported · scope shrink (%) · ingest success rate per format · PBT properties passing.
