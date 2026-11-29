# Brief — worker `crew`: lotzero-mcp server + Ghost Crew agents + panel

Read `docs/build/CONTRACT.md` first (binding, incl. "Route contracts"). Specs: `.kiro/specs/ghost-crew-agents/*`
(GC-1 … GC-8), `docs/ARCHITECTURE.md` ("MCP server — lotzero-mcp", "Agents (Ghost Crew)"), FX-10 in
`.kiro/specs/fda-export/tasks.md`, EDI-9, RR-5's `openfda_search`, `.kiro/steering/security.md` (agents: read-only
tools except export generation; nothing sends messages; notices are drafts), `docs/build/kiro-facts.md` if it
exists (MCP config facts). Load the `claude-api` skill before writing model-calling code.

You own `packages/mcp-server/**`, `apps/web/app/api/mcp/**`, `apps/web/app/api/crew/**`, `apps/web/lib/crew/**`,
`apps/web/components/crew/**`. Implemented packages you call (read their code; do not edit): `@lotzero/trace`,
`@lotzero/seed`, `@lotzero/export`, `@lotzero/x12`, `@lotzero/radar` (`searchRadar` or equivalent). The UI worker
owns the rest of `apps/web` and will mount your panel.

## 1. `packages/mcp-server` — one server, three consumers (GC-R6)

- `createLotzeroServer(opts: { getDataset: () => Dataset; exportBaseUrl?: string; fetch?: typeof fetch })` →
  an `McpServer` (`@modelcontextprotocol/sdk` 1.32.2 — check how this version takes Zod input schemas with
  `zod` 4.6.7 and use what works) with tools and Zod input schemas:
  `trace_lot { tlc, direction }` → the engine `TraceResult` summary (lots, locations, massBalance, truncated,
  durationMs; skip map nodes/edges to keep it small) · `export_fda_sheet { tlc, format: csv|xlsx }` → `{ rowCount,
  generationMs, fileName, url? (exportBaseUrl + /api/export/fda?...), preview (first 5 rows) }` ·
  `export_epcis { tlc }` → `{ eventCount, generationMs, document }` · `openfda_search { since, query? }` ·
  `ingest_edi { content }` → events + warnings or the `ParseError` (preview only, nothing persisted) ·
  `scope_shrink { tlc, windowDays? }` · `list_data_gaps { partnerId? }`. Results as JSON text content plus
  `structuredContent` where the SDK supports it; errors as `isError` results with the engine's message.
- `src/bin.ts`: stdio transport over the seed (`getSeedDataset`). `pnpm --filter @lotzero/mcp-server build`
  bundles to `dist/index.js` (adjust the esbuild script in `packages/mcp-server/package.json` if needed — e.g.
  bundle exceljs instead of marking it external, since pnpm will not resolve it from `dist/`; that one file edit
  is allowed). Verify by spawning `node packages/mcp-server/dist/index.js`, sending `initialize` +
  `tools/list` + one `tools/call trace_lot` over stdio with the SDK client in a Vitest test, and record the
  measured `durationMs`. Add `dist/` stays gitignored.
- `apps/web/app/api/mcp/route.ts`: the same server over Streamable HTTP, stateless, seed dataset (for the
  Crew app and remote clients), rate limit 60/min. Use the SDK's Web-standard transport if 1.32.2 has one;
  otherwise adapt. Test with the SDK client against the handler.

## 2. Ghost Crew (`apps/web/lib/crew`) — GC-1 … GC-5, GC-7

- Tools are called through an MCP **client** connected to `createLotzeroServer` over the SDK's in-memory linked
  transport, with the merged dataset (`loadDataset(session)`), so the agents use exactly the tools Kiro and the
  Crew app use. A wrapper records name, args, duration and ok for every call (GC-R4.1).
- `runInvestigation(tlc, session, deps)` → `AsyncIterable<CrewEvent>` (core schema), fixed pipeline:
  Tracer (`trace_lot` both + `list_data_gaps`; its lists — source lot, source location, affected lots, affected
  locations, data gaps — are **copied from tool results by code**; only the narrative is written by the model)
  → Scribe (`export_fda_sheet` csv and xlsx, `export_epcis`; file entries with kind, url, rowCount, generationMs)
  ∥ Herald (notice from `factsAllowed` only, no health claims, ends "Draft — review before sending.") ∥ Auditor
  (its own fresh `trace_lot` + `scope_shrink`; compares lot and location sets with the Tracer's in code → `audit`
  event with `onlyTracer`/`onlyAuditor`; grounding check: every TLC or location id/name in any agent text must
  appear in that run's tool results, else listed in `ungrounded`). Caps: ≤ 12 tool calls, ≤ 6 model turns;
  failures emit `error`, stop that agent, keep the engine's results (GC-R4.2). Final `done { model }`.
- Model: when `ANTHROPIC_API_KEY` is set, the narrative and Herald text come from Claude (pick the model per the
  claude-api skill; record it in `done.model`); otherwise deterministic templates filled from the tool results
  and `done.model = 'template (no model key configured)'`. Never present template text as model text.
- `POST /api/crew/investigate` (`{ tlc, session? }`) streams the events as SSE (`data: <json>\n\n`), validates
  input, rate limit 6/min per IP, 404-style `error` event for unknown TLCs.
- Tests: set comparison, grounding check, event sequence with stubbed tools/model, the **deliberate fault**
  (a Tracer stub that drops one lot → `audit.agree === false` listing it), a recorded template-mode run on
  scenario TLC-ROM-0412 asserting counts equal the engine's, the SSE route.

## 3. `apps/web/components/crew/GhostCrewPanel.tsx` (GC-6)

`<GhostCrewPanel tlc={...} session={...} />` (client component): "Ghost Crew · Run the investigation" button;
four agent cards (Tracer, Scribe, Herald, Auditor) with live step lists and tool-call chips (name, args, ms,
ok/failed); audit banner (agree / disagree with the diff, `--danger` plus icon and text when they disagree);
Herald draft in a copyable box labelled "Draft — not sent"; the model/template label verbatim. Follow the UI
worker's design system: read `apps/web/app/globals.css` and existing components first, use only the CSS
tokens, mono for TLCs, visible focus, `aria-live="polite"` on the step list, reduced-motion safe. Do not edit
files outside your ownership — tell me in your report the one line the UI worker should add to mount it.

When done: `pnpm vitest run packages/mcp-server apps/web/lib/crew apps/web/app/api/mcp apps/web/app/api/crew`,
`pnpm exec tsc -p tsconfig.json`, `pnpm --filter @lotzero/web typecheck`, tick GC-1 … GC-8, FX-10, EDI-9 in their
tasks files, report per the contract.
