# Design — Trace Engine

## Overview

Two implementations of one algorithm:

- `packages/trace/src/graph.ts` — pure functions over an in-memory `LotGraph`. Property-tested.
- `supabase/migrations/0001_init.sql` — `trace_back`, `trace_forward`, `locations_for_lots`, `transform_mass_balance`. Used in production.

An integration test asserts they agree on the seed (TE-R7).

## Types

```ts
interface LotGraph {
  lots: Map<string, Lot>;
  parents: Map<string, Set<string>>;   // child tlc -> parent tlcs
  children: Map<string, Set<string>>;  // parent tlc -> child tlcs
  events: CanonicalEvent[];
}
interface TraceResult {
  rootTlc: string;
  direction: 'back'|'forward'|'both';
  lots: { tlc: string; depth: number; isOrphan: boolean; productName: string; sourceLocationId?: string }[];
  locations: { locationId: string; type: LocationType; quantityLb: number; tlcs: string[] }[];
  nodes: GraphNode[]; edges: GraphEdge[];          // for the map
  massBalance: { eventId: string; inputLb: number; outputLb: number; flagged: boolean }[];
  truncated: boolean;
  durationMs: number;
}
```

## Functions

| Function | Notes |
|----------|-------|
| `buildGraph(events, lots)` | derives parent/child maps from transform events |
| `back(graph, tlc)` / `forward(graph, tlc)` | BFS with a visited set; depth cap 64 |
| `locationsFor(graph, tlcs)` | aggregates pounds per location from ship/receive/other events |
| `massBalance(graph, tlcs, tolerance)` | per transform event |
| `toMapGraph(result, locations)` | nodes = locations, edges = shipments between them, each tagged affected/unaffected |
| `traceSql(client, session, tlc, direction)` | calls the SQL functions, assembles the same `TraceResult` |

## API

`GET /api/trace/[tlc]` → validates TLC, resolves session tenant, calls `traceSql`, times it with `performance.now()`, inserts `trace_runs`, returns `TraceResult`. 404 for unknown TLC (TE-R4.2).

## Error handling

`Result<TraceResult, TraceError>` where `TraceError = { code: 'NOT_FOUND'|'DB_ERROR', message }`.

## Testing

- Unit: small hand-built graphs (linear, fan-in, fan-out, diamond, cycle, orphan).
- Property: PBT 3, 4, 5, 9.
- Integration: SQL vs pure on the seed; golden snapshot `fixtures/golden/scenario-0412.json`.
