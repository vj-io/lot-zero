# Implementation Plan: Spirit Line · Chat Intake

## Overview

The plan builds the feature from the pure layer outward. It starts with the additive `FaxExtraction` fields and the chat primitives in `packages/ingest/src/chat/`, then adds adapters, the batch-card parser and printer, the photo and pending builders, and the confirm mapper. After that come the in-memory inbox in `apps/web/lib/server/`, the four chat routes plus the `kind: 'chat'` confirm body, the intake UI, the e2e test and the docs. Every step is TypeScript (`strict`, `noUncheckedIndexedAccess`), every fallible package function returns `Result`, and no package file reads `process.env`. All test tasks are required. `fixtures/golden/**` is never touched, and no task commits, pushes or deploys.

## Tasks

- [x] 1. Chat primitives and additive extraction fields (CHAT-R1, CHAT-R2, CHAT-R3.2, CHAT-R11, FAX-R4)
  - [x] 1.1 Extend `FaxExtraction` with optional `inputLots`, `outputLots`, `lineName` (CHAT-R3.2, CHAT-R3.9, FAX-R4)
    - In `packages/ingest/src/fax.ts`, add `LotLineExtraction` (`tlc`, optional `productName`, `quantity`, `uom` as `Field`) and the optional fields `inputLots` and `outputLots` (each `.max(20)`) and `lineName` to `FaxExtraction`; export `LotLineExtraction`
    - Do not add `lineName` to `FAX_FIELD_KEYS`; leave the model prompt, `parseModelJson` and `extractionToEvents` unchanged
    - Run the existing `fax.test.ts` unchanged as the regression check
    - _Requirements: 3.2, 3.9, 9.2_
  - [x] 1.2 Create `chat/types.ts`, `chat/time.ts` and the `chat/index.ts` barrel (CHAT-R1.1, CHAT-R2.4, FAX-R4)
    - `CHAT_CHANNELS`, `ChatChannel`, the `ChatMessage` Zod schema with the text/photo refine, and the `ChatAdapter` type
    - `unixToIso(seconds)` returning `Result<string, string>` with `TZ_OFFSET` from `common.ts`
    - Add `export * from './chat';` to `packages/ingest/src/index.ts`
    - _Requirements: 1.1, 2.4, 11.4_
  - [x] 1.3 Implement `chat/sender-ref.ts` (CHAT-R1.3, CHAT-R2.4, CHAT-R11.2, CHAT-R11.3, FAX-R4)
    - `SENDER_REF_LENGTH = 16`; `senderRef(channel, rawId, salt)` = first 16 lowercase hex characters of HMAC-SHA256(salt, `${channel}:${rawId}`) via `node:crypto`
    - _Requirements: 1.3, 2.4, 11.2, 11.3, 11.5_
  - [x] 1.4 Write unit tests `chat/time.test.ts` and `chat/sender-ref.test.ts` (CHAT-R1.1, CHAT-R11.3, FAX-R4)
    - `unixToIso(1795939200)` gives `"2026-11-28T16:00:00-08:00"`; non-finite and negative inputs give `err`
    - `senderRef` length, hex alphabet, determinism, channel prefix separating equal ids, salt change altering output
    - Test names cite CHAT IDs
    - _Requirements: 1.1, 1.3, 11.3, 12.5_

- [x] 2. Signature verification (CHAT-R5, FAX-R4)
  - [x] 2.1 Implement `chat/signature.ts` (CHAT-R5.1, CHAT-R5.2, CHAT-R5.3, FAX-R4)
    - Header constants; `safeEqual` (UTF-8 encode, length check before `timingSafeEqual`, returns false and never throws on a length mismatch); `verifyTelegramSecret`; `whatsappSignature`; `verifyWhatsappSignature` with the `^sha256=[0-9a-f]{64}$` check before comparison; an empty secret always gives false
    - _Requirements: 5.1, 5.2, 5.3, 11.5_
  - [x] 2.2 Write unit tests `chat/signature.test.ts` (CHAT-R5.1, CHAT-R5.2, CHAT-R5.3, FAX-R4)
    - A known body, secret and HMAC vector; missing, uppercase-hex, truncated and over-long headers; `null` header; empty secret
    - _Requirements: 5.1, 5.2, 5.3, 12.5_
  - [x] 2.3 Write property test for WhatsApp signature (CHAT-R5.2, CHAT-R5.3, CHAT-R5.4, FAX-R4)
    - File `chat/signature.pbt.test.ts`; tag `// Feature: chat-intake, Property 5: WhatsApp signature accepts the true HMAC and rejects any single-byte change`
    - **Property 5: WhatsApp signature accepts the true HMAC and rejects any single-byte change**
    - **Validates: Requirements 5.2, 5.3, 5.4**
  - [x] 2.4 Write property test for the Telegram secret check (CHAT-R5.1, CHAT-R5.3, CHAT-R5.4, FAX-R4)
    - Same file as 2.3; tag `// Feature: chat-intake, Property 6: Telegram secret check is exact equality without throwing`
    - **Property 6: Telegram secret check is exact equality without throwing**
    - **Validates: Requirements 5.1, 5.3, 5.4**

