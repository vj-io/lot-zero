---
inclusion: always
---

# Structure

```
apps/web/            Next.js app (routes, API handlers, components)
packages/core/       types, Zod schemas, units, Result
packages/x12/        tokenizer, 856/850 parser, serializer
packages/ingest/     csv-mapper, fax-extract, whatsapp
packages/trace/      pure trace + mass balance; SQL callers
packages/export/     FDA sheet (csv/xlsx), EPCIS JSON-LD
packages/mcp-server/ lotzero-mcp
packages/seed/       deterministic generator
supabase/migrations/ SQL
fixtures/golden/     protected reference outputs — never edit by hand or by agent
samples/             synthetic input files
docs/                plans, ledger, findings, write-up
scripts/hooks/       scripts called by .kiro/hooks
```

## Naming

- Files: `kebab-case.ts`. React components: `PascalCase.tsx`.
- Tests beside code: `foo.test.ts`; property tests: `foo.pbt.test.ts`.
- Requirement IDs: `TE-` trace engine, `EDI-` X12 ingest, `FAX-` fax/CSV ingest, `FX-` export, `UI-` map UI, `RR-` radar, `GC-` ghost crew. Cite them in task descriptions, test names and commit messages.

## Dependency direction

`core` ← `x12`, `ingest`, `trace`, `export` ← `mcp-server`, `apps/web`. Packages never import from `apps`.

## Commits

`<area>: <what> (<requirement IDs>)` — e.g. `trace: forward traversal through transforms (TE-R2)`.
