# Property-based testing plan

Library: **fast-check** with Vitest. Properties run against pure functions in `packages/*`. Default 200 runs locally, 2,000 in the nightly soak. Ordinary runs (CI on every push, `pnpm test`) use one fixed seed, so a positive control such as "branch X never ran" cannot fail by chance; the nightly soak draws a fresh seed every night, and `FC_SEED=<n>` replays a reported seed (`vitest.setup.ts`).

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

## X12 997 acknowledgment properties (feature: edi-997-ack)

From `.kiro/specs/edi-997-ack/requirements.md`; written `ack-N` so they do not collide with the table above. All in `packages/x12/src/x12-997.pbt.test.ts` at the global `numRuns`.

| # | Name | Invariant | Requirement | Test file | Generators |
|---|------|-----------|-------------|-----------|------------|
| ack-1 | 997 round-trip | for any generated 856, `parse997(serialize997(build997(...)))` has no warnings and deep-equals the built acknowledgment | ACK-R6, ACK-R7.1 | `packages/x12/src/x12-997.pbt.test.ts` | `arbAsn856`, `arbOpts` |
| ack-2 | Acknowledges what was sent | each `AK2` equals (ST01, ST02) of the received sets in order, including ST02 values other than `0001`; `AK1` equals (GS01, GS06); sender and receiver are swapped; delimiters are the received ones; a clean 856 is `A`/`A` | ACK-R2, ACK-R3, ACK-R5 | `packages/x12/src/x12-997.pbt.test.ts` | `arbAsn856`, `arbOpts` |
| ack-3 | AK9 counts are consistent | `AK903` = number of `AK2`; `AK904` = number of `AK5` in {A, E}; `AK901` follows ACK-R3.6 | ACK-R2.3, ACK-R3.6 | `packages/x12/src/x12-997.pbt.test.ts` | `arbAsn856`, `arbOpts` |
| ack-4 | Build totality | for mutations of generated 856s and the sample, `readReceived` and `build997` never throw; every built acknowledgment satisfies ack-3 and round-trips | ACK-R1.3, ACK-R6.3 | `packages/x12/src/x12-997.pbt.test.ts` | `arbAsn856`, `arbOpts`, byte mutations of the sample |
| ack-5 | 997 parser totality | for arbitrary strings and mutated 997s, `parse997` returns a value or a `ParseError` and never throws | ACK-R7.2 | `packages/x12/src/x12-997.pbt.test.ts` | `fc.string`, byte mutations of `samples/ack_997_synthetic.edi` |

## Chat intake properties (feature: chat-intake)

Numbered 1–15 as in `.kiro/specs/chat-intake/design.md`; written `chat-N` here so they do not collide with the table above. Each test file tags its tests `// Feature: chat-intake, Property N: …` and runs at the global `numRuns` (200).