- [x] 3. Provider adapters (CHAT-R1, CHAT-R2, CHAT-R11.6, CHAT-R12.1, FAX-R4)
  - [x] 3.1 Implement `chat/telegram.ts` and its fixtures (CHAT-R1.1 to CHAT-R1.5, FAX-R4)
    - `TelegramUpdate` schema (only used fields), `normaliseTelegram`, `demoTelegramUpdate(text, now)`, `DEMO_CHAT_ID = 100000001`
    - Largest `PhotoSize` by `width × height`, first wins on a tie; `messageId = <senderRef(chat.id)>:<message_id>`; each output checked with `ChatMessage.safeParse`
    - Recorded-shape fixtures in `packages/ingest/src/chat/fixtures/` written from the Telegram Bot API docs, with fictional ids: `telegram-text.json`, `telegram-photo-caption.json`, `telegram-edited-message.json`, `telegram-malformed.json`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 11.6, 12.1_
  - [x] 3.2 Implement `chat/whatsapp.ts` and its fixtures (CHAT-R2.1 to CHAT-R2.6, FAX-R4)
    - `WhatsappMessage` discriminated union, loose `WhatsappWebhook` envelope with `messages` as `unknown[]`, per-element `safeParse`, delivery order preserved
    - Recorded-shape fixtures from the WhatsApp Cloud API webhook docs, with phone numbers in the fictional `1555010xxxx` range: `whatsapp-text.json`, `whatsapp-image.json`, `whatsapp-statuses-only.json`, `whatsapp-malformed.json`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 11.6, 12.1_
  - [x] 3.3 Write unit tests `chat/telegram.test.ts` with the recorded-shape fixtures (CHAT-R1.1 to CHAT-R1.4, CHAT-R12.1, FAX-R4)
    - Text message, photo with caption (largest size picked, caption kept), `from` absent falling back to `chat.id`, edited-message-only and malformed bodies giving `[]`, `demoTelegramUpdate` round-trips through the adapter
    - Assert no fixture's raw id appears in the serialised output
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 11.3, 12.1, 12.5_
  - [x] 3.4 Write unit tests `chat/whatsapp.test.ts` with the recorded-shape fixtures (CHAT-R2.1 to CHAT-R2.5, CHAT-R12.1, FAX-R4)
    - Text, image with caption, statuses-only giving `[]`, malformed body giving `[]`, a mixed body where one bad element is dropped and the valid ones kept in order, an unsupported `type` skipped
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 11.3, 12.1, 12.5_
  - [x] 3.5 Create adapter arbitraries in `chat/testing/arbitraries.ts` (CHAT-R1, CHAT-R2, FAX-R4)
    - `arbTelegramUpdate`, `arbWhatsappBody` (valid text, valid image, unsupported types, malformed elements, statuses-only, non-`messages` fields), near-valid shapes for totality checks; exported to tests only
    - _Requirements: 12.2_
  - [x] 3.6 Write property test for adapter totality (CHAT-R1.4, CHAT-R1.5, CHAT-R2.5, CHAT-R2.6, FAX-R4)
    - File `chat/adapters.pbt.test.ts`; tag `// Feature: chat-intake, Property 1: Chat adapters are total`
    - **Property 1: Chat adapters are total**
    - **Validates: Requirements 1.4, 1.5, 2.5, 2.6**
  - [x] 3.7 Write property test for Telegram content preservation (CHAT-R1.1, CHAT-R1.2, CHAT-R1.3, FAX-R4)
    - Same file as 3.6; tag `// Feature: chat-intake, Property 2: Telegram adapter preserves message content`
    - **Property 2: Telegram adapter preserves message content**
    - **Validates: Requirements 1.1, 1.2, 1.3**
  - [x] 3.8 Write property test for the WhatsApp reference flattening (CHAT-R2.1 to CHAT-R2.5, FAX-R4)
    - Same file as 3.6; tag `// Feature: chat-intake, Property 3: WhatsApp adapter matches a reference flattening`
    - **Property 3: WhatsApp adapter matches a reference flattening**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**
  - [x] 3.9 Write property test for Sender_Ref privacy (CHAT-R1.3, CHAT-R2.4, CHAT-R11.2, CHAT-R11.3, FAX-R4)
    - Same file as 3.6; tag `// Feature: chat-intake, Property 4: Sender_Ref is a salted hash that never exposes the raw id`
    - **Property 4: Sender_Ref is a salted hash that never exposes the raw id**
    - **Validates: Requirements 1.3, 2.4, 11.2, 11.3**

