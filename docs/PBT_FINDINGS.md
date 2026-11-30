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

## 2026-11-30 — X12 856/850 parser and asnToEvents mutation sweep (Kiro session, edi-necromancer)

Target: `packages/x12/src/{delimiters,tokenize,envelope,common,asn856,po850,canonical,index}.ts` as changed by
`.kiro/specs/bugfix-core-audit-2026-11-30` (BFC-R1 TLC Source, BFC-R2 event ids, BFC-R3 lot inheritance and extra lots,
BFC-R4 N103 rule, BFC-R9 zero quantity). Requirements covered: EDI-R1.1 to R1.3, R2.1, R2.2, R3.1 to R3.4, R4.1, R5.1,
R5.2 and the BFC rules above that live in `packages/x12`.

**Baseline before the first mutant:** `pnpm vitest run packages/x12` was green: 8 test files, **114 tests passed**.
**After:** 11 test files, **151 tests passed** (37 new tests, all in new files; no existing test or property was edited).

Method: one deliberate mutant at a time applied to the real file, `perl -e 'alarm 180; exec @ARGV' pnpm vitest run packages/x12`
with output written to a file, then `git checkout -- <file>` and `git diff --quiet -- <file>` before the next one (the
harness aborts if the restore is not byte-exact). 185 runs: 184 mutants and 1 harness control (A51, a string replaced by
itself, which must survive and did). No mutant hung; A49 (the HL cycle check removed) crashed the worker by exhausting
the heap, which counts as killed.

| Outcome | Count |
|---------|-------|
| Killed by the existing tests | 89 |
| Survived, test gap, now killed by a new property (each re-applied against the new files only and seen to fail) | 88 |
| Survived, equivalent (argued in the table) | 7 |
| Harness control | 1 |

**Real bug found in the shipped code: none.** Every new property passed on the unmodified code on its first run, so
there is no shrunk counterexample to record and no source file was changed (all eight files under test are
byte-identical to HEAD). The sweep found test gaps only. One observation, not a bug: `x12DateTime` refuses years
0000 to 0099 (a side effect of `Date.UTC` mapping them to 19xx). The new calendar oracle pins that behaviour with a
comment, so a change to it will be a visible decision.

### New properties

Files: `x12-mutation-env.pbt.test.ts`, `x12-mutation-asn.pbt.test.ts`, `x12-mutation-canonical.pbt.test.ts`, builders in
`testing/mut-doc.ts`. Each test name cites its requirement; each has a positive control (a counter per branch, asserted
above zero) and the date oracle also pins one example per branch, because a control that depended on the random draw
failed once in ten runs before that (a test fix, not a code bug). The final set ran 40 times in a row with no failure.

| Property (test name starts with) | Kills |
|---|---|
| EDI-R3.1 wrong char at any of the 16 ISA separator positions; illegal char as ISA16 or terminator; 106 vs 105 characters and a non-ISA start; `parseEnvelope` with a non-ISA first segment | D02 D03 D07 D11 E18 |
| EDI-R3.1 UNBALANCED_ENVELOPE names index, segment id and message for 9 kinds of damage | E07-E11 E14 E16 E17 E24 |
| EDI-R3.2 count and control-number warnings carry their own segment index, across 1-3 groups of 1-2 sets; empty group GE01 | E13 E19 E21 E22 |
| EDI-R3.4 stray segments before ST, between SE and GE, after IEA; envelope warnings before body warnings; UNKNOWN_TRANSACTION_SET index; EDI-R3.3 segment cap boundary | E12 E23 I02 I04 I05 I06 I08 I11 I13 |
| EDI-R3.1 whitespace after a segment id and CR/LF mixes | T04 |
| EDI-R1.1 / R4.1 first segment wins, duplicate reported (13 856 kinds, BEG, PID) and PID before PO1 | A05 A07 A18 A19 A21 A22 A25 A28 A46-A48 P01 P03 P11 |
| EDI-R3.2 / R4.1 required-element errors name segment, position and reason | A01 A37 P07 P08 P10 P13 |
| EDI-R3.3 digit strings of 300-400 digits (Infinity); LIN and PO1 pairs model | C03 C08 |
| EDI-R3.2 / R3.4 BSN after HL, segment after CTT, nested orders, third N1, extra shipment loops and CTT01, item under an extra shipment | A06 A08 A11 A16 A27 A29 A31 |
| BFC-R3 lot inheritance model (nearest first, unused lots reported, empty REF*LT) | A13 A14 A15 A30 |
| BFC-R2 one-field-at-a-time id sensitivity, ST02 read from ST02, `:` shifting between fields | A33 K40 K42 K44 |
| EDI-R1.1 x12DateTime against a calendar oracle, every bound | K02-K04 K06 K08-K10 |
| EDI-R1.1 findProduct (UK before UP, 8-14 digits, padding) and UNKNOWN_PRODUCT | K11-K13 K32 |
| EDI-R1.1 GLN rule and NO_GLN reasons, location reuse, name/city cut, no event means no new location | K15 K20-K22 K25 K50 |
| BFC-R1 TLC Source follows the first resolvable lot record | K26 K27 |
| BFC-R9 item warnings (zero only for exactly 0, segmentIndex, rawRef) | K30 K48 K49 K51 |

