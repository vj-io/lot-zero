# Brief — worker `engine`: seed generator + trace engine

Read `docs/build/CONTRACT.md` first (binding: ownership, shared surfaces, rules, report format).
Specs: `.kiro/specs/trace-engine/*` (tasks SEED-1, TE-1 … TE-10), `docs/SEED_DATA_SPEC.md`,
`docs/PBT_PLAN.md` (properties 3, 4, 5, 9), `supabase/migrations/0001_init.sql`.

You own: `packages/seed/**`, `packages/trace/**`, `fixtures/golden/scenario-0412.json`,
`apps/web/app/api/trace/**`, `apps/web/app/api/network/**`, `apps/web/app/api/demo/**`.
Other workers start consuming your package APIs the moment they exist, so land `generateSeed` +
`buildGraph` + `trace` + `toMapGraph` early, then deepen tests. Keep the signatures in the existing stubs
(`packages/trace/src/index.ts`, `packages/seed/src/index.ts`); you may add exports.

## 1. Seed (`packages/seed`) — SEED-1

- Deterministic: a seeded PRNG (e.g. mulberry32); `generateSeed(412)` twice gives deep-equal output;
  a different seed gives a different chain with the same scenario invariants. No `Date.now()`, no
  `Math.random()`.
- Follow `docs/SEED_DATA_SPEC.md` and the "Demo scenario facts" table in the contract exactly: 47
  locations with the given ids, GLNs (plant 0999900000017, Northgate 0999900000031 — use GS1 mod-10 check
  digits for the rest and verify those two; if they are not valid check digits keep them anyway and say
  so), store→DC `parentId`, products with GTIN/case/each weights, trading partners (carrot supplier has no
  location), about 5,000 events over 2026-10-30 … 2026-11-28 with `-08:00` offsets.
- Flow per day: harvest (farms → raw lots `TLC-ROM-####`, `TLC-GRL-####`; carrot lots `TLC-CAR-####`
  appear only as transform inputs, no upstream events) → ship/receive farm→cooler → cool → ship/receive
  cooler→plant → transform at plant (1–3 raw lots in, 1–2 finished lots out, yield 0.80–0.92 in pounds)
  → ship/receive plant→DC → ship/receive DC→stores (each finished lot reaches a subset of that DC's
  stores). Quantities carry `quantityLb` via `toPounds` from `@lotzero/core` (finished goods in CA).
- KDEs per CTE as in `.kiro/steering/fsma204-glossary.md` (`ref_doc_type`, `ref_doc_number`,
  `tlc_source`, `harvest_date`, `field_name`, `cooling_date`, `pack_date`, …). Tag events' `sourceFormat`
  ≈60% `x12`, 25% `csv`, 10% `fax`, 5% `whatsapp` (ship/receive mostly x12; cool records fax; some
  harvest/batch records whatsapp); `confidence` 1.0 for x12/csv, 0.82–0.99 for fax/whatsapp.
- The scenario: `TLC-ROM-0412` (Marrow Field, harvested 2026-11-23, 4,200 LB) is an input to transforms
  on **2026-11-24** and **2026-11-25**. The 11-24 outputs (at least two SKUs) ship through **both** DCs
  to a subset of stores. The 11-25 outputs are exactly `TLC-CSK-0931`, `TLC-GDK-0644`, `TLC-SRM-0277`,
  with no downstream events (the 856 and CSV samples add them live). Leave out of the seed: the
  Coldharbour `cool` event and cooler→plant `ship` of TLC-ROM-0412 (fax-only); keep the farm→cooler
  movement and the plant's `receive` of it from Coldharbour (ref BOL-CH-220417).
- Imperfections: one store receipt of an unknown TLC (create the lot with `isOrphan: true`, as the
  ingest boundary would — TE-R4.1); one transform on TLC-ROM-0412's 11-24 path whose output pounds exceed
  input × 1.02; carrot lots with no upstream events. Make sure no other lot codes collide with the sample
  files' codes except the ones planned above (`TLC-GDK-0999` must not exist).
- CLI `packages/seed/src/cli.ts` (`pnpm seed -- --seed 412`): prints counts by location type, CTE and
  source format; writes `fixtures/golden/scenario-0412.json` **only if absent** (`--force` to overwrite),
  containing values **computed by the engine** from the seed: patient zero, affected lots (forward),
  affected finished lots by SKU, affected DCs and stores (ids + names), pounds, mass-balance-flagged
  events, orphan lots, event count, the seed number and generator version. Nothing hand-typed.

## 2. Trace engine (`packages/trace`) — TE-1 … TE-8, TE-10

Semantics (implement exactly; the export and UI workers rely on them):
- `buildGraph(ds)`: lot genealogy derived from `transform` events (every `input` TLC is a parent of
  every `output` TLC). A TLC referenced by an event with no lot record is treated as an orphan lot
  (`isOrphan: true`, productName "Unknown (orphan)"). Index events by TLC.