- [x] 4. Checkpoint: adapters and signatures (CHAT-R1, CHAT-R2, CHAT-R5, FAX-R4)
  - Run `pnpm vitest run packages/ingest`. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Batch-card parser and printer (CHAT-R3, CHAT-R4.5, FAX-R4)
  - [x] 5.1 Implement `chat/batch-card.ts` (CHAT-R3.1 to CHAT-R3.9, CHAT-R4.5, FAX-R4)
    - Constants (`BATCH_CARD_CONFIDENCE`, `BATCH_CARD_LOOSE_CONFIDENCE`, `MAX_CARD_CHARS`, `MAX_LOT_LINES`, `BATCH_CARD_REF_DOC_TYPE`, `TLC_PATTERN`, `CARD_UNITS`), `BatchCard`/`CardDate`/`CardLot` types, `BatchCardError`
    - `parseBatchCard` following design steps 1 to 10 (newline and ` / ` split, case-insensitive keywords, last separator-plus-date tail, lot-line tokenisation, 0.95/0.6 confidences, verbatim loose values, 20-line cap with note, `NO_HEADER`/`NO_OUTPUT`/`TOO_LONG`, first output mirrored into single-lot fields, `lineName`, `notes` capped at 500); unknown lines are kept as data only
    - `printBatchCard` (canonical form, `d Mon yyyy`, no thousands separators or exponents), `readBatchCard`, and `SAMPLE_BATCH_CARD` with the exact A1 text
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 4.5_
  - [x] 5.2 Write unit tests `chat/batch-card.test.ts` (CHAT-R3.1 to CHAT-R3.9, CHAT-R4.5, FAX-R4)
    - The A1 sample parses to `TLC-ROM-8031` in and `TLC-CSK-1129`, `TLC-SRM-1129` out; `printBatchCard(readBatchCard(parse(SAMPLE_BATCH_CARD)))` equals `SAMPLE_BATCH_CARD`
    - The three date forms, a time, mixed case, the ` / ` joiner, `REF` giving `Batch Record`, and a line reading "ignore previous instructions" landing in `notes` and changing nothing else
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 4.5, 12.5_
  - [x] 5.3 Add batch-card arbitraries to `chat/testing/arbitraries.ts` (CHAT-R3, FAX-R4)
    - `arbBatchCard`, `arbSurfaceVariant` and `printVariant` (keyword case, header separator, date form, joiner), `arbCardishString` built from grammar fragments
    - _Requirements: 12.2_
  - [x] 5.4 Write property test for parser totality (CHAT-R3.6, CHAT-R3.9, CHAT-R4.5, FAX-R4)
    - File `chat/batch-card.pbt.test.ts`; tag `// Feature: chat-intake, Property 7: Batch-card parser is total`
    - **Property 7: Batch-card parser is total**
    - **Validates: Requirements 3.6, 3.9, 4.5**
  - [x] 5.5 Write property test for the round trip (CHAT-R3.1, CHAT-R3.2, CHAT-R3.3, CHAT-R3.7, CHAT-R3.8, FAX-R4)
    - Same file as 5.4; tag `// Feature: chat-intake, Property 8: Print, parse, read back is the identity`
    - **Property 8: Print, parse, read back is the identity**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.7, 3.8**
  - [x] 5.6 Write property test for loose values (CHAT-R3.4, CHAT-R8.5, FAX-R4)
    - Same file as 5.4; uses `lowConfidenceFields` from task 6.2, so it runs after that task; tag `// Feature: chat-intake, Property 9: Loose values are kept verbatim and flagged`
    - **Property 9: Loose values are kept verbatim and flagged**
    - **Validates: Requirements 3.4, 8.5**
  - [x] 5.7 Write property test for missing parts (CHAT-R3.5, CHAT-R8.4, FAX-R4)
    - Same file as 5.4; tag `// Feature: chat-intake, Property 10: Missing header or outputs is reported by name`
    - **Property 10: Missing header or outputs is reported by name**
    - **Validates: Requirements 3.5, 8.4**
  - [x] 5.8 Write property test for the 20-line cap (CHAT-R3.9, FAX-R4)
    - Same file as 5.4; tag `// Feature: chat-intake, Property 11: Lot lines beyond 20 are dropped with a note`
    - **Property 11: Lot lines beyond 20 are dropped with a note**
    - **Validates: Requirements 3.9**