| # | Name | Invariant | Requirement | Test file | Generators |
|---|------|-----------|-------------|-----------|------------|
| chat-1 | Chat adapters are total | `normaliseTelegram` and `normaliseWhatsapp` never throw on any JSON value; every element returned passes `ChatMessage.safeParse` | CHAT-R1.4, R1.5, R2.5, R2.6 | `packages/ingest/src/chat/adapters.pbt.test.ts` | `fc.jsonValue`, `arbTelegramNearValid`, `arbWhatsappNearValid` |
| chat-2 | Telegram adapter preserves message content | one message per valid update: channel, kind, text or caption, largest-photo `mediaRef`, `senderRef`, `messageId` and `receivedAt` match the reference mapping | CHAT-R1.1, R1.2, R1.3 | `packages/ingest/src/chat/adapters.pbt.test.ts` | `arbTelegramUpdate`, `arbRawTelegramId` |
| chat-3 | WhatsApp adapter matches a reference flattening | output equals the reference flattening of entries, changes and messages, in order, keeping only valid text and image messages | CHAT-R2.1–R2.5 | `packages/ingest/src/chat/adapters.pbt.test.ts` | `arbWhatsappBody` |
| chat-4 | Sender_Ref is a salted hash that never exposes the raw id | 16 lowercase hex characters; deterministic; changes with the salt; the raw id (8+ characters) is absent from serialised messages | CHAT-R1.3, R2.4, R11.2, R11.3 | `packages/ingest/src/chat/adapters.pbt.test.ts` | `arbRawTelegramId`, `arbTelegramUpdate`, `arbWhatsappBody` |
| chat-5 | WhatsApp signature | the true HMAC verifies; any single-byte change to body or hex header fails; any header string returns a boolean without throwing | CHAT-R5.2, R5.3, R5.4 | `packages/ingest/src/chat/signature.pbt.test.ts` | `fc.uint8Array`, `fc.string` |
| chat-6 | Telegram secret check | returns true exactly when header equals secret; never throws, including `null` and non-ASCII | CHAT-R5.1, R5.3, R5.4 | `packages/ingest/src/chat/signature.pbt.test.ts` | `fc.string`, `fc.constant(null)` |
| chat-7 | Batch-card parser is total | any string up to 10,000 characters returns a `Result`; every `ok` value is a valid `batch_card` extraction with at most 20 lots per side and notes of at most 500 characters | CHAT-R3.6, R3.9, R4.5 | `packages/ingest/src/chat/batch-card.pbt.test.ts` | `fc.string`, `arbCardishString` |
| chat-8 | Print, parse, read back is the identity | `readBatchCard(parseBatchCard(printVariant(card)))` equals `card` for every surface variant; strict values at 0.95; first output mirrored | CHAT-R3.1–R3.3, R3.7, R3.8 | `packages/ingest/src/chat/batch-card.pbt.test.ts` | `arbBatchCard`, `arbSurfaceVariant` |
| chat-9 | Loose values are kept verbatim and flagged | a value failing its strict pattern keeps its text at 0.6; `lowConfidenceFields` lists exactly that path | CHAT-R3.4, R8.5 | `packages/ingest/src/chat/batch-card.pbt.test.ts` | `arbBatchCard` |
| chat-10 | Missing header or outputs is reported by name | no `BATCH` line gives `NO_HEADER`; no `OUT` line gives `NO_OUTPUT` | CHAT-R3.5, R8.4 | `packages/ingest/src/chat/batch-card.pbt.test.ts` | `arbBatchCard` |
| chat-11 | Lot lines beyond 20 are dropped with a note | with 21–40 lines the first 20 are kept in order and `notes` states the dropped count | CHAT-R3.9 | `packages/ingest/src/chat/batch-card.pbt.test.ts` | `arbBatchCard` (21–40 lots) |
| chat-12 | Pending inbox matches a reference model | duplicates ignored, 24 h expiry, newest first, 100-entry cap evicting oldest, `add` returns the inserted count | CHAT-R7.2, R7.3, R7.4 | `apps/web/lib/server/chat-inbox.pbt.test.ts` | operation sequences of `add`/`list` with repeating keys and non-decreasing `now` |
| chat-13 | Confirmed batch cards map to one well-formed event | exactly one valid `CanonicalEvent` with the right roles, pounds, location, `sourceFormat`, `rawRef`, new lots and orphan-input warnings | CHAT-R9.4, R9.5, R9.8, R9.10 | `packages/ingest/src/chat/confirm.pbt.test.ts` | `arbConfirmedCard(getSeedDataset())` |
| chat-14 | Event identity and confidence are content-derived | same event id after repeat, shuffle or a different `jobId`; confidence is the minimum, edited values counting 1.0 | CHAT-R9.7 | `packages/ingest/src/chat/confirm.pbt.test.ts` | `arbConfirmedCard` |
| chat-15 | The CTE choice must fit the lots | `transform` with no inputs, or `initial_pack` with inputs, gives `BAD_VALUE` on `cteChoice` and creates nothing | CHAT-R9.6 | `packages/ingest/src/chat/confirm.pbt.test.ts` | `arbConfirmedCard` |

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
