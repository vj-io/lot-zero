# Task 1 — bug condition exploration results (unfixed code)

Command: `pnpm vitest run packages/export/src/rows.test.ts packages/trace/src/trace.test.ts apps/web/lib/ui/format.test.ts`

Result: 7 new tests failed, and all 32 existing tests in these files passed. `pnpm exec tsc -p tsconfig.json --noEmit` and `pnpm --filter @lotzero/web typecheck` are clean. No production code was changed.

| Test | File | Observed counterexample | Confirms root cause |
|------|------|-------------------------|---------------------|
| BFA-R1 / FX-R1.1, FX-R1.2, TE-R2.1 | `packages/export/src/rows.test.ts` | No row for TLC-GRL-8268 on BR-HC-20261124-02 (received `[]`, expected `input 380 LB Green leaf lettuce`). Seed 412 export has 78 rows, not 82 (count measured separately). | Trace-keyed filter `if (!product.has(l.tlc)) continue` (`rows.ts:80`) |
| BFA-R2 / FX-R1.1, FX-R2.2 | `packages/export/src/rows.test.ts` | One row `RAW-1 input/output 10 LB`; the `output 4 CA` row is missing | Per-TLC fold (`rows.ts:78-87`) |
| BFA-R6 / FX-R1.2 | `packages/export/src/rows.test.ts` | initial_pack column 11 is `''`, expected `Gorse Packers (GLN 0999900000444)` | `hasSource` excludes initial_pack (`rows.ts:91`); the cool column 15 assertion comes after it and was not reached |
| BFA-R3 / TE-R3.1, TE-R3.2, GC-8 | `packages/trace/src/trace.test.ts` | `massBalanceRow` returns `{ eventId, flagged: false, inputLb: 100, outputLb: 0, … }` with no `status` / `unknownLbTlcs` | Missing pounds read as zero (`index.ts:203-220`) |
| BFA-R4 / TE-R4, GC-8 | `packages/trace/src/trace.test.ts` | `dataGaps(generateSeed(412))` has 0 `missing_cte` gaps, expected 1 (TLC-ROM-0412, `ev-04243`, Coldharbour Cooling) | No cooler-receive → cool check (`gaps.ts`) |
| BFA-R5 / TE-R2.2 | `packages/trace/src/trace.test.ts` | Hollow Creek Plant 1 has `quantityLb: 9024` and no `inputLb` / `outputLb` | One figure per location (`index.ts:178-200`) |
| BFA-R5 / TE-R2.2 (UI) | `apps/web/lib/ui/format.test.ts` (new) | `locationPounds` is not exported from `format.ts` (guard returned false) | Helper missing |

Notes for later tasks:

- The existing tests `FX-R2.2: a TLC on two lines of one event is one row (roles joined…)` and `FX-R1.2 cool: cooling date; field name empty` in `rows.test.ts` assert today's defective behavior. They will conflict with BFA-R2 and BFA-R6 once the fix lands (task 3.5).
- `format.test.ts` reads `locationPounds` through a type guard so the web typecheck passes before the helper exists. Task 3.9 can switch it to a direct import.