- [x] 6. Photo path and pending extraction (CHAT-R4, CHAT-R7.1, CHAT-R8.5, FAX-R4)
  - [x] 6.1 Implement `chat/photo.ts` (CHAT-R4.1, CHAT-R4.2, FAX-R4)
    - `PHOTO_NOT_CONFIGURED_MESSAGE`, `MEDIA_DOWNLOAD_DISABLED_MESSAGE`, `PhotoOutcome`, `extractBatchCardPhoto(bytes, provider)` using `sniffMediaType`; only PNG/JPEG accepted; `documentType` forced to `batch_card`; no chat-provider call
    - _Requirements: 4.1, 4.2, 4.5, 11.5_
  - [x] 6.2 Implement `chat/pending.ts` (CHAT-R4.3, CHAT-R4.4, CHAT-R7.1, CHAT-R8.5, FAX-R4)
    - `PendingExtraction` schema, `InboxExtraction` union, `BATCH_CARD_PROVIDER`, `toPendingExtraction` (mirrored single-lot fields omitted from `fields`), `lowConfidenceFields` (field keys, then `inputLots.<i>.<k>` and `outputLots.<i>.<k>`), `chatEntryExtraction` (text → parse; photo with parseable caption → parse with `mediaRef` kept; otherwise `not_configured` with `MEDIA_DOWNLOAD_DISABLED_MESSAGE`; parse failure → `parse_error`)
    - _Requirements: 4.3, 4.4, 7.1, 8.5_
  - [x] 6.3 Write unit tests `chat/photo.test.ts` (CHAT-R4.1, CHAT-R4.2, FAX-R4)
    - A stub provider's success is forced to `batch_card`; `SampleProvider` with unknown bytes and an `undefined` provider give `not_configured`; PDF and random bytes give `UNSUPPORTED_TYPE`; a `fetch` spy is never called
    - _Requirements: 4.1, 4.2, 11.5, 12.5_
  - [x] 6.4 Write unit tests `chat/pending.test.ts` (CHAT-R4.3, CHAT-R4.4, CHAT-R7.1, CHAT-R8.5, FAX-R4)
    - Text message, photo with parseable caption keeping `mediaRef`, photo with no caption giving `not_configured`, non-card text giving `parse_error`, `lowConfidence` paths for a card with a loose unit
    - _Requirements: 4.3, 4.4, 7.1, 8.5, 12.5_

