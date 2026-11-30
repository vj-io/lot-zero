# Property-based testing findings

Library: fast-check 4.11 with Vitest 5. 200 runs per property locally, 2,000 in the soak (`pnpm test:soak`). Properties
are listed in `docs/PBT_PLAN.md`. This file records only what actually happened. Entries below were found during the
first build (made with Claude Code, see `docs/PRIOR_WORK_DISCLOSURE.md`); add Kiro-session findings under their own date.

## Summary

| # | Property | Status | Real counterexample in shipped code? |
|---|----------|--------|--------------------------------------|
| 1 | X12 round-trip | green, 2,000-run soak green | no |
| 2 | Parser totality | green, 2,000-run soak green | no |
| 3 | Trace duality | green | no |
| 4 | Closure and idempotence | green | no |
| 5 | Mass balance | green | no |
| 6 | Export completeness | green, 2,000-run soak green | no |
| 7 | EPCIS round-trip | green, 2,000-run soak green | one, fixed (below) |
| 8 | Scope monotonicity | green, 2,000-run soak green | no |
| 9 | Cycle safety | green | no |

Each property was checked to be able to fail: mutation sweeps (single deliberate bugs on a scratch copy) were run on
the trace, export, X12 and crew code; the properties or unit tests killed every non-equivalent mutant, and each
survivor got a new test.

## 2026-11-30 — Property 7 EPCIS round-trip

Counterexample (shrunk): a lot whose TLC is `"y\udc00"` (an unpaired UTF-16 surrogate) came back as `"y�"`.
Root cause: such a string cannot be percent-encoded into the LGTIN-style URN that carries the lot code, and the core
`Tlc` schema accepted it.
Fix: the exporter also stores the exact TLC in a `lotzero:tlc` extension field when the URN cannot carry it, and the
core `Tlc` schema now rejects unpaired surrogates (`packages/core/src/model.ts`, unit test in `units.test.ts`).
Removing the exporter fix makes property 7 fail with this counterexample again.
Would a unit test have caught it? Honestly, no — nobody writes a unit test with an unpaired surrogate unless they are
already thinking about it.

## 2026-11-30 — Property 1 positive control was seed-dependent (test fix, not a code bug)

The round-trip property counted how often its "serializer refuses a colliding value" branch ran and required more than
five refusals; on some random seeds only three documents collided, so the test failed intermittently. The refusal branch
now has its own property that always injects a delimiter into a lot value. A mutant that disables the serializer's
collision check fails it.

## 2026-11-30 — X12 997 acknowledgment properties ack-1…ack-5 (Kiro session, edi-necromancer)

New properties in `packages/x12/src/x12-997.pbt.test.ts` (ACK-R1…R7; listed in
`.kiro/specs/edi-997-ack/requirements.md`; the agent drafted it under `packages/x12/spec-drafts/` because its write permissions exclude `.kiro/`, and a human moved it).

No counterexample in shipped code: all properties were green on the first run and in a 2,000-run soak.

Because a first-run pass proves little, a mutation sweep was run on `ack997.ts` (single deliberate bugs, file restored
after each). Killed: AK202 written as a constant `0001`, AK904 ignoring `E`, sender/receiver not swapped in ISA or GS,
SE01 off by one, AK502 `5` dropped. Two mutants survived, both test gaps rather than code bugs:

- `P` (partially accepted) replaced by `E`: generated 856s always had one transaction set, so the group status for
  mixed sets was never reached. Added a property that repeats the set 1–4 times with unique ST02 values and expects
  `A, R, R, …` and AK9 `P`. A third mutant (unmapped extra sets acknowledged as accepted) is killed by it too.
- Serializer collision check limited to the element delimiter: no property put a delimiter into a 997 value. Added
  ACK-R6.2, which injects each active delimiter into ten 997 fields (AK1, AK2, AK3, AK4, AK5, GS, ISA) and expects
  `DELIMITER_COLLISION`.

Would a unit test have caught them? The `P` case, yes: a unit test already covered it, but the properties did not.

## Generator bugs found by positive controls (not code bugs)

- X12: the first `arbAsn856` used so many special characters that almost every document collided, so the round-trip
  branch barely ran; fixed in the generator.
- EPCIS: the first `arbCanonicalEvent` produced unit strings longer than the schema's 10-character limit; fixed in the
  generator.
