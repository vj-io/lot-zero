# Architecture

## Components

```
                 ┌────────────── apps/web (Next.js, Vercel) ──────────────┐
 upload / chat → │ Intake UI   Haunted Map   Doom Clock   Radar   Crew UI │
                 │        │           ▲            │         │       ▲    │
                 │   /api/ingest  /api/trace  /api/export /api/radar /api/crew
                 └────────┼───────────┼────────────┼─────────┼───────┼────┘
                          ▼           │            ▼         ▼       │
   packages/x12  ─┐                   │      packages/export   openFDA│
   csv-mapper    ─┼→ canonical events─┤                               │
   fax-extract   ─┘        │          │                               │
                           ▼          │                               │
                  Supabase Postgres ──┘ (trace_back / trace_forward)  │
                           ▲                                          │
                 packages/mcp-server (lotzero-mcp) ───────────────────┘
                    ▲              ▲                 ▲
                 Kiro (dev)   web agents      lotzero-crew (Kiro Crew app)
```

## Stack

| Layer | Choice | Note |
|-------|--------|------|
| Monorepo | pnpm workspaces, TypeScript strict | |
| Web | Next.js App Router, React, Tailwind, shadcn/ui | |
| Graph | `@xyflow/react` with a custom tiered layout | not force-directed |
| Motion | Framer Motion | respect reduced motion |
| DB | Supabase Postgres | RLS by `tenant_id` |
| Validation | Zod at every boundary | |
| Tests | Vitest, fast-check, Playwright | |
| XLSX | exceljs | |
| Agents | Plain tool-calling over `lotzero-mcp` | add a framework only if it earns its place |
| Vision | LLM vision API, JSON output validated by Zod | key server-side |
| MCP | `@modelcontextprotocol/sdk` | stdio for Kiro; HTTP for web/Crew |
| Hosting | Vercel (web), Supabase (db) | must stay up until 29 Jan 2027 |

Pin exact versions on Day 1 and record them in `.kiro/steering/tech.md`.

## Repo layout

```
lot-zero/
  .kiro/                      # committed, never ignored
  apps/web/
    app/(routes)/  app/api/  components/  lib/
  packages/
    core/        # types, Zod schemas, canonical event model
    x12/         # tokenizer, 856/850 parser, serializer
    ingest/      # csv-mapper, fax-extract, whatsapp
    trace/       # pure in-memory trace + SQL callers, mass balance
    export/      # fda sheet (csv/xlsx), epcis json-ld
    mcp-server/  # lotzero-mcp
    seed/        # deterministic generator
  supabase/migrations/
  fixtures/golden/            # protected by hook
  samples/
  docs/
  LICENSE  README.md
```

## Canonical model

Schema is in `supabase/migrations/0001_init.sql`. Core idea:

- `events` — one row per CTE occurrence.
- `event_lots` — which TLCs an event touched and in what role (`input`, `output`, `subject`).
- Lot genealogy is **derived**: in a Transform event every `input` TLC is a parent of every `output` TLC.
- Movement is derived from Ship/Receive events (`subject` TLC, from/to location).

```ts
type CteType = 'harvest'|'cool'|'initial_pack'|'ship'|'receive'|'transform';
type SourceFormat = 'x12'|'csv'|'fax'|'whatsapp'|'manual'|'seed';

interface CanonicalEvent {
  id: string; tenantId: string;
  cteType: CteType;
  epcisType: 'ObjectEvent'|'TransformationEvent'|'AggregationEvent';
  eventTime: string;            // ISO 8601 with offset
  locationId: string;           // where it happened
  fromLocationId?: string; toLocationId?: string;   // ship / receive
  lots: { tlc: string; role: 'input'|'output'|'subject'; quantity: number; uom: string }[];
  kdes: Record<string,string>;  // ref_doc_type, ref_doc_number, tlc_source, ...
  sourceFormat: SourceFormat;
  confidence: number;           // 1.0 for structured sources
  rawRef?: string;              // pointer to uploaded file + segment/row
}
```

## API contracts

All responses are JSON unless noted. Errors: `{ error: { code, message, details? } }`.

