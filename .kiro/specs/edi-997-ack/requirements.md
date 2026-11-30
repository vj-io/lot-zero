# Requirements — X12 997 Functional Acknowledgment

> Draft. Belongs at `.kiro/specs/edi-997-ack/requirements.md`; the edi-necromancer agent profile cannot write under
> `.kiro/`, so it was written here. Move it with `git mv` when convenient.

## Introduction

When a trading partner sends LOT ZERO an 856 (Advance Ship Notice) or 850 (Purchase Order), answer it with a 997
Functional Acknowledgment in the partner's own format: the same delimiters, the envelope addressed back to the sender,
and one acknowledgment per transaction set. The 997 reports whether the X12 syntax was accepted. It says nothing about
TLCs, CTEs or KDEs, and it is a draft for the user to send: no code in this feature transmits anything.

Scope follows `.kiro/steering/edi-x12.md`: a subset of X12 004010, enough to acknowledge what `parseX12` reads.

## Glossary

| Term | Meaning |
|------|---------|
| Received interchange | The ISA, GS/GE and ST/SE headers of the file being acknowledged, read without mapping the body. |
| Outcome | What `parseX12` returned for that file (a document with warnings, or a `ParseError`), optionally with extra warnings the caller adds (for example from `asnToEvents`). |
| Set acknowledgment | One `AK2` … `AK5` block for one received transaction set. |

## Requirements

### ACK-R1 Read the received envelope
**User story:** As a QA manager, I want a broken file acknowledged too, so that my partner learns it was rejected and where.
1. THE system SHALL read the element, component and segment delimiters and ISA11 from the received ISA, never assuming them. _(EDI-R1.2)_
2. THE system SHALL record, for every GS group, the functional identifier code (GS01), application sender and receiver (GS02, GS03), group control number (GS06) and version (GS08); and for every ST set, the set identifier (ST01), control number (ST02), and the SE and GE trailers when present.
3. WHEN the envelope is unbalanced (missing SE, GE or IEA), THE system SHALL still record the headers it found. _(EDI-R3.1)_
4. THE system SHALL stop reading after `MAX_SEGMENTS` segments and SHALL number segments exactly as `tokenize` does. _(EDI-R3.1)_
5. IF the ISA is too short or its delimiters are invalid, THEN THE system SHALL return the `ParseError` and SHALL NOT build an acknowledgment, since there is nobody to address it to.

### ACK-R2 Build the acknowledgment
1. THE system SHALL produce one 997 transaction set per received GS group, each with `AK1` = (GS01, GS06) of that group.
2. THE system SHALL produce one `AK2`/`AK5` pair per received ST set, in file order, with `AK201` = ST01 and `AK202` = ST02.
3. THE system SHALL end each 997 set with `AK9`: status, sets included (received GE01, or the actual count when GE is absent or GE01 is not a number), sets received (number of `AK2`), sets accepted (number of `AK5` with status `A` or `E`).
4. THE system SHALL be a pure function: no clock, no randomness. Control numbers, date and time are supplied by the caller.
5. IF the received interchange has no GS group, a group lacks GS01 or GS06, or a set lacks ST01 or ST02, THEN THE system SHALL return an error and no acknowledgment, because `AK1` and `AK2` could not name what they acknowledge.

### ACK-R3 Status
1. WHEN parsing succeeded and no warning falls inside a set, THE system SHALL set its `AK501 = A`.
2. WHEN parsing succeeded and a warning falls inside the set (by segment index), THE system SHALL set `AK501 = E` (accepted with errors). _(EDI-R3.3, EDI-R3.4)_
3. WHEN a set was not mapped (warning `EXTRA_TRANSACTION_SET`), THE system SHALL set `AK501 = R`, so the partner does not believe its data was taken in.
4. WHEN parsing failed, THE system SHALL set `AK501 = R` for every set in the interchange, because nothing from the file was ingested.
5. THE system SHALL add `AK502`… codes from the received trailers and the error: `1` when the set identifier is not 856 or 850, `2` when SE is missing, `3` when SE02 differs from ST02, `4` when SE01 differs from the actual segment count, `5` when a segment note (ACK-R4) is attached.
6. THE system SHALL set `AK901` to `A` when every set is `A` and the group has no warnings or trailer errors; `E` when every set is accepted but some are `E` or the group has warnings or trailer errors; `P` when some but not all sets are rejected; `R` when none is accepted, including a group with no sets.
7. THE system SHALL add `AK905`… codes from the received GE: `3` when GE is missing, `4` when GE02 differs from GS06, `5` when GE01 differs from the actual set count.

