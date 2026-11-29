# Requirements — Trace Engine

## Introduction

The trace engine answers two questions for a traceability lot code (TLC): where did it come from, and where did it go. It is deterministic and is the single source of truth for recall scope.

## Requirements

### TE-R1 Backward trace
**User story:** As a QA manager, I want every lot that went into a suspect lot, so that I can find the source.
1. WHEN a backward trace is requested for TLC *t*, THE system SHALL return every lot that is a transitive input of *t* through transform events, including *t* itself.
2. THE system SHALL return, for each lot, its depth from *t* and its TLC source location.

### TE-R2 Forward trace
**User story:** As a QA manager, I want every place a suspect lot reached, so that I can pull product.
1. WHEN a forward trace is requested for TLC *t*, THE system SHALL return every lot transitively derived from *t*, including *t* itself.
2. THE system SHALL return every location that harvested, cooled, packed, shipped, received or transformed any returned lot, with the quantity in pounds per location.

### TE-R3 Mass balance
1. THE system SHALL compute input and output pounds for every transform event in a trace.
2. IF output pounds exceed input pounds × (1 + tolerance), THEN THE system SHALL flag that event in the result. Default tolerance is 2%.

### TE-R4 Orphan lots
1. IF an event references a TLC with no lot record, THEN THE system SHALL create a lot flagged `is_orphan` and include it in trace results with that flag.
2. WHEN a trace is requested for an unknown TLC, THE system SHALL return a not-found error, not an empty success.

### TE-R5 Termination
1. WHILE traversing a graph that contains cycles, THE system SHALL visit each lot at most once and SHALL terminate.
2. THE system SHALL stop at depth 64 and report truncation if reached.

### TE-R6 Performance and measurement
1. WHEN a trace runs on the seed dataset, THE system SHALL return within 10 seconds (target: under 1 second).
2. THE system SHALL measure server-side duration and return it as `durationMs`; it SHALL also record a `trace_runs` row.

### TE-R7 Consistency
1. THE pure TypeScript trace and the SQL trace SHALL return identical lot sets for the same data.

### TE-R8 Tenancy
1. THE system SHALL read from the `demo` tenant and the caller's session tenant only.

## Correctness properties
Properties 3, 4, 5, 9 in `docs/PBT_PLAN.md`.
