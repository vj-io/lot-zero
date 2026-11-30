# Property-based testing plan

Library: **fast-check** with Vitest. Properties run against pure functions in `packages/*`. Default 200 runs locally, 2,000 in the nightly soak.

## Generators

| Generator | Produces |
|-----------|----------|
| `arbTlc` | TLC strings, including awkward characters that collide with X12 delimiters |
| `arbAsn856` | structurally valid 856 documents: random delimiters, 1–5 shipments, 1–20 items, lots, quantities |
| `arbSupplyDag` | layered supply chains: 1–5 tiers, fan-in and fan-out at transforms, quantities that conserve mass within tolerance |
| `arbSupplyGraphWithRework` | as above plus back-edges (rework loops) |
| `arbCanonicalEvent` | any valid canonical event |

## Properties

| # | Name | Statement | Requirement |
|---|------|-----------|-------------|
| 1 | X12 round-trip | `parse(serialize(asn))` deep-equals `asn` | EDI-R2 |
| 2 | Parser totality | for any byte string, `parse` returns `Ok` or `ParseError{segmentIndex}` and never throws | EDI-R3 |
| 3 | Trace duality | `a ∈ back(b)` ⇔ `b ∈ forward(a)` | TE-R1, TE-R2 |
| 4 | Closure and idempotence | every lot in `back(x)` for `x ∈ back(t)` is in `back(t)`; tracing twice gives the same set | TE-R1 |
| 5 | Mass balance | on `arbSupplyDag`, no transform is flagged; after inflating one output beyond tolerance, exactly that transform is flagged | TE-R3 |
| 6 | Export completeness | FDA sheet rows equal, by (event, TLC, role, unit), the in-scope lines of traced lots plus the input lines of in-scope transforms; every (event, traced TLC) pair is covered; no duplicates; sorted by event time, CTE, TLC, event id, role, unit | FX-R1, FX-R2 |
| 7 | EPCIS round-trip | `fromEpcis(toEpcis(e))` deep-equals `e` | FX-R4 |
| 8 | Scope monotonicity | lot-level affected locations ⊆ SKU-level affected locations | FX-R6 |
| 9 | Cycle safety | on `arbSupplyGraphWithRework`, trace terminates and visits each lot at most once | TE-R5 |

## When a property fails

1. Do not edit the property to make it pass.
2. Copy the shrunk counterexample into `docs/PBT_FINDINGS.md`:

```
## <date> — Property <#> <name>
Counterexample (shrunk): ...
Root cause: ...
Fix: <commit> · Bugfix spec: .kiro/specs/bugfix-<slug>/
Would a unit test have caught it? <honest answer>
```

3. Open a bugfix spec in Kiro, fix, add the counterexample as a regression unit test.

The write-up's PBT section is built only from this file. If nothing was found, say so.
