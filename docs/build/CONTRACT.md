# Build contract — shared by every worker

Repo: `/Users/mac/Documents/Projects/kiro/lot-zero` (pnpm monorepo, already installed). Base commit:
`ceb5249b834f9c9c117e97e41d82ca1182c30195`. Read `GOAL.md`, `PRD.md`, `docs/ARCHITECTURE.md`, every file in
`.kiro/steering/`, and your spec(s) in `.kiro/specs/` before coding. They are binding; where they conflict,
`GOAL.md` wins, then this file.

## Architecture decisions already taken (do not revisit)

1. **Contracts live in `packages/core`** (`model.ts`, `api.ts`, `session.ts`, `units.ts`, `result.ts`).
   Import types and Zod schemas from `@lotzero/core`. Do not edit `packages/core` — if a contract is
   wrong or missing, follow the code you can, and report the change you need in your final message.
2. **Stateless server, client-held session.** The seed is the read-only `demo` tenant, generated
   deterministically in memory (`getSeedDataset()` from `@lotzero/seed`, seed 412). A browser's session
   tenant (`SessionData`, id `sess_<uuid>`) lives in localStorage; requests that need it send it in a JSON
   body (`{ session, ... }`), the server validates it with Zod and merges it over the seed with
   `mergeDataset` (seed rows always win) via `loadDataset(session)` in `apps/web/lib/server/dataset.ts`.
   Ingest routes return a `SessionDelta` (`{ locations, lots, events }`) the client appends. Nothing is
   stored server-side. GET routes read the seed only; POST variants of read routes accept `{ session }`.
3. **The deterministic trace engine is the source of truth** (`@lotzero/trace`). Agents and models
   never compute affected sets.
4. **Packages are consumed as TypeScript source** (`exports: ./src/index.ts`), no build step, except
   `packages/mcp-server` which esbuild bundles to `dist/index.js` for Kiro's stdio config.
5. **No database at runtime.** `supabase/migrations/0001_init.sql` stays the reference schema; its SQL
   trace functions are verified against the pure engine with PGlite in a parity test (TE-R7).
6. **No model API key is configured on this machine.** Model-backed features (fax extraction, Ghost Crew
   narrative) use the real provider when `ANTHROPIC_API_KEY` is set, and otherwise a deterministic
   fallback that is **labelled on screen** as such. Never present fallback output as model output.

## Package public APIs (stubs with these signatures exist; replace them)

- `@lotzero/seed`: `DEFAULT_SEED`, `SCENARIO_TLC`, `generateSeed(seed)`, `getSeedDataset()`.
- `@lotzero/trace`: `LotGraph`, `buildGraph`, `back`, `forward`, `trace`, `locationsFor`, `massBalance`,
  `toMapGraph`, `dataGaps` (see `packages/trace/src/index.ts`).
- `@lotzero/export`: `COLUMNS`, `buildRows`, `toCsv`, `toXlsx`, `neutralise`, `toEpcis`, `fromEpcis`,
  `scopeShrink` (see `packages/export/src/index.ts`).
- `@lotzero/x12`, `@lotzero/ingest`, `@lotzero/radar`, `@lotzero/mcp-server`: defined by their briefs.

Dependency direction: `core` ← `x12`, `ingest`, `trace`, `radar` ← `export` (may import `trace`) ←
`mcp-server`, `apps/web`. Packages never import from `apps`.

## Demo scenario facts (seed and samples must agree — check `samples/*` yourself)

