# Brief — worker `radar`: Recall Radar (openFDA)

Read `docs/build/CONTRACT.md` first (binding). Spec: `.kiro/specs/recall-radar/*` (RR-1 … RR-5; RR-6/7/8
are the UI worker's). Contracts: `RadarReport`, `RadarMatch`, `RadarResponse` in `packages/core/src/api.ts`.

You own `packages/radar/**`, `apps/web/app/api/radar/**`, `fixtures/radar-sample.json`,
`fixtures/radar-live-snapshot.json`. Replace the stub `packages/radar/src/index.ts`.

1. **RR-1:** read the openFDA food enforcement documentation on the web (open.fda.gov API docs for
   `/food/enforcement.json`: query syntax for `report_date` ranges, sort, `limit` maximum, rate limits with
   and without a key, field names). Record what you found (with URLs and the date you read them) in a new
   section "## openFDA facts (read <date>)" at the end of `.kiro/specs/recall-radar/design.md` — that one
   edit to the design file is allowed. Do not rely on memory.
2. **RR-2:** `fetchEnforcement(since: string /*YYYYMMDD*/, opts: { fetch?: typeof fetch; apiKey?: string;
   timeoutMs?: number; until?: string })` → `Result<RadarReport[], FetchError>`; Zod-parse the response;
   timeout via `AbortSignal.timeout`; a 404 "no matches" from openFDA is an empty list, not an error
   (check the docs for how it signals that). API key from `process.env.OPENFDA_API_KEY` only if set
   (none is set here).
3. **RR-3:** cache: in-memory last good response per `since` with `fetchedAt`, 15-minute freshness, kept
   indefinitely as fallback (`source: 'cached'`). For a cold server instance, also make **one real live
   request now** during your work and save the parsed result as `fixtures/radar-live-snapshot.json`
   (`{ fetchedAt, since, reports }`), used as the cache of last resort with `source: 'cached'` and its real
   `fetchedAt`. If the live request fails for you, write no snapshot and say so. ponytail comment: per-
   instance cache, shared KV if needed.
4. **RR-4:** `matchReports(reports, partners, products, lots)` pure: normalise (lowercase, strip
   punctuation and company suffixes like inc, llc, co, company, farms, corp), token-set similarity;
   score = max(firm vs partner names, product description vs product names); threshold 0.6 → "possible
   match" (never "confirmed" — RR-R2.3); `matchedField`, `matchedName`, `matchedPartnerId` /
   `matchedProductSku`; `candidateTlcs` = the tenant's lots from that partner (lot `sourceLocationId` = the
   partner's location) or of that product sku, created/harvested within 30 days before the report date
   (fall back to the whole seed timeline if the report is newer than the seed's last day — the seed ends
   2026-11-28). Unit tests with hand-built cases including near-misses and suffix noise.
5. **Sample record** `fixtures/radar-sample.json`: one invented enforcement report (`sample: true`) whose
   recalling firm is a fictional variant of the seed partner "Marrow Field" and whose product is romaine,
   so a match can be demonstrated. Mark it plainly as invented sample data in a `"_note"` field.
6. **RR-5:** `GET /api/radar?since=YYYYMMDD` (default: 30 days before today) → `RadarResponse`: live
   matches/others from openFDA (or cached on failure), and the sample record matched separately into
   `sample.matches` — never mixed into live results (RR-R4.1). On live failure with no cache and no
   snapshot: `source: 'cached'` is impossible → return 502 with a plain error the UI shows with a retry.
   Partners/products/lots come from `loadDataset()` (seed). Rate limit 20/min. Route tests with an
   injected/mocked fetch (success, network failure → cached, failure with nothing cached → 502); do not hit
   the network in tests. Also export a helper the MCP worker can call for its `openfda_search` tool, e.g.
   `searchRadar({ since, query?, fetch? })`.

When done: `pnpm vitest run packages/radar apps/web/app/api/radar`, `pnpm exec tsc -p tsconfig.json`, tick
RR-1 … RR-5 in `.kiro/specs/recall-radar/tasks.md`, report per the contract including the live request
you made (URL without any key, HTTP status, record count, fetchedAt) and whether any live record matched.