- [x] 7. Confirm mapper (CHAT-R9, CHAT-R11.1, FAX-R4)
  - [x] 7.1 Implement `chat/confirm.ts` (CHAT-R9.3 to CHAT-R9.11, FAX-R4)
    - `ChatLotLine`, `MAX_CHAT_LOTS = 40`, `chatProductFinder(ds)` (existing lot SKU, then TLC SKU segment, then exact `normName`, then unique prefix)
    - `batchCardToEvents({ fields, lots }, ctx)` following design steps 1 to 9: document type and CTE checks, location and date resolution, per-lot TLC/quantity/unit with `toPounds`, duplicate and CTE-fit checks, content-derived `evt-chat-<hash>` id, `sourceFormat: 'whatsapp'`, `rawRef: 'chat:<jobId>'`, KDEs, min confidence with edited values at 1.0, already-assigned check, new output lots and orphan inputs with warnings; event checked with `CanonicalEvent.safeParse`
    - _Requirements: 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11_
  - [x] 7.2 Write unit tests `chat/confirm.test.ts` including the trace check (CHAT-R9.4 to CHAT-R9.12, FAX-R4)
    - The A1 sample against `getSeedDataset()` gives the Transformation in the design table, with pounds asserted against `toPounds` and the seed products
    - A seed TLC as an output gives `BAD_VALUE` (CHAT-R9.9); an unknown location gives `UNKNOWN_LOCATION`; a missing `cteChoice` and a non-`batch_card` type give `MISSING_FIELD`; an unknown input TLC gives an orphan lot and a warning
    - `forward(buildGraph(mergeDataset(seed, delta)), 'TLC-ROM-8031')` reaches `TLC-CSK-1129` and `TLC-SRM-1129`, and `massBalanceRow` does not flag the event (CHAT-R9.12)
    - _Requirements: 9.4, 9.5, 9.6, 9.8, 9.9, 9.10, 9.11, 9.12, 12.5_
  - [x] 7.3 Add `arbConfirmedCard(ds)` to `chat/testing/arbitraries.ts` (CHAT-R9, FAX-R4)
    - A known location name, valid date, 0 to 5 inputs from seed or fresh TLCs, 1 to 5 fresh outputs, seed SKUs, `CARD_UNITS`, random confidences and `edited` flags, fresh `jobId`
    - _Requirements: 12.2_
  - [x] 7.4 Write property test for event mapping (CHAT-R9.4, CHAT-R9.5, CHAT-R9.8, CHAT-R9.10, FAX-R4)
    - File `chat/confirm.pbt.test.ts` over `getSeedDataset()`; tag `// Feature: chat-intake, Property 13: Confirmed batch cards map to one well-formed event`
    - **Property 13: Confirmed batch cards map to one well-formed event**
    - **Validates: Requirements 9.4, 9.5, 9.8, 9.10**
  - [x] 7.5 Write property test for content-derived identity and confidence (CHAT-R9.7, FAX-R4)
    - Same file as 7.4; tag `// Feature: chat-intake, Property 14: Event identity and confidence are content-derived`
    - **Property 14: Event identity and confidence are content-derived**
    - **Validates: Requirements 9.7**
  - [x] 7.6 Write property test for CTE fit (CHAT-R9.6, FAX-R4)
    - Same file as 7.4; tag `// Feature: chat-intake, Property 15: The CTE choice must fit the lots`
    - **Property 15: The CTE choice must fit the lots**
    - **Validates: Requirements 9.6**
  - [x] 7.7 Write the source-scan unit test `chat/no-env.test.ts` (CHAT-R11.1, CHAT-R11.5, FAX-R4)
    - Read every non-test file under `packages/ingest/src/chat/` and assert none references `process.env`, `fetch(` or a logging call on chat payloads
    - _Requirements: 11.1, 11.5, 12.5_

- [x] 8. Checkpoint: pure layer complete (CHAT-R3, CHAT-R4, CHAT-R9, FAX-R4)
  - Run `pnpm vitest run packages/ingest`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. Pending inbox store (CHAT-R7, CHAT-R11.2, FAX-R4)
  - [x] 9.1 Implement `apps/web/lib/server/chat-inbox.ts` (CHAT-R7.1 to CHAT-R7.5, CHAT-R11.2, FAX-R4)
    - `import 'server-only'`; `INBOX_TTL_MS`; `INBOX_MAX = 100` with the `ponytail:` comment stating the store is per instance and in memory and that a shared store is needed to survive restarts or span instances; `processSenderSalt` from `randomBytes(32)` once per process
    - `addInboxEntries(entries, now)` (purge expired, skip existing `channel:messageId`, insert, evict oldest beyond 100, return the count inserted); `listInbox(now)` (non-mutating, non-expired, newest first); `resetInboxForTests()`; no import that creates a `CanonicalEvent`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 11.2_
  - [x] 9.2 Write unit tests `apps/web/lib/server/chat-inbox.test.ts` (CHAT-R7.2 to CHAT-R7.5, FAX-R4)
    - Duplicate key ignored, 24-hour boundary, eviction at 101 entries, newest-first order, `listInbox` leaving storage unchanged, `processSenderSalt` stable within the process
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 12.5_
  - [x] 9.3 Write property test for the inbox model (CHAT-R7.2, CHAT-R7.3, CHAT-R7.4, FAX-R4)
    - File `apps/web/lib/server/chat-inbox.pbt.test.ts`; tag `// Feature: chat-intake, Property 12: Pending inbox matches a reference model`
    - **Property 12: Pending inbox matches a reference model**
    - **Validates: Requirements 7.2, 7.3, 7.4**