| Thing | Value |
|---|---|
| Company | Hollow Creek Salad Co. (fictional co-packer) |
| Timeline | 30 days ending **2026-11-28** (fixed anchor, not "today"); times ISO 8601 with offset `-08:00` |
| Location ids | `loc-ashgrove-farm`, `loc-marrow-field`, `loc-wickerby-acres`, `loc-coldharbour-cooling`, `loc-hollow-creek-plant-1`, `loc-northgate-dc`, `loc-southmere-dc`, `loc-lantern-market-01` … `-40` (47 locations) |
| GLNs | plant **0999900000017**, Northgate DC **0999900000031** (from `samples/asn_856_synthetic.edi`); all others synthetic 13-digit with the `09999` prefix |
| Store → DC | Lantern Market #01–#24 served by Northgate DC, #25–#40 by Southmere DC (`parentId` = DC id) |
| Products (sku, lot prefix) | `ROM` Romaine, whole head (raw, LB) · `GRL` Green leaf lettuce (raw, LB) · `CAR` Shredded carrot (raw, LB) · `CSK` Caesar Kit 12 oz (each 0.75 lb, case 12 = 9 lb, GTIN 00099990004120) · `GDK` Garden Kit 10 oz (each 0.625 lb, case 12 = 7.5 lb, GTIN 00099990004137) · `SRM` Shredded Romaine 2 lb (foodservice; each 2 lb, case 6 = 12 lb, GTIN 00099990004144) |
| Recipes | CSK ← ROM · SRM ← ROM · GDK ← GRL + ROM + CAR |
| Patient Zero | `TLC-ROM-0412`, harvested 2026-11-23 at Marrow Field, 4,200 LB |
| Fax-only facts | the `cool` event at Coldharbour for TLC-ROM-0412 and its cooler→plant `ship` (BOL-CH-220417, 2026-11-24) exist **only** in `samples/fax_coa_synthetic.txt`; the seed has the plant's `receive` of it from Coldharbour |
| 856-only facts | the plant→Northgate shipment of `TLC-CSK-0931`, `TLC-GDK-0644`, `TLC-SRM-0277` (ASN-HC-20261126-07) exists only in the sample 856; the seed has those three as transform outputs of TLC-ROM-0412 on 2026-11-25, with no downstream events |
| CSV-only facts | store receipts of those three lots at Lantern Market #07, #12, #19, #23 on 2026-11-27; `TLC-GDK-0999` exists nowhere (orphan) |
| Trading partners | Ashgrove Farm, Marrow Field, Wickerby Acres, Coldharbour Cooling, Fernhollow Root Co. (carrot supplier, **no location and no upstream events** — a deliberate data gap) |
| Seed imperfections | one store receipt references an unknown TLC (orphan lot created with `isOrphan: true`); one transform on TLC-ROM-0412's path has output beyond 2% tolerance (mass-balance flag); carrot lots have no upstream events |

## Ownership (paths you may write) — everything else is out of bounds

| Worker | Owns |
|---|---|
| engine | `packages/seed/**`, `packages/trace/**`, `fixtures/golden/scenario-0412.json`, `apps/web/app/api/trace/**`, `apps/web/app/api/network/**`, `apps/web/app/api/demo/**` |
| x12 | `packages/x12/**`, `apps/web/app/api/ingest/x12/**` |
| ingest | `packages/ingest/**`, `apps/web/app/api/ingest/{csv,fax,confirm}/**`, `samples/fax_coa_synthetic.png`, `fixtures/fax/**` |
| radar | `packages/radar/**`, `apps/web/app/api/radar/**`, `fixtures/radar-sample.json` |
| export | `packages/export/**`, `apps/web/app/api/export/**`, `apps/web/app/api/scope/**`, `fixtures/golden/scenario-0412.csv` |
| crew | `packages/mcp-server/**`, `apps/web/app/api/mcp/**`, `apps/web/app/api/crew/**`, `apps/web/lib/crew/**` |
| hooks | `scripts/hooks/**`, `.kiro/hooks/**`, `.kiro/agents/**` |
| ui | `apps/web/app/**` except `app/api/**`, `apps/web/components/**`, `apps/web/lib/ui/**`, `apps/web/public/**`, `apps/web/e2e/**`, `apps/web/playwright.config.ts` |

Every worker may also tick its own tasks (`- [x]`) in its own spec's `tasks.md`. Shared files nobody
edits but the orchestrator: `packages/core/**`, `apps/web/lib/server/**`, root configs, `package.json`
files, `pnpm-lock.yaml`, `docs/**` (except your spec checkboxes).

## Shared surfaces and rules

- **Checkout:** one shared working tree, many workers. **Never commit, stash, reset, checkout or
  rebase.** The orchestrator commits. Never run `git add`. If `git status` shows changes in paths you
  do not own, that is another worker — leave them alone.
- **Dependencies:** already installed. **Do not run `pnpm add` / `pnpm install`.** If you truly need a
  new package, report it in your final message and work around it meanwhile.