- `back`/`forward`: BFS with a visited set (each lot at most once — TE-R5.1), depth cap 64 with
  `truncated: true` when hit (TE-R5.2); result includes the root at depth 0; unknown TLC (no lot record
  and no event) → `err({ code: 'NOT_FOUND' })` (TE-R4.2).
- `trace(g, tlc, direction)` → everything in `TraceResult` except `durationMs`. Lot `side`: root /
  back (ancestors) / forward (descendants). Location `side`: `root` if touched by the root lot, else
  `forward` if touched by a forward lot, else `back`. "Touched" = the event's `locationId`,
  `fromLocationId` or `toLocationId` (like the SQL `locations_for_lots`). `quantityLb` per location =
  sum of the traced lots' `quantityLb` over events at that location.
- `massBalance`: per transform event involving traced lots, input vs output pounds; `flagged` when
  output > input × (1 + tolerance), default 2% (TE-R3).
- `toMapGraph(g, trace?)`: nodes = **all** locations (tier from `TIER`, `parentId`, `city`); edges =
  ship/receive events aggregated per (from, to) pair, id `${from}->${to}`, `sourceFormats` = set of the
  events' formats, `eventCount`, `quantityLb` (count each physical movement once: ship events, plus
  receive events with no matching ship of the same TLC on the same pair), `tlcCount`. With a trace: a node
  is `affected` when its trace side is root or forward; `side` set for any traced location; an edge is
  `affected` when a root/forward lot moved on it (`affectedTlcs`), `side: 'back'` when only ancestor lots
  did. The plant's receive of TLC-ROM-0412 from Coldharbour must make the cooler→plant edge affected.
- `dataGaps(ds, partnerId?)`: orphan lots; events missing KDEs their CTE needs (glossary table);
  `receive` events with no matching `ship` (the TLC-ROM-0412 cooler→plant gap must appear until a fax
  adds the ship); lots with no upstream events (the carrot lots → partner Fernhollow Root Co.);
  mass-balance flags. `partnerId` filters to gaps involving that partner's location or lots.
- `packages/trace/src/testing/arbitraries.ts` (exported as `@lotzero/trace/testing`): `arbSupplyDag`
  and `arbSupplyGraphWithRework` producing a `Dataset` (layered 1–5 tiers, fan-in/fan-out transforms,
  mass conserved within tolerance; the rework variant adds back-edges), plus anything else useful.
  The export worker will import these for properties 6 and 8 — keep them stable.
- Tests: unit (linear, fan-in, fan-out, diamond, cycle, orphan, unknown root, depth truncation);
  property tests 3 (duality), 4 (closure + idempotence), 5 (mass balance: none flagged on conserving
  DAGs; inflate one output beyond tolerance → exactly that transform flagged), 9 (cycle safety);
  TE-10 golden test: recompute the scenario from `generateSeed(412)` and deep-compare with
  `fixtures/golden/scenario-0412.json` (generate the fixture with your CLI first).
- **TE-7 / TE-R7 SQL parity** (`packages/trace/src/sql-parity.test.ts`): start PGlite
  (`@electric-sql/pglite`, already a devDependency of this package), apply
  `supabase/migrations/0001_init.sql` unchanged (if one statement such as `create extension pgcrypto`
  cannot run in PGlite, skip only that statement in the test and say so), load the seed (map string ids
  to deterministic UUIDs), and assert `trace_back`/`trace_forward` return the same lot sets as the pure
  `back`/`forward` for TLC-ROM-0412, every finished lot, and a sample of raw lots. Note any SQL/pure
  semantic difference you find as a finding rather than patching the migration.

## 3. Routes (TE-9)

- `GET /api/trace/[tlc]?direction=back|forward|both` (default `both`): validate the TLC with `Tlc`
  from core; `loadDataset()`; time **only** the engine work (`trace` + `toMapGraph`) with
  `performance.now()`; respond `TraceResult` (validate with the core schema in tests). 404
  `NOT_FOUND`, 400 `BAD_REQUEST`. `POST` on the same path with `{ session?, direction? }` (use
  `WithSession` / `readJson`) does the same over the merged dataset. Rate limit 120/min.
- `GET /api/network` → `MapGraph` of the seed (no trace); `POST` with `{ session }` merged.
- `POST /api/demo/reset` → 204 (sessions are client-held; nothing to delete server-side — keep the
  contract endpoint).
- Route tests in Vitest calling the handlers directly: 200 shape, 404, 400, POST with a session that
  adds an event, timing present and non-negative.
- No database: `trace_runs` cannot be recorded; note it as a deviation.

When done, run `pnpm vitest run packages/seed packages/trace apps/web/app/api/trace apps/web/app/api/network`
and `pnpm exec tsc -p tsconfig.json`, tick your tasks in `.kiro/specs/trace-engine/tasks.md`, and report
per the contract, including the scenario numbers your golden fixture holds.
