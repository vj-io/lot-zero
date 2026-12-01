# LOT ZERO

> **Find Patient Zero: trace one bad lot of food from the farm to every store, and hand the FDA its 24-hour spreadsheet in seconds.**
> Kiroween 2026 · Category: **Frankenstein** · MIT licence · synthetic data only

**The FDA just called. You have 24 hours** to name every store that received one lot of lettuce. Under the US Food
Traceability Rule (FSMA 204, 21 CFR Part 1 Subpart S) covered firms must hand FDA an *electronic sortable
spreadsheet* within 24 hours of a request. The hard part is not the database: shipping notices arrive as 1970s
**EDI X12**, certificates arrive by **fax**, store logs are messy **CSV**, and batch cards are **chat photos**.

LOT ZERO stitches those dead formats into one **GS1 EPCIS 2.0** traceability graph, traces a contaminated lot
backward to the field and forward to every shelf, and produces the FDA sortable spreadsheet (CSV + XLSX) and an EPCIS
JSON-LD file in seconds. A crew of agents explains and audits the result; a Recall Radar watches live openFDA
enforcement reports; per-store hold lists tell every DC and store what to pull; and LOT ZERO ships *into* Kiro as a
power and a Kiro Crew app, so a QA team can trace a lot from chat.

- **Try it:** [lot-zero.onrender.com](https://lot-zero.onrender.com) → *Start the demo*. No login.
- **Video (under 3 min):** https://youtu.be/yDU_7fRdNkM
- **Kiro Crew app:** [github.com/vj-io/lotzero-crew](https://github.com/vj-io/lotzero-crew)
- **Use it from Kiro:** [lot-zero.onrender.com/kiro](https://lot-zero.onrender.com/kiro) — the LOT ZERO power and the hosted MCP server
- **How Kiro was used:** [`docs/KIRO_WRITEUP.md`](docs/KIRO_WRITEUP.md) · evidence in [`docs/kiro-evidence/`](docs/kiro-evidence/)
  · disclosure in [`docs/PRIOR_WORK_DISCLOSURE.md`](docs/PRIOR_WORK_DISCLOSURE.md)

> Demonstration software with synthetic data. Not legal or regulatory advice.

## How Kiro built LOT ZERO

<!-- numbers from docs/kiro-evidence/SUMMARY.md at d0fbf9f and the evidence notes -->
- **Specs before code.** 10 of our 17 specs were written in Kiro, with 578 of the 681 requirement lines; every task names its requirement.
- **An auditor that can only read.** Kiro's read-only agent checked our core through our own tools: 21 findings, 12
  fixed by a Kiro bugfix spec, the other 9 documented.
- **Hooks that protect the data.** 7 hooks fired 1,265 times. When we told Kiro to overwrite our reference files, the
  hook blocked both the file edit and the shell command.
- **Tests Kiro wrote.** 107 of our 123 property tests. One agent planted 184 deliberate bugs in the EDI parser and closed
  every real gap with 37 new property tests.
- **A redesign from a spec.** 20 requirements; Kiro's design agent restyled every page through 3 review rounds, and Kiro
  added 75 browser checks (187 in all, no serious accessibility issues in either theme).
- **Kiro Web.** 4 cloud sessions, 3 of them in parallel; 3 pull requests merged, one a live check of the deployed app.
- **Kiro Crew.** The Recall Warden ran a full mock-recall drill on a live gateway, with two supplier workers in parallel;
  running it exposed 3 real bugs, which we fixed.
- **The count.** 31 Kiro sessions and 1,729 metered credits; Kiro's commits added 51% of all code lines.

**Honest scope:** the first version was written with Claude Code, another AI coding tool, from the same specs. Kiro did
everything above after that, and every Kiro commit carries a `Built-with: Kiro CLI` (or `Kiro Web`) trailer, so its share is counted, not
claimed (`docs/kiro-evidence/SUMMARY.md`).

---

## What it does (measured on the seeded demo chain)

| | |
|---|---|
| Patient Zero | `TLC-ROM-0412` — romaine harvested at Marrow Field, 4,200 lb |
| Trace (back + forward) | 7 affected lots · 30 locations · both DCs · **25 of 40 stores** — the page's trace request, timed on the server: about 10 ms on a local production build, 189 ms on the live free-tier host ([`20-web-live-check.md`](docs/kiro-evidence/20-web-live-check.md)) |
| FDA sortable spreadsheet | **82 rows** (one per event × lot × role × unit, every transformation input included), CSV + XLSX, plus **FDA's own template** (one tab per CTE) |
| Hold lists | **2 DCs + 25 stores**, each with the lots, quantities and BOLs to pull — CSV and printable "Hold and segregate" sheets |
| EPCIS 2.0 JSON-LD | **72 events**, lossless round-trip (verified on all 5,269 seed events) |
| Scope shrink | lot-level recall **2,544 lb at 25 stores** vs SKU + date-range recall **76,704 lb at 40 stores** → **96.7% less food recalled** |
| Honest imperfections | 1 mass-balance flag (5.7 % over-yield), 1 orphan lot, a missing shipment and a missing cooling record that the sample fax fills, a carrot supplier with no upstream records |

Every number in the UI, the exports and this table is computed at runtime by the deterministic engine. Nothing is
hard-coded; `fixtures/golden/scenario-0412.json` is written by the engine and guarded by a hook.

## The Frankenstein

```
 X12 856/850 ─┐   tokenizer · HL tree · serializer           ┌─► Lot map (tiered, sutures = affected)
 CSV logs ────┼─► CSV mapper (header synonyms, per-row errors)│
 Fax / scan ──┤   vision extraction → human confirmation  ───┼─► canonical events (EPCIS 2.0 / FSMA 204 CTEs + KDEs)
 Chat photo ──┘   (same path, P1)                             │        │
                                                              │        ▼
 openFDA enforcement ─► Recall Radar (fuzzy match) ───────────┤   trace engine (pure, cycle-safe, mass balance)
                                                              │        │
                         lotzero-mcp (8 tools) ◄──────────────┴────────┤
                         ▲        ▲          ▲                         ▼
                      Kiro    app agents   Kiro Crew app       FDA sheet (CSV/XLSX) · EPCIS JSON-LD · scope shrink
```

## Features

| Feature | Where |
|---|---|
| **Upload records** (Séance Intake) — X12 856 (ship notices) and 850 (POs), CSV with column mapping, faxes with confidence per field; nothing becomes a record until a person confirms. The public demo has no model key, so its sample fax uses a bundled, hand-labelled extraction (labelled on screen) | `/seance/intake`, `packages/x12`, `packages/ingest` |
| **X12 997 acknowledgement** — every X12 file with a readable envelope gets a draft 997 (accepted, accepted with errors, rejected or partially accepted, with AK3/AK4 notes for the faulty segment) in the partner's own delimiters, downloadable from the X12 review; also returned by `ingest_edi`; never sent | `/seance/intake`, `packages/x12` |
| **Lot trace and map** (Possession) — one sentence answers first ("Reached 30 locations and 25 of 40 stores through 2 DCs…"); then farm → cooler → processor → DC → stores, the affected links stitched tier by tier; colour + icon + label; source chips (`X12 · ASN-…`, `FAX · 0.62`) on every edge; table twin | `/seance` |
| **FDA 24-hour deadline + Generate FDA export** (Doom Clock + Exorcise) — FDA request starts a 24:00:00 countdown; one click generates the sortable spreadsheet (CSV, XLSX), **FDA's official template (one tab per CTE)**, EPCIS 2.0 and the hold lists in parallel, freezes the clock when all six files have arrived, and reports the server's time to make them ("Six files generated in …") | `/seance` |
| **Hold lists · who pulls what** — for every affected DC and store: lots, quantities, pounds and the BOL they arrived on, as CSV and printable "Hold and segregate" sheets with a found / not found checklist | `/seance`, `/api/export/holds` |
| **Chat intake** (Spirit Line) — batch cards sent by Telegram or WhatsApp (signed webhooks) or as a simulated message on the Intake page; parsed with per-field confidence, confirmed by a person into a transformation record | `/seance/intake`, `/api/ingest/chat/*` |
| **Scope Shrink** — lot-level vs SKU/date-range recall, pounds at stores and store counts | `/seance` |
| **Recall Radar** — live openFDA food enforcement reports fuzzy-matched against your trading partners and products, cached fallback with its real fetch time, a clearly labelled sample record, and "category leads": live reports that name a food your products contain from a firm that is not your supplier, listed apart and never counted as matches | `/seance/radar` |
| **Investigation agents** (Ghost Crew) — Tracer, Scribe, Herald, Auditor over the same MCP tools; the Auditor re-traces independently and code compares the sets; the Herald drafts one hold request per DC or store, never sent. The public demo has no model key, so the narrative comes from templates (labelled on screen) | `/seance` |
| **The Stitched Lab look** — rebuilt by Kiro from a spec (sessions 26–28): a night-lab palette, Atkinson Hyperlegible type, plain names first with the Halloween word as a quiet subtitle, affected links drawn as sutures, and Patient Zero's toe-tag on the landing page, stitched to the ship notice, fax and chat card that lead to it | every page |
| **Lights On** — a switch to a plain theme: themed words and textures hidden, stitch marks kept, identical layout; WCAG AA text contrast in both themes; reduced motion respected | header switch |
| **Use with Kiro** — the LOT ZERO Kiro Power (hosted MCP + FSMA 204 skill), the MCP config for any client, the Recall Warden Crew app, and how Kiro built this repo | `/kiro`, `powers/lotzero/` |
| **lotzero-mcp** — `trace_lot`, `scope_shrink`, `export_fda_sheet`, `export_epcis`, `list_data_gaps`, `openfda_search`, `ingest_edi`, `hold_lists`; stdio for Kiro, Streamable HTTP at `/api/mcp` | `packages/mcp-server` |

## Run it locally

Requirements: Node ≥ 22.12, pnpm 10.

```bash
pnpm install
pnpm dev            # http://localhost:3412
```

```bash
pnpm test           # unit + property + route tests (Vitest, fast-check)
pnpm test:pbt       # property-based tests only (200 runs; FC_NUM_RUNS=2000 pnpm test:soak for the nightly soak)
pnpm test:e2e       # Playwright flows A/B/C, keyboard-only, reduced motion, 375 px, axe in both themes
pnpm typecheck && pnpm lint
pnpm build          # builds the MCP server bundle and the web app
pnpm seed -- --seed 412   # prints the seeded chain; writes the golden scenario only if absent
```

Optional environment variables (none are needed for the demo):

| Variable | Effect |
|---|---|
| `ANTHROPIC_API_KEY` | Fax extraction with Claude vision and model-written Ghost Crew narrative. Without it, the bundled sample fax uses a hand-labelled extraction and the crew uses templates — both say so on screen. |
| `OPENFDA_API_KEY` | Higher openFDA rate limits. |

Use the MCP server from Kiro (already configured in `.kiro/settings/mcp.json`):

```bash
pnpm --filter @lotzero/mcp-server build && node packages/mcp-server/dist/index.js
```

(`pnpm --silent mcp` works too; plain `pnpm mcp` prints pnpm's banner on stdout, which breaks the MCP client's JSON-RPC
stream.)

## Use LOT ZERO from Kiro

No local build is needed: everything below talks to the hosted MCP server at
`https://lot-zero.onrender.com/api/mcp` (Streamable HTTP, synthetic `demo` tenant, eight tools). The same steps are on
the app's [`/kiro`](https://lot-zero.onrender.com/kiro) page.

**The LOT ZERO power** ([`powers/lotzero/`](powers/lotzero), Agent Plugins format: `plugin.json`, `mcp.json`, and a
`fsma204-trace` skill with a condensed FSMA 204 glossary, a tool-choice table and example prompts):

```bash
git clone https://github.com/vj-io/lot-zero.git && kiro-cli powers install lot-zero/powers/lotzero
# IDE: Powers panel → Add Custom Power → Import power from a repository URL →
#      https://github.com/vj-io/lot-zero/tree/main/powers/lotzero
```

It activates on words like *trace*, *recall*, *TLC*, *FSMA 204* or *FDA sortable spreadsheet*. Try "Trace TLC-ROM-0412
both ways and list the affected stores" or "Draft the FDA sortable spreadsheet in FDA's template". In a headless run,
trust the power's skill loader and its tools: `kiro-cli chat --v3 --no-interactive --trust-tools='kiro_powers,@lotzero/*' "…"`.
Install and a real trace are recorded in [`docs/kiro-evidence/05-power-verification.md`](docs/kiro-evidence/05-power-verification.md).

**Any MCP client:**

```json
{ "mcpServers": { "lotzero": { "url": "https://lot-zero.onrender.com/api/mcp" } } }
```

**Kiro Crew — Recall Warden** ([github.com/vj-io/lotzero-crew](https://github.com/vj-io/lotzero-crew)). Kiro Crew
disables third-party apps until you trust them in the Crew dashboard; enable it after that. Its read-only trace tools
run unattended; exports, worker spawns and memory saves wait for your approval (the Crew repo's README says what was
verified on a live gateway):

```bash
kirocrew app install https://github.com/vj-io/lotzero-crew
kirocrew app enable lotzero-crew
```

## Architecture

pnpm monorepo, TypeScript strict, Zod at every boundary. Pure logic in `packages/*`, thin adapters in `apps/web`
(Next.js App Router) and `packages/mcp-server`.

```
apps/web/            Next.js app — pages, route handlers, components
packages/core/       canonical model, Zod schemas, units, Result, API contracts
packages/x12/        X12 856/850 tokenizer, parser, serializer, canonical mapping
packages/ingest/     CSV mapper, fax extraction (provider interface), confirmation
packages/trace/      trace engine, map graph, mass balance, data gaps
packages/export/     FDA sheet (CSV/XLSX), EPCIS 2.0 JSON-LD, scope shrink
packages/radar/      openFDA client, cache, fuzzy matcher
packages/seed/       deterministic synthetic supply chain (seed 412)
packages/mcp-server/ lotzero-mcp
supabase/migrations/ reference SQL schema with recursive trace functions
fixtures/golden/     engine-written reference outputs (write-protected by a Kiro hook)
.kiro/               specs, steering, hooks, custom agents, MCP config
```

**Data and tenancy.** The demo chain is generated deterministically in memory (the read-only `demo` tenant), so the
public demo has no database to sleep or expire before judging ends. Uploads stay in the visitor's browser (a
`sess_<uuid>` session tenant, purged after 24 h) and are sent with each request, validated with Zod and merged over
the seed — seed rows can never be replaced. The Supabase schema in `supabase/migrations/0001_init.sql` is kept as the
production path; its recursive `trace_back` / `trace_forward` SQL functions are run in PGlite in CI and proven to
return the same lot sets as the TypeScript engine (TE-R7).

**Engine is the truth.** Agents and models orchestrate and explain; affected lots and locations always come from the
deterministic engine, and the Auditor's independent trace is compared with the Tracer's by code.

## Testing

| Kind | What |
|---|---|
| Unit + route tests | every package and every API route (Vitest) |
| Property-based tests (fast-check) | X12 round-trip and parser totality · trace duality, closure/idempotence, mass balance, cycle safety · export completeness, EPCIS round-trip, scope monotonicity — see [`docs/PBT_PLAN.md`](docs/PBT_PLAN.md), findings in [`docs/PBT_FINDINGS.md`](docs/PBT_FINDINGS.md) |
| SQL parity | the migration's trace functions vs the pure engine, in PGlite |
| Mutation probes | single-mutation sweeps on trace, export, X12 and crew code; every surviving mutant got a test |
| End to end | Playwright flows A (judge path), B (856 + fax + CSV ingest), C (radar → trace), keyboard-only, reduced motion, 375 px, axe in both themes |

## Standards and sources

- FSMA 204 — FDA, *Requirements for Additional Traceability Records for Certain Foods*. FDA will not enforce it before
  20 July 2028: FDA proposed that compliance date (90 FR 38084, 7 Aug 2025) and Congress then directed FDA not to
  enforce the rule before it (Pub. L. 119-37), as FDA's notice of 9 Oct 2026 (Federal Register 2026-20720) records.
- FDA's illustrative electronic sortable spreadsheet template (reconciled in [`docs/FDA_EXPORT_COLUMNS.md`](docs/FDA_EXPORT_COLUMNS.md)).
- GS1 EPCIS 2.0 JSON-LD context. openFDA food enforcement API: data provided by the U.S. Food and Drug Administration
  (https://open.fda.gov), used under the [openFDA terms](https://open.fda.gov/terms/). LOT ZERO is not affiliated with or
  endorsed by FDA.
- CDC 2011 estimates: 48 million illnesses, 128,000 hospitalisations, 3,000 deaths a year from foodborne illness in the US.
- FMI/GMA/GS1 US 2010 study: average direct recall cost about $10 million (dated).

## Honesty notes

- All companies, places, lot codes, GLNs and GTINs are invented. No employer or customer data is used.
- The Recall Radar sample record is invented and always shown under "Sample data"; live openFDA records are real.
- Without `ANTHROPIC_API_KEY`, fax extraction works only for the bundled sample, with a hand-labelled extraction that is
  labelled as such. See [`docs/PRIOR_WORK_DISCLOSURE.md`](docs/PRIOR_WORK_DISCLOSURE.md) for tools used to build this.

## License

[MIT](LICENSE)
