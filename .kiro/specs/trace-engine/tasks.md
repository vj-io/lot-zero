# Tasks — Trace Engine

- [x] SCAF-1 Scaffold pnpm monorepo, TypeScript strict, Vitest, fast-check, ESLint (incl. jsx-a11y), Playwright. Pin versions into `.kiro/steering/tech.md`. _(TE-R6)_ (evidence: .kiro/steering/tech.md)
- [x] SCAF-2 `packages/core`: canonical types, Zod schemas, `Result`, `units.ts` (LB, KG, CA, EA → pounds via product master). _(TE-R2, TE-R3)_ (evidence: docs/kiro-evidence/23-fda-auditor-spec-close.md)
- [x] SCAF-3 `scripts/hooks/`: `run-pbt-for-file.mjs`, `guard-golden.mjs` (exit 2 on `fixtures/golden/**`), `check-task-cites-requirement.mjs`, `append-ledger.mjs`. _(TE-R7)_ (evidence: scripts/hooks/guard-golden.test.mjs)
- [x] SEED-1 Apply `0001_init.sql`. Build `packages/seed` per `docs/SEED_DATA_SPEC.md`; deterministic by seed; writes `fixtures/golden/scenario-0412.json` once. _(TE-R6, TE-R4)_
- [x] TE-1 `buildGraph` from events. Unit tests: linear, fan-in, fan-out, diamond. _(TE-R1, TE-R2)_
- [x] TE-2 `back` and `forward` with visited set and depth cap. _(TE-R1, TE-R2, TE-R5)_
- [x] TE-3 Generators `arbSupplyDag`, `arbSupplyGraphWithRework`. Property tests 3, 4, 9. _(TE-R1, TE-R2, TE-R5)_
- [x] TE-4 `massBalance` + property test 5. _(TE-R3)_
- [x] TE-5 `locationsFor` with pounds per location. _(TE-R2)_
- [x] TE-6 Orphan lot creation at ingest boundary; flag carried into results; NOT_FOUND for unknown root. _(TE-R4)_
- [x] TE-7 `traceSql` over the SQL functions; integration test SQL ≡ pure on seed. _(TE-R7, TE-R8)_
- [x] TE-8 `toMapGraph` — location nodes, shipment edges, affected flags. _(TE-R2)_
- [x] TE-9 `GET /api/trace/[tlc]` with timing and `trace_runs` insert; 404 path. _(TE-R6, TE-R4)_
- [x] TE-10 Golden snapshot test for scenario 0412. _(TE-R7)_