| Method | Path | Request | Response |
|--------|------|---------|----------|
| POST | `/api/ingest/x12` | file | `{ jobId, events[], warnings[] }` |
| POST | `/api/ingest/csv` | file, optional `mapping` | `{ jobId, proposedMapping, preview[] }` then `{ events[] }` on confirm |
| POST | `/api/ingest/fax` | file | `{ jobId, extraction: { fields: {key,value,confidence}[] } }` — **pending** |
| POST | `/api/ingest/confirm` | `{ jobId, fields }` | `{ events[] }` |
| POST | `/api/ingest/whatsapp` | provider webhook | `200` |
| GET | `/api/trace/{tlc}?direction=back\|forward\|both` | — | `{ rootTlc, nodes[], edges[], lots[], locations[], massBalance[], durationMs }` |
| GET | `/api/export/fda?tlc=&from=&to=&format=csv\|xlsx` | — | file |
| GET | `/api/export/epcis?tlc=` | — | `application/ld+json` |
| GET | `/api/scope?tlc=` | — | `{ lotLevel:{lbs,stores}, skuLevel:{lbs,stores}, shrinkPct }` |
| GET | `/api/radar?since=YYYYMMDD` | — | `{ source:'live'\|'cached', fetchedAt, matches[] }` |
| POST | `/api/crew/investigate` | `{ tlc }` | SSE stream of agent steps |
| POST | `/api/demo/reset` | — | `204` |

## MCP server — `lotzero-mcp`

| Tool | Input | Output |
|------|-------|--------|
| `trace_lot` | `{ tlc, direction }` | trace result |
| `export_fda_sheet` | `{ tlc, format }` | file URL + row count |
| `export_epcis` | `{ tlc }` | JSON-LD |
| `openfda_search` | `{ since, query? }` | enforcement records |
| `ingest_edi` | `{ content }` | events or parse error |
| `scope_shrink` | `{ tlc }` | scope comparison |
| `list_data_gaps` | `{ partnerId? }` | orphan lots, missing KDEs |

One server, three consumers: Kiro while developing, the web app's Ghost Crew, the Crew app. That reuse is a write-up point — keep it true.

## Trace algorithm

- SQL: recursive CTEs over the derived `lot_edges` view, using `UNION` (not `UNION ALL`) so rework loops terminate. See migration.
- TypeScript: the same logic as a pure function over an in-memory graph in `packages/trace`. Property tests run against the pure function; an integration test checks SQL and pure results agree on the seed.
- Forward trace result = descendant lots ∪ every location that shipped, received or transformed any of them.
- Mass balance per Transform: `sum(outputs) ≤ sum(inputs) × (1 + tolerance)` after unit normalisation to pounds.
- `durationMs` is measured server-side around the query and returned as-is.

## EPCIS 2.0 export

- `EPCISDocument` with the GS1 EPCIS 2.0 JSON-LD `@context`.
- Ship/Receive/Harvest/Cool/Pack → `ObjectEvent` with `bizStep` (`shipping`, `receiving`, `commissioning`, …) and `quantityList`.
- Transform → `TransformationEvent` with `inputQuantityList` / `outputQuantityList`.
- Lots as class-level identifiers (LGTIN-style URNs built from GTIN + TLC); locations as SGLN-style identifiers from GLN. Seed GTINs/GLNs are synthetic and labelled so.
- Round-trip `fromEpcis(toEpcis(e)) ≡ e` is property-tested.

## Demo tenancy

- `tenant_id = 'demo'` holds the seed; read-only.
- Each browser session gets `sess_<uuid>` in an httpOnly cookie. Reads use `tenant_id IN ('demo', session)`. Writes go to the session tenant.
- Reset deletes the session tenant's rows. A scheduled job purges session tenants older than 24 h.

## Agents (Ghost Crew)

| Agent | Tools | Job |
|-------|-------|-----|
| Tracer | `trace_lot`, `list_data_gaps` | find source and spread; name data gaps |
| Scribe | `export_fda_sheet`, `export_epcis` | produce the files |
| Herald | none (text) | draft customer/retailer notice from the trace result |
| Auditor | `trace_lot` (fresh call), `scope_shrink` | re-derive the affected set independently; flag any mismatch |

The deterministic engine is the source of truth. Agents orchestrate and explain; they never compute the affected set themselves.
