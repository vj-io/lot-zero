# Exploration results (task 1): bug-condition tests on the unfixed code

Run on the unfixed code:
`pnpm vitest run packages/x12/src/bfc-core-audit.test.ts packages/ingest/src/bfc-core-audit.test.ts packages/trace/src/bfc-core-audit.test.ts packages/mcp-server/src/bfc-core-audit.test.ts apps/web/app/api/gaps/bfc-core-audit.route.test.ts`

Result: 24 new tests, 22 fail, 2 pass. The two passes are guards for behaviour that must not change: `BFC-R1` "a lot the dataset does not know keeps the ship-from GLN" and `BFC-R8` "one receive plus one ship of 54 lb at one location stays 54 lb". Each failure has the cause named in design.md.

| BFC | Input | Actual (unfixed) | Expected |
|-----|-------|------------------|----------|
| R1 | ship-from DC GLN 0999900000031, known lot TLC-CSK-0931 (source plant 0999900000017), `lots` in context | `tlc_source` = `0999900000031` | `0999900000017` |
| R2 X12 | two senders, same ISA13 and BSN02 | both `x12:000000412:ASN-T1:3` | different ids; equal on re-map |
| R2 fax | one lot, day and origin, two destinations (`bol`) | both `evt-fax-9d2ee98cbff0e7dc` | two ids |
| R3 pack | `HL*3*2*P` with `REF*LT`, item `HL*4*3*I` without lot | no event, `MISSING_LOT` | one event with the pack lot |
| R3 extra | item with two `REF*LT` | one event, generic `UNKNOWN_SEGMENT` | `EXTRA_LOT_NOT_MAPPED` naming `TLC-CSK-0932` |
| R4 DUNS | `N1*ST*…*1*123456789` | 997 status `E` | `R`, no event |
| R4 qualifier 9 | `N1*ST*SOME PLANT*9*1234567890123` | location `loc-gln-1234567890123` created | none created |
| R5 | sample CSV, TLC-CSK-0931 | no `tlc_source` | `loc-hollow-creek-plant-1` |
| R6 | confirmed sample cooling record | no `harvest_location`; `missing_kde` gap | `Marrow Field, Block 7`; no gap |
| R7 trace | `dataGaps(ds, 'tp-nobody')` | `[]` | `NOT_FOUND` error |
| R7 MCP | `list_data_gaps {partnerId:'tp-does-not-exist'}` | `count: 0` | `isError`, `_meta.code NOT_FOUND` |
| R7 route | `GET ?partnerId=tp-nobody`, `POST {partnerId}` | 200 | 404 |
| R8 | same 54 lb receipt twice at one store | 54 lb | 108 lb |
| R9 | `SN1*1*0*CA` | event with quantity 0 | no event, `ZERO_QUANTITY` naming the lot |
| R10 | CSV time `07:15 PM`, `7:15 pm` | `T00:00:00` | `T19:15:00-08:00` |
| R10 | CSV time `quarter past seven` | `T00:00:00` | row 1 `BAD_VALUE` on `eventTime` |
| R10 | `toIso('2026-11-27','soonish')` | ok (midnight) | error |
| R11 | `Date Shipped` before `Date Received`, cte receive | `Date Shipped` | `Date Received` |
| R11 | `Lot,Lot,Qty` | 2 unique keys for 3 columns; value from last `Lot` | 3 unique keys; value of mapped column; `ambiguous: ['Lot']` |
| R12 | transform with only an output line (500 lb) | `flagged: true`, gap `mass_balance` | `status: 'unknown'`, `unknownReason`, gap `mass_balance_unknown` |

Test helpers: `packages/x12/src/testing/bfc-edi.ts` (test-only EDI builder).

# Task 2: preservation run on the unfixed code

`pnpm vitest run packages/x12 packages/ingest packages/trace packages/export packages/core packages/mcp-server apps/web/app/api packages/seed`: 79 files pass, 5 files fail, and the only failing tests are the 22 bug-condition tests above. All new `*.preservation.test.ts` files pass (x12 12, ingest 8, trace 7, mcp-server 4, route 2), and so do the existing property tests and `packages/seed/src/golden.test.ts`. The seed 412 tables (location pounds for the scenario lot and every lot, mass-balance rows, data gaps, per-partner gaps, Hold Lists) are pinned by digests taken from the unfixed code; scope figures (2,544 lb at 25 stores, 810 lb at 7 stores) and ev-04266 (1,640 in, 1,734 out, flagged) are pinned inline.

Not added: separate new fast-check preservation properties. The existing `x12.pbt.test.ts`, `x12-997.pbt.test.ts` and `trace.pbt.test.ts` run unchanged and pass, and they cover parser totality, round trip and the trace invariants.