- **Dev server:** only the `ui` worker runs `next dev` (port 3412). Everyone else tests route handlers
  by importing them in Vitest (`import { GET } from './route'` then `await GET(new Request(url))`).
  `server-only` and the `@/` alias are already mapped in `vitest.config.ts`. Never run `next build`.
- **Scratch:** write temporary files only under
  `/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/<your-worker-name>/`
  (create it with `mkdir`, no `-p`, so a collision fails).
- **Tests:** `pnpm vitest run packages/<pkg>` for your package; property tests are `*.pbt.test.ts`
  (fast-check; global `numRuns` 200 set in `vitest.setup.ts`). `pnpm exec tsc -p tsconfig.json` type-checks
  all packages; `pnpm --filter @lotzero/web typecheck` the web app. Other workers' half-finished code may
  break the global type-check: judge your own files.
- **Do not spawn subagents or sessions.** Do the work yourself.
- **Shell:** the Bash tool runs zsh. Avoid naming a loop variable `path`; quote `$var:x` forms.
- **Unattended:** you cannot ask questions. Decide per the spec, record each choice under
  "Decisions" in your final message, and return NEEDS_CONTEXT only when no reasonable path exists.

## Coding rules (from the steering files — the ones most often broken)

- TypeScript strict, no `any`, no non-null `!` outside tests. Parsers and engine functions return
  `Result`, never throw on bad input. Zod at every boundary.
- Glossary terms exactly: TLC, CTE, KDE, TLC Source, Transformation. Requirement IDs in test names
  (e.g. `it('TE-R5: terminates on cycles')`).
- Never hardcode demo outcomes (counts, durations, pounds). Everything shown is computed.
- Synthetic data only. No real companies, people or places.
- **Property tests:** never weaken a failing property. When fast-check finds a real counterexample,
  keep the property, fix the code, add the shrunk counterexample as a regression unit test, and put it
  in your final message under "PBT findings" in this form: property #/name, shrunk counterexample, root
  cause, fix, "would a unit test have caught it?" (honest). If none were found, say so.
- Route handlers: `export const runtime = 'nodejs'`; errors via `jsonError` from
  `@/lib/server/http`; bodies via `readJson`; uploads via `readUpload` (5 MB); rate limits via
  `rateLimit` from `@/lib/server/rate-limit`.

## Final message = your report

Return as your final message (not a file): what you built (paths), tests added and the exact command
and counts of the last run, PBT findings, Decisions, deviations from spec, anything you could not do,
and any background process still running (there should be none).

## Route contracts (producer ↔ UI consumer)

All JSON errors: `{ error: { code, message, details? } }`. `session` is always the optional `SessionData`.