### Every mutant

| # | file:line | change | requirement | result |
|---|-----------|--------|-------------|--------|
| D01 | delimiters.ts:13 | ISA length 106 -> 105 | EDI-R3.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+27 more) |
| D02 | delimiters.ts:38 | ISA_TOO_SHORT guard < -> <= | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: 106 characters is long enough (then a missing IEA), 105 is ISA_TOO_SHO… |
| D03 | delimiters.ts:39 | drop the starts-with-ISA guard | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: 106 characters is long enough (then a missing IEA), 105 is ISA_TOO_SHO… |
| D04 | delimiters.ts:14 | component separator read at 103 instead of 104 | EDI-R1.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+27 more) |
| D05 | delimiters.ts:43 | drop the fixed-position separator check | EDI-R3.1 | KILLED by x12 › EDI-R3.1: truncated ISA -> ISA_TOO_SHORT; garbage ISA -> BAD_DELIMITERS |
| D06 | delimiters.ts:31 | distinct-delimiter check weakened (two may be equal) | EDI-R3.1 | KILLED by x12 › EDI-R2.2: a value with an active delimiter or line break is an error and emits n… |
| D07 | delimiters.ts:26 | space accepted as delimiter | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: a letter, digit, space or tab as component separator or segment termin… |
| D08 | delimiters.ts:26 | alphanumeric delimiter accepted | EDI-R3.1 | KILLED by x12 › EDI-R3.1: truncated ISA -> ISA_TOO_SHORT; garbage ISA -> BAD_DELIMITERS |
| D09 | delimiters.ts:20 | isaFields off by one | EDI-R1.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+13 more) |
| D10 | delimiters.ts:43 | skip the check of position 3 (the element separator itself) | EDI-R3.1 | SURVIVED, equivalent: index 3 is read as d.element itself, so checking it can never fail |
| D11 | delimiters.ts:43 | skip the check of the last separator (before ISA16) | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: a wrong character at any of the 16 ISA separator positions is BAD_DELI… |
| D12 | delimiters.ts:15 | segment terminator read at 104 | EDI-R1.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+27 more) |
| T01 | tokenize.ts:7 | leading whitespace between segments not stripped | EDI-R3.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+28 more) |
| T02 | tokenize.ts:8 | empty pieces kept as segments | EDI-R3.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+27 more) |
| T03 | tokenize.ts:10 | segment index off by one | EDI-R3.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+5 more) |
| T04 | tokenize.ts:10 | segment id not trimmed | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: spaces after a segment id and any mix of CR/LF/space between segments … |
| T05 | tokenize.ts:7 | trailing whitespace of a segment trimmed too | EDI-R2.1 | KILLED by x12-997.pbt › ACK-R2, R5, R6, R7.1: parse997(serialize997(build997(...))) is the same 997, ack… (+2 more) |
| E01 | envelope.ts:56 | SE01 expected count off by one | EDI-R3.2 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+27 more) |
| E02 | envelope.ts:57 | SE02 compared with ST01 not ST02 | EDI-R3.2 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+27 more) |
| E03 | envelope.ts:65 | GE01 expected count off by one | EDI-R3.2 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+26 more) |
| E04 | envelope.ts:66 | GE02 compared with GS05 not GS06 | EDI-R3.2 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+26 more) |
| E05 | envelope.ts:72 | IEA01 expected count off by one | EDI-R3.2 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+26 more) |
| E06 | envelope.ts:73 | IEA02 compared with ISA12 not ISA13 | EDI-R3.2 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+26 more) |
| E07 | envelope.ts:71 | drop 'IEA before GE' guard | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E08 | envelope.ts:64 | drop 'GE before SE' guard | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E09 | envelope.ts:50 | drop 'ST inside open ST' guard | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E10 | envelope.ts:49 | drop 'ST outside GS' guard | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E11 | envelope.ts:41 | second ISA tolerated | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E12 | envelope.ts:36 | segments after IEA not recorded as stray | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: a stray segment before ST, between SE and GE, or after IEA warns at it… |
| E13 | envelope.ts:20 | empty count element read as 0 | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.2: an empty group warns unless its GE01 is 0 (an empty GE01 is not a zero… |
| E14 | envelope.ts:80 | end-of-file error points at the second-last segment | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E15 | envelope.ts:83 | missing IEA tolerated | EDI-R3.1 | KILLED by x12 › EDI-R3.1: unbalanced envelope, unknown transaction set, missing required segment… |
| E16 | envelope.ts:81 | missing SE at end tolerated | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E17 | envelope.ts:82 | missing GE at end tolerated | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| E18 | envelope.ts:15 | drop the isa.id check | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: parseEnvelope refuses a first segment that is not ISA, and an empty li… |
| E19 | envelope.ts:22 | count/control mismatch warning loses its segment index | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.2: g groups of 1-2 sets: correct counts give no warning, one wrong elemen… |
| E20 | envelope.ts:56 | SE01 mismatch uses the wrong warning code | EDI-R3.2 | KILLED by bfc-core-audit.preservation › BFC-R3: a wrong SE count and a missing HL parent keep today's outcomes (EDI-R3.2… (+1 more) |
| E21 | envelope.ts:45 | GE01 count not reset per group | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.2: g groups of 1-2 sets: correct counts give no warning, one wrong elemen… |
| E22 | envelope.ts:45 | IEA01 group count stuck at 1 | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.2: g groups of 1-2 sets: correct counts give no warning, one wrong elemen… |
| E23 | envelope.ts:77 | segments between SE and the next ST appended to the previous body | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: a stray segment before ST, between SE and GE, or after IEA warns at it… |
| E24 | envelope.ts:40 | second-ISA error points at the first ISA | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missin… |
| C01 | common.ts:8 | quantity regexp loses its end anchor | EDI-R3.3 | KILLED by x12 › EDI-R3.1: unbalanced envelope, unknown transaction set, missing required segment… |
| C02 | common.ts:8 | quantity regexp loses its start anchor (negative numbers) | EDI-R3.3 | KILLED by x12 › EDI-R3.1: unbalanced envelope, unknown transaction set, missing required segment… |
| C03 | common.ts:10 | Infinity accepted as a quantity | EDI-R3.3 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.3: a digit string of any length is accepted exactly when its value is fin… |
| C04 | common.ts:15 | sender read from ISA08 | EDI-R1.1 | KILLED by bfc-core-audit › BFC-R2: two senders with the same ISA13 and BSN02 get different ids, and ids are… (+1 more) |
| C05 | common.ts:15 | control number read from ISA12 | EDI-R5.2 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+2 more) |
| C06 | common.ts:15 | sender not trimmed | EDI-R5.2 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+1 more) |
| C07 | common.ts:15 | receiver not trimmed | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+1 more) |
| C08 | common.ts:24 | qualifier with empty id kept | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: LIN and PO1 qualifier/id pairs keep exactly the pairs with both parts … |
| C09 | common.ts:21 | pairs loop bound loosened | EDI-R1.1 | SURVIVED, equivalent: the extra iteration reads el[length] = undefined and q && v is false, so nothing is pushed |
| C10 | common.ts:4 | opt keeps the empty string | EDI-R1.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+34 more) |
| C11 | common.ts:15 | ISA09/ISA10 swapped | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+1 more) |
| C12 | common.ts:21 | pairs step 1 instead of 2 | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+1 more) |
| A01 | asn856.ts:43 | HL03 level made optional | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.2: HL01, HL03, SN102 and SN103 errors carry the segment, the element posi… |
| A02 | asn856.ts:44 | duplicate HL id accepted | EDI-R3.2 | KILLED by x12 › EDI-R1.3: HL cycle and duplicate id are errors, not hangs |
| A03 | asn856.ts:45 | item cap off by one | EDI-R3.3 | KILLED by x12 › EDI-R3.1: more than MAX_SESSION_EVENTS (2000) item loops -> TOO_LARGE at the fir… |
| A04 | asn856.ts:45 | item cap counts every HL | EDI-R3.3 | KILLED by x12 › EDI-R1.3: a 20,000-HL parent chain resolves in linear time (was quadratic: 16,00… (+1 more) |
| A05 | asn856.ts:50 | last BSN wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A06 | asn856.ts:50 | BSN inside an HL loop taken as the BSN | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.2: BSN after the first HL is not a BSN, and a segment after CTT never joi… |
| A07 | asn856.ts:51 | last CTT wins | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A08 | asn856.ts:52 | segments after CTT stay attached to the last HL | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.2: BSN after the first HL is not a BSN, and a segment after CTT never joi… |
| A09 | asn856.ts:61 | last shipment loop mapped instead of the first | EDI-R3.4 | KILLED by x12 › EDI-R1.3: memoised resolution keeps nearest-order, extra-shipment and cycle sema… |
| A10 | asn856.ts:73 | children of an ignored shipment loop are mapped | EDI-R3.4 | KILLED by x12 › EDI-R1.3: memoised resolution keeps nearest-order, extra-shipment and cycle sema… |
| A11 | asn856.ts:74 | item takes the outermost order, not the nearest | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: an item belongs to its nearest order loop, however deeply orders nest |
| A12 | asn856.ts:79 | extra-shipment warning dropped | EDI-R3.4 | KILLED by x12 › EDI-R1.3: memoised resolution keeps nearest-order, extra-shipment and cycle sema… |
| A13 | asn856.ts:83 | empty REF*LT counts as a lot for inheritance | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R3: an item takes its own REF*LT, else the nearest ancestor lot (pack, pack,… |
| A14 | asn856.ts:92 | inherited REF*LT also reported as unknown segment | EDI-R3.4 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R3: an item takes its own REF*LT, else the nearest ancestor lot (pack, pack,… |
| A15 | asn856.ts:92 | farthest ancestor lot wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R3: an item takes its own REF*LT, else the nearest ancestor lot (pack, pack,… |
| A16 | asn856.ts:87 | ignored items take part in lot inheritance | EDI-R3.4 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.4: an item under an extra shipment loop does not use up its order ancesto… |
| A17 | asn856.ts:106 | TD503 preferred to TD505 for the carrier | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+2 more) |
| A18 | asn856.ts:106 | last TD5 wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A19 | asn856.ts:107 | last BM wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A20 | asn856.ts:110 | ship time read from DTM04 | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+1 more) |
| A21 | asn856.ts:108 | last DTM*011 wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A22 | asn856.ts:111 | last N1*SF/ST wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A23 | asn856.ts:112 | N103 and N104 swapped | EDI-R1.1 | KILLED by bfc-core-audit.pbt › BFC-R1: a known lot gets its source GLN, any other lot the ship-from GLN (EDI-R1… (+31 more) |
| A24 | asn856.ts:113 | SF and ST swapped | EDI-R1.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+33 more) |
| A25 | asn856.ts:115 | last N3 wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A26 | asn856.ts:118 | N402 read from N403 | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … |
| A27 | asn856.ts:121 | N3/N4 after a third N1 attach to the previous party | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a third N1 ends the party, so its N3 never attaches to the ship-from o… |
| A28 | asn856.ts:138 | last PRF wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A29 | asn856.ts:145 | HL segment of an ignored loop not preserved | EDI-R3.4 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.4: extra shipment loops are preserved and reported, and CTT01 counts ever… |
| A30 | asn856.ts:158 | pack-loop lot reported as unknown even when inherited | EDI-R3.4 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R3: an item takes its own REF*LT, else the nearest ancestor lot (pack, pack,… |
| A31 | asn856.ts:161 | CTT01 counts mapped HLs only | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.4: extra shipment loops are preserved and reported, and CTT01 counts ever… |
| A32 | asn856.ts:161 | CTT01 check dropped | EDI-R3.2 | KILLED by x12 › EDI-R3.3: wrong CTT01 is a warning |
| A33 | asn856.ts:166 | ST02 read from ST01 | EDI-R5.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R2: changing only the sender, ISA13, ST02, BSN02 or the item HL id changes t… |
| A34 | asn856.ts:167 | BSN02 and BSN03 swapped | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+3 more) |
| A35 | asn856.ts:169 | BSN04 time dropped | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+2 more) |
| A36 | asn856.ts:195 | SN102 and SN103 swapped | EDI-R1.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+33 more) |
| A37 | asn856.ts:198 | SN103 made optional | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R3.2: HL01, HL03, SN102 and SN103 errors carry the segment, the element posi… |
| A38 | asn856.ts:205 | PID05 read from PID04 | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … (+1 more) |
| A39 | asn856.ts:189 | extra lot reported with the generic code | EDI-R3.4 | KILLED by bfc-core-audit › BFC-R3: a second REF*LT in an item gets its own warning naming the lot (EDI-R3.4… |
| A40 | asn856.ts:190 | extra-lot warning no longer names the lot | EDI-R3.4 | KILLED by bfc-core-audit › BFC-R3: a second REF*LT in an item gets its own warning naming the lot (EDI-R3.4… |
| A41 | asn856.ts:207 | srcIndex points at the HL, not the REF*LT | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… |
| A42 | asn856.ts:186 | last REF*LT wins, no extra-lot warning | EDI-R3.4 | KILLED by bfc-core-audit › BFC-R3: a second REF*LT in an item gets its own warning naming the lot (EDI-R3.4… |
| A43 | asn856.ts:202 | LIN pairs start at LIN03 | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+7 more) |
| A44 | asn856.ts:201 | LIN01 read from LIN02 | EDI-R1.1 | KILLED by x12.pbt › EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding … |
| A45 | asn856.ts:151 | each order-less item makes its own order | EDI-R1.1 | KILLED by x12 › EDI-R3.1: more than MAX_SESSION_EVENTS (2000) item loops -> TOO_LARGE at the fir… |
| A46 | asn856.ts:185 | last PID wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A47 | asn856.ts:183 | last LIN wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A48 | asn856.ts:184 | last SN1 wins | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID … |
| A50 | asn856.ts:194 | item without SN1 accepted | EDI-R3.2 | KILLED by x12-997.pbt › ACK-R1.3: mutations of the sample 856 (+4 more) |
| A51 | asn856.ts:43 | noop placeholder (control) |  | SURVIVED, harness control, not a mutant: replaces a string with itself, so it must survive and it does |
| P01 | po850.ts:19 | last BEG wins | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: a duplicate BEG or PID in an 850 is reported and the first one wins |
| P02 | po850.ts:26 | PO106 pairs start at PO105 | EDI-R4.1 | KILLED by x12 › EDI-R4.1: PO number and lines, no CTE events |
| P03 | po850.ts:27 | last PID wins | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: a duplicate BEG or PID in an 850 is reported and the first one wins |
| P04 | po850.ts:29 | CTT reported as unknown segment | EDI-R4.1 | KILLED by x12-997 › ACK-R2.1: an 850 is acknowledged under its own functional id (+1 more) |
| P05 | po850.ts:31 | PO number read from BEG02 | EDI-R4.1 | KILLED by bfc-core-audit.preservation › BFC-R1: an 850 is kind 850 with the PO number and no events (EDI-R4.1) (+1 more) |
| P06 | po850.ts:33 | PO date read from BEG04 | EDI-R4.1 | KILLED by x12 › EDI-R4.1: PO number and lines, no CTE events |
| P07 | po850.ts:24 | PO103 error note names element 2 | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: PO1 and BEG errors carry the segment, the element position and the rea… |
| P08 | po850.ts:23 | PO103 made optional | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: PO1 and BEG errors carry the segment, the element position and the rea… |
| P09 | po850.ts:26 | PO101 read from PO102 | EDI-R4.1 | KILLED by x12 › EDI-R4.1: PO number and lines, no CTE events |
| P10 | po850.ts:32 | empty BEG03 accepted | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: PO1 and BEG errors carry the segment, the element position and the rea… |
| P11 | po850.ts:27 | PID before any PO1 throws | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: a PID before the first PO1 is reported, never attached and never throw… |
| P12 | po850.ts:27 | PID05 read from PID04 | EDI-R4.1 | KILLED by x12 › EDI-R4.1: PO number and lines, no CTE events |
| P13 | po850.ts:24 | PO102 invalid/missing reasons swapped | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › EDI-R4.1: PO1 and BEG errors carry the segment, the element position and the rea… |
| K01 | canonical.ts:19 | offset -08:00 -> -07:00 | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+2 more) |
| K02 | canonical.ts:28 | hour bound 23 -> 24 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K03 | canonical.ts:28 | minute bound 59 -> 60 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K04 | canonical.ts:28 | second bound 59 -> 60 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K05 | canonical.ts:28 | day-of-month overflow accepted (Feb 30) | EDI-R1.1 | SURVIVED, equivalent (checked over every month 0-99 and day 0-99): a day outside the month rolls the month index, which the month check still catches |
| K06 | canonical.ts:28 | years 0000-0099 accepted | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K07 | canonical.ts:28 | month 13 / 00 accepted | EDI-R1.1 | SURVIVED, equivalent (same check): month 0 or >12 rolls the year, which the year check still catches |
| K08 | canonical.ts:24 | default time 0000 -> 2359 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K09 | canonical.ts:24 | time regexp loses end anchor | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K10 | canonical.ts:23 | date regexp loses end anchor | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 off… |
| K11 | canonical.ts:35 | UP preferred to UK | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: findProduct reads UK before UP, pads to GTIN-14, accepts 8 to 14 digit… |
| K12 | canonical.ts:36 | GTIN-14 not accepted | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: findProduct reads UK before UP, pads to GTIN-14, accepts 8 to 14 digit… |
| K13 | canonical.ts:36 | GTIN-8 not accepted | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: findProduct reads UK before UP, pads to GTIN-14, accepts 8 to 14 digit… |
| K14 | canonical.ts:37 | GTIN padded to 13 | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+4 more) |
| K15 | canonical.ts:42 | GLN rule loses end anchor (14-digit ids accepted) | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: N104 is a GLN exactly when it is 13 digits and N103 is absent or UL; o… |
| K16 | canonical.ts:42 | GLN needs an explicit N103 UL | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R4: N103 UL with 13 digits and no N103 with 13 digits both stay GLNs, and an… |
| K17 | canonical.ts:42 | GLN qualifier UL -> UP | EDI-R1.1 | KILLED by bfc-core-audit.pbt › BFC-R1: a known lot gets its source GLN, any other lot the ship-from GLN (EDI-R1… (+28 more) |
| K18 | canonical.ts:61 | NO_GLN message blames N103 for any id | EDI-R1.1 | KILLED by bfc-core-audit › BFC-R4: a ship-to with no 13-digit N104 keeps the generic message (EDI-R1.1) |
| K19 | canonical.ts:61 | NO_GLN message drops the not-UL test | EDI-R1.1 | SURVIVED, equivalent: that message branch is reached only after glnOf failed, so qualifier UL with a 13-digit id cannot occur there |
| K20 | canonical.ts:64 | new locations not reused (same GLN twice) | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: a GLN the dataset does not know becomes one location, reused for the s… |
| K21 | canonical.ts:66 | location name cut at 20 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: a new location name is cut at 200 characters, its city at 120, an empt… |
| K22 | canonical.ts:66 | city cut at 12 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: a new location name is cut at 200 characters, its city at 120, an empt… |
| K23 | canonical.ts:73 | BAD_DATE warning dropped | EDI-R1.1 | KILLED by bfc-core-audit › BFC-R4: BAD_DATE (no event produced for the whole shipment) rejects the set like… (+1 more) |
| K24 | canonical.ts:72 | event time ignores DTM*011 | EDI-R1.1 | KILLED by bfc-core-audit › BFC-R4: BAD_DATE (no event produced for the whole shipment) rejects the set like… (+1 more) |
| K25 | canonical.ts:74 | new locations leaked when no event is made | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: no event means no new location, whatever the reason (bad ship-to, bad … |
| K26 | canonical.ts:80 | TLC Source of a GLN-less source location lost | BFC-R1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › BFC-R1: the first lot record whose source resolves decides tlc_source (GLN, else… |
| K27 | canonical.ts:80 | last lot record decides the TLC Source | BFC-R1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › BFC-R1: the first lot record whose source resolves decides tlc_source (GLN, else… |
| K28 | canonical.ts:86 | MISSING_LOT warning dropped | EDI-R3.2 | KILLED by bfc-core-audit.preservation › BFC-R3: an item with no lot anywhere keeps MISSING_LOT and no event (EDI-R3.2) (+3 more) |
| K29 | canonical.ts:89 | zero-quantity rule removed | BFC-R9 | KILLED by bfc-core-audit.pbt › BFC-R9: zero-quantity items leave every other event unchanged (EDI-R1.1) (+2 more) |
| K30 | canonical.ts:89 | zero-quantity rule widened to <= 0 | BFC-R9 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › BFC-R9: ZERO_QUANTITY only for exactly 0 (naming the lot); MISSING_LOT, UNKNOWN_… |
| K31 | canonical.ts:90 | ZERO_QUANTITY warning no longer names the lot | BFC-R9 | KILLED by bfc-core-audit › BFC-R9: SN1*1*0*CA gives a ZERO_QUANTITY warning naming the lot and no event (ED… |
| K32 | canonical.ts:94 | UNKNOWN_PRODUCT for an item with no product ids | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: findProduct reads UK before UP, pads to GTIN-14, accepts 8 to 14 digit… |
| K33 | canonical.ts:97 | UNIT_NOT_CONVERTIBLE warning dropped | EDI-R1.1 | KILLED by x12 › EDI-R1.1: CA without a known product gives no quantityLb and a warning |
| K34 | canonical.ts:100 | bol KDE dropped | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K35 | canonical.ts:101 | po_number KDE dropped | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K36 | canonical.ts:102 | carrier KDE dropped | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K37 | canonical.ts:103 | tlc_source taken from ship-from again | BFC-R1 | KILLED by bfc-core-audit.pbt › BFC-R1: a known lot gets its source GLN, any other lot the ship-from GLN (EDI-R1… (+1 more) |
| K38 | canonical.ts:103 | tlc_source fallback taken from ship-to | BFC-R1 | KILLED by bfc-core-audit.pbt › BFC-R1: a known lot gets its source GLN, any other lot the ship-from GLN (EDI-R1… (+2 more) |
| K39 | canonical.ts:105 | sender dropped from the event id | BFC-R2 | KILLED by bfc-core-audit › BFC-R2: two senders with the same ISA13 and BSN02 get different ids, and ids are… |
| K40 | canonical.ts:105 | ST02 dropped from the event id | BFC-R2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R2: changing only the sender, ISA13, ST02, BSN02 or the item HL id changes t… |
| K41 | canonical.ts:105 | ISA13 dropped from the event id | BFC-R2 | KILLED by x12 › EDI-R5.2: event ids are deterministic across re-ingest |
| K42 | canonical.ts:105 | BSN02 dropped from the event id | BFC-R2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R2: changing only the sender, ISA13, ST02, BSN02 or the item HL id changes t… |
| K43 | canonical.ts:105 | HL id dropped from the event id | BFC-R2 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K44 | canonical.ts:105 | event id parts not URI-encoded | BFC-R2 | SURVIVED, test gap. Now KILLED by x12-mutation-asn.pbt › BFC-R2: parts that contain ":" cannot be shifted from one field to the next to c… |
| K45 | canonical.ts:110 | event location is the ship-to | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K46 | canonical.ts:111 | from/to swapped | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+3 more) |
| K47 | canonical.ts:116 | confidence 1 -> 0.9 | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K48 | canonical.ts:117 | rawRef default segment 0 -> 1 | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › BFC-R9: ZERO_QUANTITY only for exactly 0 (naming the lot); MISSING_LOT, UNKNOWN_… |
| K49 | canonical.ts:121 | INVALID_EVENT warning dropped | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › BFC-R9: ZERO_QUANTITY only for exactly 0 (naming the lot); MISSING_LOT, UNKNOWN_… |
| K50 | canonical.ts:123 | new locations kept when every item was dropped | EDI-R1.1 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › EDI-R1.1: no event means no new location, whatever the reason (bad ship-to, bad … |
| K51 | canonical.ts:56 | item warnings lose their segment index | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-canonical.pbt › BFC-R9: ZERO_QUANTITY only for exactly 0 (naming the lot); MISSING_LOT, UNKNOWN_… |
| K52 | canonical.ts:61 | NO_GLN message names the wrong party | EDI-R1.1 | KILLED by bfc-core-audit › BFC-R4: a qualifier-9 ship-to gets the message naming the N103 qualifier (EDI-R1… |
| K53 | canonical.ts:98 | event lot uom forced to LB | EDI-R1.1 | KILLED by bfc-core-audit.preservation › BFC-R1: three ship events with the same lots, quantities, pounds and parties, on… (+1 more) |
| K54 | canonical.ts:66 | new ship-from location typed dc | EDI-R1.1 | KILLED by x12 › EDI-R5.1: unknown GLN creates a location (processor for ship-from, dc for ship-t… |
| I02 | index.ts:58 | segment cap off by one | EDI-R3.3 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.3: exactly MAX_SEGMENTS segments parse, one more is TOO_LARGE with segmen… |
| I03 | index.ts:68 | EXTRA_TRANSACTION_SET warning dropped | EDI-R3.4 | KILLED by ack-draft › a second, unmapped set makes it P (+3 more) |
| I04 | index.ts:67 | stray-segment warning dropped | EDI-R3.4 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: a stray segment before ST, between SE and GE, or after IEA warns at it… |
| I05 | index.ts:74 | 856 warning order reversed | EDI-R3.2 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: warnings from the envelope come before warnings from the 856 or 850 bo… |
| I06 | index.ts:78 | 850 warning order reversed | EDI-R4.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: warnings from the envelope come before warnings from the 856 or 850 bo… |
| I07 | index.ts:63 | last transaction set mapped instead of the first | EDI-R3.4 | KILLED by x12-997.pbt › ACK-R2.2, R3.3, R3.6: several sets in one group: AK2s follow the STs in order, o… (+2 more) |
| I08 | index.ts:59 | TOO_LARGE segment index 0 | EDI-R3.3 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.3: exactly MAX_SEGMENTS segments parse, one more is TOO_LARGE with segmen… |
| I09 | index.ts:64 | no-transaction error index | EDI-R3.1 | SURVIVED, equivalent: ISA is always segment 0 (tokenize indexes from 0), so isa.index is always 0 |
| I10 | index.ts:68 | EXTRA_TRANSACTION_SET index 0 | EDI-R3.4 | KILLED by ack-draft › a second, unmapped set makes it P (+2 more) |
| I11 | index.ts:80 | UNKNOWN_TRANSACTION_SET index 0 | EDI-R3.1 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: a transaction set other than 856 or 850 is UNKNOWN_TRANSACTION_SET at … |
| I12 | index.ts:71 | transaction set read from ST02 | EDI-R4.1 | KILLED by ack-draft › accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes e… (+36 more) |
| I13 | index.ts:67 | stray warning index 0 | EDI-R3.4 | SURVIVED, test gap. Now KILLED by x12-mutation-env.pbt › EDI-R3.4: a stray segment before ST, between SE and GE, or after IEA warns at it… |
| A49 | asn856.ts:65 | cycle check dropped (infinite walk) | EDI-R3.1 | KILLED (the cycle walk exhausts the heap and crashes the worker; the existing cycle test is the one that triggers it) |
| I01 | index.ts:52 | leading whitespace/BOM not stripped | EDI-R3.1 | KILLED by x12 › EDI-R1.2: CRLF after the terminator, and a BOM / leading blank line |
| I14 | index.ts:52 | BOM no longer stripped (whitespace still is) | EDI-R3.1 | SURVIVED, equivalent: the JavaScript \s class already contains U+FEFF, so [\s\uFEFF] and [\s] match the same strings (verified in node) |

### Would a unit test have caught each gap?

- **Envelope, ISA and index gaps (D02 D03 D07 D11 E07-E24 I02-I13):** yes. Each is a single boundary or error-position
  case a unit test could pin. The existing properties for EDI-R3.1 only assert that the error index is an integer, and
  the sample tests only reach a few damage kinds, so these were never compared with an expected value.
- **Duplicate and first-wins rules (A05-A28, A46-A48, P01, P03):** yes, one unit test per segment kind. Nobody wrote
  them; the round-trip property cannot see them because the serializer never emits a duplicate.
- **Weak BFC-R2 property (K40 K42 A33):** a unit test that changes one field at a time would have caught it. The
  existing property draws two random tuples and compares them, so it almost never differs in exactly one field.
- **Lot inheritance (A13-A16 A30):** a unit test would catch A14 and A30 (a pack lot that is used must not be
  reported). The nearest-versus-farthest case (A15) and the extra-shipment-under-an-order topology (A16) need a
  structured generator or someone who thinks of that tree; I would not have expected a hand-written test for A16.
- **Date, product and GLN bounds (K02-K15 K32):** yes for each boundary value, but there are about twenty of them; the
  oracle properties cover them with less code.
- **Infinity quantity (C03):** only if someone thinks of a 309-digit quantity. A random decimal range does not reach it.
- **K30 (`<= 0` instead of `=== 0`):** the parser never produces a negative quantity, so only a hand-built `Asn856`
  separates the two; `asnToEvents` is public and typed `number`, so the property includes that case.
- **Equivalent mutants:** no test could catch them by construction.