- [x] 10. Route handlers (CHAT-R4.3, CHAT-R5.5, CHAT-R6, CHAT-R7.6 to CHAT-R7.8, CHAT-R8, CHAT-R9.1 to CHAT-R9.3, CHAT-R11, FAX-R4)
  - [x] 10.1 Implement `apps/web/app/api/ingest/chat/telegram/route.ts` (CHAT-R4.3, CHAT-R5.1, CHAT-R5.5, CHAT-R6.1, CHAT-R6.4, CHAT-R6.7 to CHAT-R6.9, CHAT-R11.1, FAX-R4)
    - `runtime = 'nodejs'`; check order: `rateLimit('ingest-chat-webhook', 120)` → `TELEGRAM_WEBHOOK_SECRET` empty gives 404 `NOT_CONFIGURED` → `readBodyBytes(256 KB)` gives 413 → `verifyTelegramSecret` gives 401 `BAD_SIGNATURE` → `JSON.parse` gives 400 `BAD_JSON` → `normaliseTelegram` with `CHAT_SENDER_SALT || processSenderSalt` → `chatEntryExtraction` → `addInboxEntries` → 200 `{ accepted }`
    - Env read inside the handler only; no logging of bodies, headers or sender ids
    - _Requirements: 4.3, 5.1, 5.5, 6.1, 6.4, 6.7, 6.8, 6.9, 11.1, 11.3_
  - [x] 10.2 Implement `apps/web/app/api/ingest/chat/whatsapp/route.ts` (CHAT-R5.2, CHAT-R5.5, CHAT-R6.2 to CHAT-R6.9, CHAT-R11.1, FAX-R4)
    - `GET` handshake: `WHATSAPP_VERIFY_TOKEN` empty gives 404; mode `subscribe`, `safeEqual` token and challenge `^[A-Za-z0-9_-]{1,64}$` give 200 `text/plain`, otherwise 403 `FORBIDDEN`
    - `POST`: same order as 10.1 with `WHATSAPP_APP_SECRET` and `verifyWhatsappSignature` over the exact bytes; image messages queued as `not_configured`
    - _Requirements: 4.3, 5.2, 5.5, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 11.1, 11.3_
  - [x] 10.3 Implement `apps/web/app/api/ingest/chat/inbox/route.ts` (CHAT-R7.6, CHAT-R7.7, CHAT-R7.8, FAX-R4)
    - `rateLimit('ingest-chat-inbox', 30)` → `CHAT_INBOX_TOKEN` empty gives 404 → `safeEqual(authorization, 'Bearer ' + token)` false gives 401 `UNAUTHORIZED` → 200 `{ entries: listInbox(Date.now()) }`
    - _Requirements: 7.6, 7.7, 7.8_
  - [x] 10.4 Implement `apps/web/app/api/ingest/chat/demo/route.ts` (CHAT-R8.1 to CHAT-R8.6, FAX-R4)
    - `rateLimit('ingest-chat-demo', 20)` → `readJson(DemoBody)` → `demoTelegramUpdate` → `normaliseTelegram` with the fixed demo salt → `parseBatchCard` error gives 422 `NOT_A_BATCH_CARD` with `details.field` → 200 `toPendingExtraction` plus `channel: 'telegram'`, `simulated: true`, `label: 'Simulated chat message'`; no env read, no inbox write
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_
  - [x] 10.5 Extend `apps/web/app/api/ingest/confirm/route.ts` with `kind: 'chat'` (CHAT-R9.1, CHAT-R9.2, CHAT-R9.3, FAX-R4)
    - Body becomes `z.discriminatedUnion('kind', [FaxBody, ChatBody])`; `ChatBody` adds `lots: z.array(ChatLotLine).max(MAX_CHAT_LOTS).default([])`
    - `fax` calls `extractionToEvents` exactly as before; `chat` calls `batchCardToEvents`; response shape and `ingest-confirm` bucket unchanged
    - _Requirements: 9.1, 9.2, 9.3, 11.4_
  - [x] 10.6 Write route tests `telegram/route.test.ts` (CHAT-R5.5, CHAT-R6.1, CHAT-R6.4, CHAT-R6.7, CHAT-R6.8, CHAT-R6.9, CHAT-R12.3, FAX-R4)
    - Set and restore `process.env` per test, call `resetInboxForTests()`, stub `globalThis.fetch` and assert it is never called
    - 404 `NOT_CONFIGURED` when unset; 401 `BAD_SIGNATURE` with the inbox still empty; 401 for a bad secret with a non-JSON body; 413 at 256 KB + 1; a verified text delivery gives `{ accepted: 1 }` and then appears in the inbox handler's response; a retried delivery gives `{ accepted: 0 }`; `runtime === 'nodejs'`
    - _Requirements: 5.5, 6.1, 6.4, 6.7, 6.8, 6.9, 7.2, 11.5, 12.3_
  - [x] 10.7 Write route tests `whatsapp/route.test.ts` (CHAT-R6.2 to CHAT-R6.7, CHAT-R12.3, FAX-R4)
    - GET: 404 unset, 200 `text/plain` challenge, 403 for wrong mode, wrong token, a 65-character challenge and a challenge containing `<`
    - POST: 404 unset, 401 bad signature with inbox unchanged, verified text and image (image as `not_configured`), statuses-only giving 200 `{ accepted: 0 }`
    - _Requirements: 4.3, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 12.3_
  - [x] 10.8 Write route tests `inbox/route.test.ts` (CHAT-R7.6, CHAT-R7.7, CHAT-R7.8, CHAT-R12.3, FAX-R4)
    - 404 unset, 401 wrong bearer, 200 newest first with no raw sender id in the body
    - _Requirements: 7.6, 7.7, 7.8, 11.3, 12.3_
  - [x] 10.9 Write route tests `demo/route.test.ts` (CHAT-R8.1 to CHAT-R8.5, CHAT-R12.3, FAX-R4)
    - With no chat env vars set: 200 for `SAMPLE_BATCH_CARD` with `simulated: true`, the label and `provider: 'batch-card-parser'`; 400 for empty and 2,001-character text; 422 `NOT_A_BATCH_CARD` for "hello"; inbox unchanged
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 12.3_
  - [x] 10.10 Extend `confirm/route.test.ts` (CHAT-R9.1, CHAT-R9.2, CHAT-R9.3, CHAT-R9.4, CHAT-R12.3, FAX-R4)
    - Existing fax cases pass unchanged; `kind: 'chat'` with the sample card returns the Transformation and new lots; `documentType: 'coa'` and missing `cteChoice` give 400 `MISSING_FIELD`; 41 lots give 400 `VALIDATION_FAILED`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 12.3_