| Route | Request | Response |
|---|---|---|
| `GET /api/network` · `POST /api/network` | POST body `{ session? }` | `MapGraph` |
| `GET /api/trace/{tlc}?direction=both` · `POST /api/trace/{tlc}` | POST body `{ session?, direction? }` | `TraceResult`; 404 `NOT_FOUND` |
| `GET /api/scope?tlc=&windowDays=3` · `POST /api/scope` | POST body `{ tlc, windowDays?, session? }` | `ScopeResult`; 404 `NOT_FOUND` |
| `GET /api/export/fda?tlc=&format=csv\|xlsx&from=&to=` · `POST /api/export/fda` | POST body `{ tlc, format, from?, to?, session? }` | file; headers `X-Row-Count`, `X-Generation-Ms`, `Content-Disposition: attachment; filename="lotzero_fda_<TLC>_<yyyymmddThhmmssZ>.<ext>"`; `Access-Control-Expose-Headers` lists both X- headers |
| `GET /api/export/epcis?tlc=` · `POST /api/export/epcis` | POST body `{ tlc, session? }` | `application/ld+json` file; headers `X-Event-Count`, `X-Generation-Ms`, `Content-Disposition` |
| `POST /api/ingest/x12` | multipart `file`, optional `session` (JSON string) | `{ jobId, kind: '856'\|'850', events, lots, locations, warnings, duplicate, referenceDocuments? }`; 422 `PARSE_ERROR` with `details` = ParseError |
| `POST /api/ingest/csv` | JSON `{ csv, fileName, cte?, mapping?, confirm?, session? }` | preview `{ jobId, headers, proposedMapping, unmapped, preview, missingRequired, rowCount }` · confirm `{ jobId, events, lots, locations, rowErrors }`; 422 `UNMAPPED_REQUIRED` |
| `POST /api/ingest/fax` | multipart `file` | `{ jobId, status: 'needs_confirmation', provider, documentType, fields: { [k]: { value, confidence } }, lowConfidence, notes? }`; 422 `NO_EXTRACTOR` |
| `POST /api/ingest/confirm` | JSON `{ jobId, kind: 'fax', documentType, cteChoice?, fields: { [k]: { value, confidence, edited } }, session? }` | `{ jobId, events, lots, locations, warnings }` |
| `POST /api/ingest/confirm` (`kind: 'chat'`) | JSON `{ kind: 'chat', jobId, documentType: 'batch_card', cteChoice, fields: { [k]: { value, confidence, edited } }, lots: [{ role: 'input'\|'output', tlc, productName?, quantity, uom }] (max 40), session? }` | same as `fax`; 400 `MISSING_FIELD` / `BAD_VALUE` / `UNKNOWN_LOCATION` with `details.field` (for example `lots.2.quantity`); 400 `VALIDATION_FAILED` for more than 40 lots; bucket `ingest-confirm` |
| `POST /api/ingest/chat/telegram` | Telegram `Update` JSON (max 256 KB), header `X-Telegram-Bot-Api-Secret-Token`; env `TELEGRAM_WEBHOOK_SECRET`, optional `CHAT_SENDER_SALT` | `{ accepted }`; 404 `NOT_CONFIGURED` when the secret is unset; 401 `BAD_SIGNATURE`; 413; 400 `BAD_JSON`; 429; bucket `ingest-chat-webhook` (120). Entries wait in the in-memory pending inbox |
| `GET /api/ingest/chat/whatsapp` | query `hub.mode`, `hub.verify_token`, `hub.challenge`; env `WHATSAPP_VERIFY_TOKEN` | 200 `text/plain` challenge (`^[A-Za-z0-9_-]{1,64}$`); 404 when unset; 403 `FORBIDDEN` |
| `POST /api/ingest/chat/whatsapp` | WhatsApp Cloud webhook JSON (max 256 KB), header `X-Hub-Signature-256`; env `WHATSAPP_APP_SECRET`, optional `CHAT_SENDER_SALT` | `{ accepted }`; image messages queue as `not_configured`; 404 / 401 `BAD_SIGNATURE` / 413 / 400 `BAD_JSON` / 429; bucket `ingest-chat-webhook` (120) |
| `GET /api/ingest/chat/inbox` | header `Authorization: Bearer <CHAT_INBOX_TOKEN>`; env `CHAT_INBOX_TOKEN` | `{ entries }` newest first, never raw sender ids; 404 when unset; 401 `UNAUTHORIZED`; bucket `ingest-chat-inbox` (30) |
| `POST /api/ingest/chat/demo` | JSON `{ text }` (1–2,000 chars); no env | pending extraction `{ jobId, status: 'needs_confirmation', provider: 'batch-card-parser', documentType: 'batch_card', fields, lineName?, inputLots, outputLots, lowConfidence, notes, channel: 'telegram', simulated: true, label: 'Simulated chat message' }`; 400 `VALIDATION_FAILED`; 422 `NOT_A_BATCH_CARD` with `details.field`; nothing stored; bucket `ingest-chat-demo` (20) |
| `GET /api/radar?since=YYYYMMDD` | — | `RadarResponse`; 502 when live fails with nothing cached |
| `POST /api/crew/investigate` | JSON `{ tlc, session? }` | `text/event-stream`, each message `data: <CrewEvent JSON>\n\n`, ends with a `done` event |
| `POST /api/demo/reset` | — | 204 |
| `GET /api/lots` · `POST /api/lots` | POST body `{ session? }` | `LotList` (all visible lots, sorted by TLC) |
| `GET /api/gaps?partnerId=` · `POST /api/gaps` | POST body `{ partnerId?, session? }` | `GapsResponse` |

`MapEdge.provenance` (optional, ≤ 5 `EdgeProvenance` per edge: affected lots first, then lowest confidence, then newest) feeds the edge source chips.
