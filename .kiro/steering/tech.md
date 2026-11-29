---
inclusion: always
---

# Tech

## Stack

- pnpm workspaces monorepo, Node LTS, TypeScript `strict: true`, `noUncheckedIndexedAccess: true`
- Web: Next.js App Router, React, Tailwind, shadcn/ui, `@xyflow/react`, Framer Motion
- Data: Supabase Postgres, SQL migrations in `supabase/migrations`
- Validation: Zod at every boundary (HTTP, file parse, model output, MCP)
- Tests: Vitest (unit), fast-check (property), Playwright (e2e)
- Export: exceljs for XLSX
- MCP: `@modelcontextprotocol/sdk`

## Pinned versions

Fill on Day 1 from the lockfile and keep current:

| Package | Version |
|---------|---------|
| node | |
| next | |
| react | |
| typescript | |
| @supabase/supabase-js | |
| zod | |
| fast-check | |
| vitest | |
| @playwright/test | |
| @xyflow/react | |
| @modelcontextprotocol/sdk | |

## Conventions

- Pure logic lives in `packages/*` with no I/O; `apps/web` and `mcp-server` are thin adapters.
- Functions that can fail return `Result<T, E>`; parsers never throw on bad input.
- No `any`. No non-null assertions outside tests.
- Quantities are stored with their unit; conversions go through `core/units.ts` (canonical: pounds).
- Times are ISO 8601 strings with offset at boundaries, `timestamptz` in the database.
- Server-only secrets never reach client bundles; the Supabase service-role key is used only in route handlers.
- Every public function in `packages/*` has a unit test; every invariant listed in `docs/PBT_PLAN.md` has a property test.

## Commands

```
pnpm i            pnpm dev          pnpm build
pnpm test         pnpm test:pbt     pnpm test:e2e
pnpm seed -- --seed 412             pnpm lint
```