### ACK-R4 Segment and element notes for a ParseError
1. WHEN a `ParseError` falls inside a transaction set and names the faulty data element, THE system SHALL add `AK3` (segment id, position in the set counting ST as 1, syntax code `8`) and `AK4` (element position, data element reference number when known, code `1` missing or `7` invalid).
2. WHEN the `ParseError` names a required segment that is absent, THE system SHALL add `AK3` with that segment id, the position where it was detected and syntax code `3`.
3. WHEN a `ParseError` inside a set names neither, THE system SHALL add `AK3` with the reported segment and no syntax code, so the partner still gets the position.
4. WHEN the `ParseError` is outside every set (envelope level), THE system SHALL add no `AK3`; every set and the group are `R`.
5. `ParseError` SHALL gain two optional fields, `element` and `missingSegmentId`, set by `parse856` and `parse850`; existing fields keep their meaning. _(EDI-R3.1)_

### ACK-R5 Envelope
1. THE 997 SHALL use the received element, component and segment delimiters and the received ISA11, ISA12 and ISA15.
2. THE 997 SHALL swap sender and receiver: ISA05/06 ← received ISA07/08, ISA07/08 ← received ISA05/06, GS02 ← received GS03, GS03 ← received GS02.
3. THE 997 SHALL use GS01 = `FA`, ISA14 = `0` (no acknowledgment of the acknowledgment), and the caller's ISA13, GS06 and ST02; with several groups, ST02 increments from the caller's first value at the same width.
4. IF a caller-supplied control number, date or time is malformed, THEN THE system SHALL return an error.

### ACK-R6 Serialize
1. THE serializer SHALL write a 106-character ISA and recompute SE01, GE01 and IEA01, one segment per line as `serialize856` does. _(EDI-R2.1)_
2. IF a value contains an active delimiter or a line break, THEN THE serializer SHALL return `DELIMITER_COLLISION` and SHALL NOT emit output. _(EDI-R2.2)_
3. THE serializer SHALL return a `Result` and SHALL NOT throw.

### ACK-R7 Parse a 997
1. THE system SHALL parse a 997 interchange back into the same typed acknowledgment, so that `parse997(serialize997(ack))` equals `ack`. _(EDI-R2.1)_
2. WHEN any input is given, THE parser SHALL return the acknowledgment or a `ParseError` with a segment index, and SHALL NOT throw. _(EDI-R3.1)_
3. THE parser SHALL preserve unknown segments as raw and list them as warnings. _(EDI-R3.4)_

### ACK-R8 Sample
1. `samples/ack_997_synthetic.edi` SHALL be produced by this code from `samples/asn_856_synthetic.edi` with control numbers `000000901` / `901` / `0901`, date `20261126`, time `0716`; a unit test SHALL check the file equals the code's output byte for byte.

## Correctness properties

Tested in `packages/x12/src/x12-997.pbt.test.ts` with `arbAsn856` at the global `numRuns`. Numbered `ack-N` so they do
not collide with `docs/PBT_PLAN.md`.

| # | Name | Invariant | Requirement |
|---|------|-----------|-------------|
| ack-1 | 997 round-trip | for any generated 856, `parse997(serialize997(build997(...)))` has no warnings and deep-equals the built acknowledgment | ACK-R6, ACK-R7.1 |
| ack-2 | Acknowledges what was sent | each `AK2` equals (ST01, ST02) of the received sets in order, including ST02 values other than `0001`; `AK1` equals (GS01, GS06); sender and receiver are swapped; delimiters are the received ones; a clean 856 is `A`/`A` | ACK-R2, ACK-R3, ACK-R5 |
| ack-3 | AK9 counts are consistent | `AK903` = number of `AK2`; `AK904` = number of `AK5` in {A, E}; `AK901` follows ACK-R3.6 | ACK-R2.3, ACK-R3.6 |
| ack-4 | Build totality | for mutations of generated 856s and the sample, `readReceived` and `build997` never throw; every built acknowledgment satisfies ack-3 and round-trips | ACK-R1.3, ACK-R6.3 |
| ack-5 | 997 parser totality | for arbitrary strings and mutated 997s, `parse997` returns a value or a `ParseError` and never throws | ACK-R7.2 |