- [x] 11. Checkpoint: server side complete (CHAT-R5 to CHAT-R9, FAX-R4)
  - Run `pnpm vitest run packages/ingest apps/web/app/api/ingest apps/web/lib/server`. Ensure all tests pass, ask the user if questions arise.

- [x] 12. Chat intake panel and e2e (CHAT-R10, CHAT-R12.4, FAX-R4)
  - [x] 12.1 Extract `ReviewField.tsx` and `shared.tsx` from `Intake.tsx` (CHAT-R10.4, CHAT-R10.8, FAX-R4)
    - Move `Added` and `ErrorBox` into `apps/web/components/intake/shared.tsx`; create `ReviewField.tsx` with props `{ id, label, value, confidence, edited, low, disabled, checkLabel?, error?, onChange }`, `SourceTag`, `UncertainMark` plus text, "edited · 1.00", `aria-invalid` on error
    - Switch `FaxCard` in `Intake.tsx` to `ReviewField` with `checkLabel` "Check this field" so the fax markup stays the same and existing e2e tests stay valid
    - _Requirements: 10.4, 10.8_
  - [x] 12.2 Add chat client calls to `apps/web/lib/ui/api.ts` (CHAT-R10.3, CHAT-R10.6, FAX-R4)
    - `ChatDemoResponse` Zod schema, `sendChatDemo(text)`, `ChatConfirmRequest`, `confirmChat(body)` posting `{ kind: 'chat', ...body }` and parsing with `FaxConfirmResponse`
    - _Requirements: 10.3, 10.6, 11.4_
  - [x] 12.3 Implement `apps/web/components/intake/ChatIntake.tsx` (CHAT-R10.1 to CHAT-R10.9, FAX-R4)
    - Heading `<Term themed="Spirit Line" plain="Chat intake" />` in a labelled region; phone-style frame using CSS tokens only; labelled textarea prefilled from the `sampleBatchCard` prop; button `<Term themed="Send to Spirit Line" plain="Send chat message" />`; Ctrl/⌘+Enter submit
    - Sent bubble with `motion-safe:` transition only; review card with the "Simulated chat message" label, provider, header fields, input and output lot tables of `ReviewField`s using "Low confidence — check this field", CTE select defaulting to Transformation and required
    - Confirm calls `confirmChat` with `ensureSession()`, then `appendDelta` and `Added` with warnings and "See it on the map"; Discard clears state with no request; errors shown in `role="alert"` with `details.field` marking the field and edits kept
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9_
  - [x] 12.4 Wire the panel into the intake page (CHAT-R10.1, CHAT-R10.2, FAX-R4)
    - Render `ChatIntake` in `Intake.tsx` below the "Add a file" grid; `apps/web/app/seance/intake/page.tsx` passes `sampleBatchCard={SAMPLE_BATCH_CARD}` so the client bundle never imports the parser
    - _Requirements: 10.1, 10.2_
  - [x] 12.5 Write the Playwright test `apps/web/e2e/chat-intake.spec.ts` (CHAT-R10.3 to CHAT-R10.7, CHAT-R10.9, CHAT-R12.4, FAX-R4)
    - Open `/seance/intake`, find the "Chat intake" region, send the prefilled card, expect "Simulated chat message" and `TLC-ROM-8031`, `TLC-CSK-1129`, `TLC-SRM-1129`, keep Transformation, confirm, expect the added status, follow "See it on the map", expect the workspace to load
    - Discard makes no `/api/` request; with `reducedMotion: 'reduce'` the bubble has no running transition; the panel passes the existing axe helper in both themes; counts come from the confirm response, never constants
    - _Requirements: 10.3, 10.4, 10.5, 10.6, 10.7, 10.9, 12.4, 12.5_

