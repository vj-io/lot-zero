# Design — FDA Export, EPCIS Export, Scope

Package: `packages/export`. Pure functions; file bytes produced in memory.

## Modules

| File | Exports |
|------|---------|
| `rows.ts` | `buildRows(trace, events, lots, locations, range?): FdaRow[]` — the single place row logic lives |
| `csv.ts` | `toCsv(rows): string` |
| `xlsx.ts` | `toXlsx(rows, meta): Promise<Uint8Array>` (exceljs) |
| `sanitize.ts` | `neutralise(cell)` |
| `epcis.ts` | `toEpcis(events, lots, locations): EpcisDocument`, `fromEpcis(doc): CanonicalEvent[]` |
| `scope.ts` | `scopeShrink(graph, tlc, windowDays): ScopeResult` |

## FdaRow

Typed object with one field per column in `docs/FDA_EXPORT_COLUMNS.md`. `COLUMNS` is a single ordered array used by both CSV and XLSX so they cannot drift.

## EPCIS mapping

- Lot identifier: class-level URN from GTIN + TLC; if GTIN is missing, a private-namespace URN from tenant + TLC.
- Location identifier: SGLN-style URN from GLN; fallback private namespace.
- Canonical fields with no EPCIS home (`sourceFormat`, `confidence`, `rawRef`, KDE map) go in a `lotzero:` extension namespace so the round-trip is lossless.
- `eventTime` keeps its offset in `eventTimeZoneOffset`.

## Scope algorithm

```
lotLevel  = forward(t) → finished lots F → stores that received any lot in F
skuLevel  = all finished lots with sku ∈ skus(F) and production date within ±N days of dates(F)
            → stores that received any of those
shrinkPct = 1 − lotLevel.lbs / skuLevel.lbs
```
`F ⊆ skuLevel lots` by construction, which gives FX-R6.2; the property test checks the implementation honours it.

## API

- `GET /api/export/fda` — streams file; headers `X-Row-Count`, `X-Generation-Ms`.
- `GET /api/export/epcis` — `application/ld+json`.
- `GET /api/scope`.
- MCP tools `export_fda_sheet`, `export_epcis`, `scope_shrink`.

## Testing

Unit per CTE row shape; injection cases; XLSX opens and has both sheets. Property: PBT 6, 7, 8. Golden: scenario 0412 CSV snapshot.
