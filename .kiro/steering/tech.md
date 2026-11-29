---
inclusion: always
---

# Tech

## Stack

- pnpm workspaces monorepo, Node LTS, TypeScript `strict: true`, `noUncheckedIndexedAccess: true`
- Web: Next.js App Router, React, Tailwind, shadcn/ui, `@xyflow/react`, Framer Motion
- Data: deterministic in-memory seed (`packages/seed`, the read-only `demo` tenant) + a client-held session tenant sent with each request and merged server-side (`mergeDataset`). No runtime database. `supabase/migrations` is the reference schema; its SQL trace functions are checked against the pure engine in PGlite (TE-R7).
- Validation: Zod at every boundary (HTTP, file parse, model output, MCP)
- Tests: Vitest (unit), fast-check (property), Playwright (e2e)
- Export: exceljs for XLSX
- MCP: `@modelcontextprotocol/sdk`

## Pinned versions

Fill on Day 1 from the lockfile and keep current:

| Package | Version |
|---------|---------|
| node | 26.7.0 (engines: >=22.12) |
| next | 16.4.6 |
| react | 19.3.1 |
| typescript | 6.0.3 |
| @supabase/supabase-js | not used — no database at runtime (see docs/build/CONTRACT.md); schema kept in supabase/migrations, verified with PGlite 0.6.1 |
| zod | 4.6.7 |
| fast-check | 4.11.0 |
| vitest | 5.1.2 |
| @playwright/test | 1.64.1 (matches the cached Chromium 1248) |
| @xyflow/react | 13.0.3 |
| @modelcontextprotocol/sdk | 1.32.2 |
| tailwindcss | 4.3.5 |
| exceljs | 4.4.0 |
| pnpm | 10.33.4 |

## Conventions

- Pure logic lives in `packages/*` with no I/O; `apps/web` and `mcp-server` are thin adapters.
- Functions that can fail return `Result<T, E>`; parsers never throw on bad input.
- No `any`. No non-null assertions outside tests.
- Quantities are stored with their unit; conversions go through `core/units.ts` (canonical: pounds).
- Times are ISO 8601 strings with offset at boundaries, `timestamptz` in the database.
- Server-only secrets never reach client bundles; model API keys (`ANTHROPIC_API_KEY`, `OPENFDA_API_KEY`) are read only in route handlers.
- Every public function in `packages/*` has a unit test; every invariant listed in `docs/PBT_PLAN.md` has a property test.

## Commands

```
pnpm i            pnpm dev          pnpm build
pnpm test         pnpm test:pbt     pnpm test:e2e
pnpm seed -- --seed 412             pnpm lint
```