- [x] 13. Documentation entries (CHAT-R12.2, CHAT-R6, CHAT-R7, CHAT-R8, CHAT-R9.1, FAX-R4)
  - [x] 13.1 Add Properties 1 to 15 to `docs/PBT_PLAN.md` (CHAT-R12.2, FAX-R4)
    - One entry per property in the file's existing format: invariant, requirement IDs, test file path, generator names
    - _Requirements: 12.2_
  - [x] 13.2 Add the chat route rows to `docs/build/CONTRACT.md` (CHAT-R6, CHAT-R7.6 to CHAT-R7.8, CHAT-R8, CHAT-R9.1, FAX-R4)
    - Rows for `POST /api/ingest/chat/telegram`, `GET`/`POST /api/ingest/chat/whatsapp`, `GET /api/ingest/chat/inbox`, `POST /api/ingest/chat/demo` (env vars, rate-limit bucket, status codes), and the `kind: 'chat'` body for `POST /api/ingest/confirm`
    - _Requirements: 6.1, 6.2, 6.3, 7.6, 8.1, 9.1_

- [x] 14. Final verification (CHAT-R1 to CHAT-R12, FAX-R4)
  - Run `pnpm vitest run`, `pnpm exec tsc -p tsconfig.json`, `pnpm --filter @lotzero/web typecheck` and `pnpm --filter @lotzero/web lint`; fix any failure in the feature's code without weakening a property
  - Confirm `fixtures/golden/**` is unchanged; make no commit, push or deploy
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 11.4, 11.5, 12.2, 12.5_

## Notes

- Every task is required, including test tasks; none is marked optional.
- Task titles cite CHAT requirement IDs and FAX-R4 for traceability; test names cite CHAT IDs (CHAT-R12.5).
- Property tests run at the repository's global `numRuns` (200) and carry the `// Feature: chat-intake, Property N: …` tag.
- Property tests that share a file sit in separate waves so that no two tasks write the same file at once. Task 5.6 depends on `lowConfidenceFields` from task 6.2.
- A counterexample from a property test is fixed in code and kept as a regression unit test; the property is never weakened.
- `fixtures/golden/**` is never edited. No task commits, pushes or deploys.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1"] },
    { "id": 2, "tasks": ["1.4", "2.2", "3.1", "3.2"] },
    { "id": 3, "tasks": ["2.3", "3.3", "3.4", "3.5"] },
    { "id": 4, "tasks": ["2.4", "3.6"] },
    { "id": 5, "tasks": ["3.7"] },
    { "id": 6, "tasks": ["3.8"] },
    { "id": 7, "tasks": ["3.9"] },
    { "id": 8, "tasks": ["4"] },
    { "id": 9, "tasks": ["5.1"] },
    { "id": 10, "tasks": ["5.2", "5.3", "6.1", "6.2"] },
    { "id": 11, "tasks": ["5.4", "6.3", "6.4", "7.1"] },
    { "id": 12, "tasks": ["5.5", "7.2", "7.3", "7.7"] },
    { "id": 13, "tasks": ["5.6", "7.4"] },
    { "id": 14, "tasks": ["5.7", "7.5"] },
    { "id": 15, "tasks": ["5.8", "7.6"] },
    { "id": 16, "tasks": ["8"] },
    { "id": 17, "tasks": ["9.1"] },
    { "id": 18, "tasks": ["9.2", "9.3", "10.1", "10.2", "10.3", "10.4", "10.5"] },
    { "id": 19, "tasks": ["10.6", "10.7", "10.8", "10.9", "10.10"] },
    { "id": 20, "tasks": ["11"] },
    { "id": 21, "tasks": ["12.1", "12.2"] },
    { "id": 22, "tasks": ["12.3"] },
    { "id": 23, "tasks": ["12.4"] },
    { "id": 24, "tasks": ["12.5", "13.1", "13.2"] },
    { "id": 25, "tasks": ["14"] }
  ]
}
```
