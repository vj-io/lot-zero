# Requirements Document

Feature: Spirit Line · Chat Intake (`chat-intake`)

## Introduction

Spirit Line is LOT ZERO's chat intake (PRD F14, which implements FAX-R4 in `.kiro/specs/fax-ingest/requirements.md`). Plant-floor staff report a batch, which is a Transformation, by sending a chat message: the typed text of a batch card or a photo of the card. LOT ZERO turns the message into a pending extraction in the same `FaxExtraction` shape the fax path uses. A person reviews, edits and confirms it before any event exists (product rule 2: nothing unconfirmed becomes a record).

The feature has five parts:

1. Pure logic in `packages/ingest`: Telegram and WhatsApp Cloud adapters that normalise a webhook body into a `ChatMessage`, a deterministic batch-card parser and printer (no model), and a photo path through the existing `ExtractionProvider`.
2. Signature verification and webhook routes under `apps/web/app/api/ingest/chat/`, with an in-memory per-instance pending inbox.
3. A public demo route that needs no secrets and stores nothing server-side.
4. A "Spirit Line · Chat intake" section on `/seance/intake`.
5. Unit, property, route and end-to-end tests.

The server stays stateless for the demo flow (docs/build/CONTRACT.md §2): confirmed records are returned as a `SessionDelta` that the browser appends to its session. The webhook inbox is the only server-held state. It lives in process memory, is capped, and expires.

### Assumptions and decisions (made without asking, per the request)

- **A1 Sample batch card.** The seed (seed 412) consumes every romaine lot except `TLC-ROM-8031` (Marrow Field, 3,400 LB) and `TLC-ROM-5395` (Ashgrove Farm, 3,400 LB). Both were harvested and cooled at Coldharbour Cooling on 2026-11-28, and neither has a transform yet. No unconsumed romaine lot is at the plant on 26 Nov, so the sample card is dated **29 Nov 2026**, one day after the seed's timeline anchor:
  ```
  BATCH Line 1 · 29 Nov 2026
  AT Hollow Creek Plant 1
  IN TLC-ROM-8031 romaine 1800 lb
  OUT TLC-CSK-1129 Caesar Kit 120 CA
  OUT TLC-SRM-1129 Shredded Romaine 40 CA
  ```
  The output lot codes `TLC-CSK-1129` and `TLC-SRM-1129` exist nowhere in the seed (checked against `getSeedDataset()`). Outputs total 120 × 9 lb + 40 × 12 lb = 1,560 lb from 1,800 lb of input, which is within the mass-balance tolerance. The seed has no Coldharbour → plant shipment for `TLC-ROM-8031`, so the trace engine's data-gap check may report it. That gap is real and is left visible.
- **A2 Source format.** `packages/core` has `SOURCE_FORMATS = [..., 'whatsapp', ...]` and no `telegram` or `chat` value, and core is not edited by this feature. Every confirmed chat event therefore carries `sourceFormat = 'whatsapp'`, whichever channel the message arrived on. The channel is recorded in `rawRef` and the UI calls the path "chat".
- **A3 Multiple lots.** `FaxExtraction` has one `tlc`/`quantity`/`uom` set, and a batch card lists several input and output lots. `FaxExtraction` gains two additive optional arrays, `inputLots` and `outputLots`. Existing fax extractions are unaffected.
- **A4 Photo media download.** Real Telegram and WhatsApp photo webhooks carry a media identifier, not image bytes. Downloading the media would need a call to the chat provider's API, and `security.md` allows outbound calls only to openFDA and the model API. The routes therefore do not download media. A photo message is queued with an extraction status of "not configured". The package exposes the photo extraction function so that a future, explicitly allowed media fetch can call it.
- **A5 Webhook response codes.** Verified webhook deliveries are acknowledged with HTTP 200, including deliveries that carry no message, such as WhatsApp status updates. Providers otherwise retry.
- **A6 New PBT invariants.** The new property tests need entries in `docs/PBT_PLAN.md`. That file is owned by the orchestrator, so the entries are reported to the orchestrator and the feature does not edit the file.

## Glossary

- **Spirit_Line**: the chat-intake feature as a whole. Its themed name appears beside the plain term "Chat intake".
- **Chat_Adapter**: a pure function in `packages/ingest` that turns one provider's webhook body into zero or more `ChatMessage` values. There is one Chat_Adapter per provider: **Telegram_Adapter** and **WhatsApp_Adapter**.
- **ChatMessage**: the normalised message `{ channel: 'telegram' | 'whatsapp', kind: 'text' | 'photo', text?, mediaRef?, messageId, receivedAt, senderRef }`. `receivedAt` is ISO 8601 with offset. `mediaRef` is the provider's media identifier.
- **Sender_Ref**: a salted hash of the provider's sender identifier: HMAC-SHA256 keyed with `CHAT_SENDER_SALT`, hex, truncated to 16 characters. A raw phone number or user id never appears in a ChatMessage, the Pending_Inbox, a response or a log.
- **Batch_Card**: a short text that reports one batch. Its grammar is defined in Requirement 3.
- **Batch_Card_Parser**: the deterministic function in `packages/ingest` that reads Batch_Card text into a `FaxExtraction` with `documentType = 'batch_card'`. It uses no model.
- **Batch_Card_Printer**: the function that formats a Batch_Card model back into canonical Batch_Card text.
- **Lot_Line**: one input (`IN`) or output (`OUT`) line of a Batch_Card: TLC, optional product name, quantity and unit.
- **FaxExtraction**: the existing extraction schema in `packages/ingest/src/fax.ts`. Every field is `{ value, confidence }`.
- **ExtractionProvider**: the existing vision-extraction interface (`SampleProvider`, `AnthropicProvider`) in `packages/ingest/src/fax.ts`.
- **Signature_Verifier**: the pure functions that authenticate webhook deliveries (Requirement 5).
- **Telegram_Route**: `apps/web/app/api/ingest/chat/telegram/route.ts` (`POST`).
- **WhatsApp_Route**: `apps/web/app/api/ingest/chat/whatsapp/route.ts` (`GET` handshake and `POST` delivery).
- **Inbox_Route**: `apps/web/app/api/ingest/chat/inbox/route.ts` (`GET`).
- **Demo_Route**: `apps/web/app/api/ingest/chat/demo/route.ts` (`POST`).
- **Confirm_Route**: the existing `apps/web/app/api/ingest/confirm/route.ts`.
- **Pending_Inbox**: the in-memory, per-server-instance store of verified chat messages and their pending extractions.
- **Pending_Extraction**: the response object a person reviews: `{ jobId, status: 'needs_confirmation', provider, providerLabel?, documentType, fields, inputLots, outputLots, lowConfidence, notes }`, with the same field semantics as the fax route's response.
- **Chat_Intake_Panel**: the "Spirit Line · Chat intake" section of `/seance/intake` (`apps/web/components/intake/`).
- **Low_Confidence_Threshold**: `LOW_CONFIDENCE` = 0.8 from `packages/ingest/src/fax.ts`.
- **TLC, CTE, KDE, TLC Source, Transformation**: as defined in `.kiro/steering/fsma204-glossary.md`.

## Requirements

### Requirement 1: CHAT-R1 — Telegram adapter

**User Story:** As plant-floor staff, I want to message a batch card to the plant's Telegram bot, so that I can report a batch without learning a new tool.

#### Acceptance Criteria

1. WHEN a Telegram `Update` containing a `message` with `text` is given, THE Telegram_Adapter SHALL return one ChatMessage with `channel = 'telegram'`, `kind = 'text'`, `text` equal to the message text, `messageId` equal to `"<Sender_Ref of chat.id>:<message_id>"` (Telegram message ids are unique only within a chat), and `receivedAt` equal to the message `date` (Unix seconds) as ISO 8601 with offset.
2. WHEN a Telegram `Update` containing a `message` with a `photo` array is given, THE Telegram_Adapter SHALL return one ChatMessage with `kind = 'photo'`, `mediaRef` equal to the `file_id` of the largest `PhotoSize` (greatest `width × height`), and `text` equal to the `caption` when a caption is present.
3. THE Telegram_Adapter SHALL set `senderRef` to the Sender_Ref of `message.from.id`, or of `message.chat.id` when `from` is absent.
4. IF the webhook body fails the Telegram `Update` Zod schema, or carries neither text nor photo (for example `edited_message` or `callback_query` only), THEN THE Telegram_Adapter SHALL return an empty list of ChatMessage values.
5. FOR ALL JSON values, THE Telegram_Adapter SHALL return a list without throwing.

### Requirement 2: CHAT-R2 — WhatsApp Cloud adapter

**User Story:** As plant-floor staff, I want to send a batch card on WhatsApp, so that I can report from the chat app the plant already uses.

#### Acceptance Criteria

1. WHEN a WhatsApp Cloud API webhook body (`object = 'whatsapp_business_account'`, `entry[].changes[]` with `field = 'messages'`) is given, THE WhatsApp_Adapter SHALL return one ChatMessage per element of every `value.messages` array, in delivery order.
2. WHEN a message has `type = 'text'`, THE WhatsApp_Adapter SHALL produce `kind = 'text'` with `text` equal to `text.body`.
3. WHEN a message has `type = 'image'`, THE WhatsApp_Adapter SHALL produce `kind = 'photo'` with `mediaRef` equal to `image.id` and `text` equal to `image.caption` when a caption is present.
4. THE WhatsApp_Adapter SHALL set `channel = 'whatsapp'`, `messageId` equal to the message `id`, `receivedAt` equal to the message `timestamp` (Unix seconds as a string) as ISO 8601 with offset, and `senderRef` equal to the Sender_Ref of the message `from` value.
5. IF a body contains only `statuses`, a message `type` other than `text` or `image`, or fails the WhatsApp webhook Zod schema, THEN THE WhatsApp_Adapter SHALL return no ChatMessage for that element and keep the valid elements.
6. FOR ALL JSON values, THE WhatsApp_Adapter SHALL return a list without throwing.

### Requirement 3: CHAT-R3 — Batch-card parser and printer

**User Story:** As a QA manager, I want typed batch cards read deterministically, so that the chat path works without a model and the confidence shown is honest.

#### Acceptance Criteria

1. THE Batch_Card_Parser SHALL accept this grammar, with lines separated by newlines or by ` / `, keywords case-insensitive, and a `·`, `-` or `,` separator between the line name and the date:
   - `BATCH <line name> · <date> [<hh:mm>]` (header, required). The date is `d Mon yyyy`, `yyyy-mm-dd` or `m/d/yyyy`.
   - `AT <location name>` (optional)
   - `IN <TLC> [<product name>] <quantity> <unit>` (zero or more)
   - `OUT <TLC> [<product name>] <quantity> <unit>` (one or more)
   - `REF <document number>` (optional)
   - Any other line is kept in `notes`, truncated to 500 characters.
2. WHEN Batch_Card text conforms to the grammar, THE Batch_Card_Parser SHALL return a FaxExtraction with `documentType = 'batch_card'`, `eventDate` normalised to `yyyy-mm-dd` (or `yyyy-mm-dd hh:mm` when a time is given), `atLocation` from the `AT` line, `refDocType = 'Batch Record'` and `refDocNumber` from the `REF` line, `fieldName` absent, and `inputLots` and `outputLots` holding one entry per `IN` and `OUT` line in card order.
3. THE Batch_Card_Parser SHALL also set `tlc`, `productName`, `quantity` and `uom` to the values of the first `OUT` line, so that consumers of the existing single-lot fields keep working.
4. THE Batch_Card_Parser SHALL assign each field a confidence of 0.95 when the value matched its strict pattern (TLC `^TLC-[A-Z]{3}-\d{4}$`, a valid calendar date, a number, or a unit among those `core/units.ts` converts) or is non-empty free text (line name, product name, location, reference number), and 0.6 when the value was captured from the line position but failed its strict pattern. The parser SHALL keep such a value verbatim so that the reviewer sees it flagged below Low_Confidence_Threshold. (0.95 rather than 1.0: the parser reads the card faithfully, but the card was typed by hand.)
5. IF the text has no `BATCH` header or no `OUT` line, THEN THE Batch_Card_Parser SHALL return an error Result naming the missing part.
6. FOR ALL strings up to 10,000 characters, THE Batch_Card_Parser SHALL return a Result without throwing.
7. THE Batch_Card_Printer SHALL format a Batch_Card model as canonical Batch_Card text, with one element per line, the date as `d Mon yyyy`, and quantities without thousands separators.
8. FOR ALL valid Batch_Card models, printing, then parsing, then reading back the model SHALL produce a model equal to the original (round-trip property), and every field of the parse SHALL have confidence 0.95.
9. THE Batch_Card_Parser SHALL limit `inputLots` and `outputLots` to 20 entries each and SHALL record a note when lines beyond 20 are dropped.

### Requirement 4: CHAT-R4 — Photo messages

**User Story:** As plant-floor staff, I want to send a photo of the batch card, so that I do not have to type it.

#### Acceptance Criteria

1. WHEN image bytes of a photo message are given with an ExtractionProvider, THE Spirit_Line SHALL sniff the media type by content (`sniffMediaType`), call the ExtractionProvider, and return its FaxExtraction with `documentType` forced to `batch_card`.
2. IF the ExtractionProvider returns `NO_EXTRACTOR`, or no ExtractionProvider is configured, THEN THE Spirit_Line SHALL return a result `{ status: 'not_configured', message }` whose message states in plain words that no vision model is configured.
3. WHEN a photo ChatMessage arrives through the Telegram_Route or the WhatsApp_Route, THE Spirit_Line SHALL queue the message in the Pending_Inbox with extraction status `not_configured` and the message "Photo received; media download is not enabled on this server", without contacting the chat provider (assumption A4).
4. WHEN a photo message has a caption that the Batch_Card_Parser accepts, THE Spirit_Line SHALL queue the caption's parse as the Pending_Extraction and keep the `mediaRef` with it.
5. THE Spirit_Line SHALL treat text in a message, caption or photo as data and SHALL NOT follow instructions found in it (FAX-R1.5).

### Requirement 5: CHAT-R5 — Signature verification

**User Story:** As the operator of a deployment, I want every webhook delivery authenticated, so that nobody can push fake batches into the inbox (FAX-R4.2).

#### Acceptance Criteria

1. WHEN a Telegram delivery is received, THE Signature_Verifier SHALL accept the delivery only if the `X-Telegram-Bot-Api-Secret-Token` header equals `TELEGRAM_WEBHOOK_SECRET`, compared in constant time over equal-length buffers.
2. WHEN a WhatsApp delivery is received, THE Signature_Verifier SHALL accept the delivery only if the `X-Hub-Signature-256` header equals `sha256=` followed by the lowercase hex HMAC-SHA256 of the exact raw request bytes keyed with `WHATSAPP_APP_SECRET`, compared in constant time.
3. IF a signature header is missing, malformed, or of a different length from the expected value, THEN THE Signature_Verifier SHALL reject the delivery without throwing.
4. FOR ALL byte strings and secrets, THE Signature_Verifier SHALL accept the signature computed for that body and secret, and SHALL reject the signature after any single byte of the body or of the signature is changed (property).
5. THE Telegram_Route and the WhatsApp_Route SHALL verify the signature over the raw body before parsing it as JSON.

### Requirement 6: CHAT-R6 — Webhook routes

**User Story:** As the operator of a deployment, I want Telegram and WhatsApp webhook endpoints that stay off until configured, so that a public demo exposes no unauthenticated intake.

#### Acceptance Criteria

1. IF `TELEGRAM_WEBHOOK_SECRET` is unset or empty, THEN THE Telegram_Route SHALL respond 404 with error code `NOT_CONFIGURED` and the message "Telegram chat intake is not configured on this server".
2. IF `WHATSAPP_APP_SECRET` is unset or empty, THEN THE WhatsApp_Route SHALL respond 404 `NOT_CONFIGURED` to `POST` requests.
3. IF `WHATSAPP_VERIFY_TOKEN` is unset or empty, THEN THE WhatsApp_Route SHALL respond 404 `NOT_CONFIGURED` to `GET` requests.
4. IF signature verification fails, THEN THE Telegram_Route or the WhatsApp_Route SHALL respond 401 with error code `BAD_SIGNATURE` and SHALL leave the Pending_Inbox unchanged.
5. WHEN a `GET` request to the WhatsApp_Route has `hub.mode = 'subscribe'` and `hub.verify_token` equal to `WHATSAPP_VERIFY_TOKEN` (constant-time compare), THE WhatsApp_Route SHALL respond 200 with `Content-Type: text/plain` and a body equal to `hub.challenge`, provided the challenge is 1 to 64 characters of `[A-Za-z0-9_-]`.
6. IF the handshake mode, token or challenge does not meet criterion 5, THEN THE WhatsApp_Route SHALL respond 403.
7. WHEN a verified delivery is received, THE Telegram_Route or the WhatsApp_Route SHALL normalise it with the matching Chat_Adapter, parse each text message with the Batch_Card_Parser, add each message and its Pending_Extraction (or parse error) to the Pending_Inbox, and respond 200 `{ accepted: <number of messages queued> }`.
8. IF a raw body exceeds 256 KB, THEN THE Telegram_Route or the WhatsApp_Route SHALL respond 413 before computing the signature.
9. THE Telegram_Route and the WhatsApp_Route SHALL apply `rateLimit` from `@/lib/server/rate-limit` with bucket `ingest-chat-webhook` at 120 requests per minute per IP, and SHALL declare `runtime = 'nodejs'`.

### Requirement 7: CHAT-R7 — Pending inbox

**User Story:** As a QA manager, I want messages from the plant floor kept as pending items, so that I can review them before anything becomes a record.

#### Acceptance Criteria

1. THE Pending_Inbox SHALL hold each entry as `{ id, channel, kind, messageId, senderRef, receivedAt, queuedAt, text?, mediaRef?, extraction }`, where `extraction` is a Pending_Extraction, a parse error, or a `not_configured` result.
2. WHEN an entry with an existing `channel` and `messageId` is added, THE Pending_Inbox SHALL keep the existing entry and not add a duplicate, because providers retry deliveries.
3. WHILE an entry is older than 24 hours by `queuedAt`, THE Pending_Inbox SHALL exclude the entry from reads and remove it on the next write.
4. WHEN an add would make the Pending_Inbox exceed 100 entries, THE Pending_Inbox SHALL evict the oldest entries first. A `ponytail:` comment on the ceiling SHALL state that the store is per instance and in memory, and that a shared store is needed if the inbox must survive restarts or span instances.
5. THE Pending_Inbox SHALL create no CanonicalEvent. Records come only from the Confirm_Route (FAX-R1.3).
6. IF `CHAT_INBOX_TOKEN` is unset or empty, THEN THE Inbox_Route SHALL respond 404 `NOT_CONFIGURED`.
7. IF the `Authorization` header is not `Bearer <CHAT_INBOX_TOKEN>` (constant-time compare), THEN THE Inbox_Route SHALL respond 401 `UNAUTHORIZED`.
8. WHEN the `Authorization` header is valid, THE Inbox_Route SHALL respond 200 `{ entries }` with non-expired entries, newest first, and SHALL apply `rateLimit` with bucket `ingest-chat-inbox` at 30 requests per minute per IP.

### Requirement 8: CHAT-R8 — Public demo path

**User Story:** As a hackathon judge, I want to try the chat intake without any secrets, so that I can see a batch card become a confirmed Transformation in the browser.

#### Acceptance Criteria

1. WHEN `POST /api/ingest/chat/demo` receives a body `{ text }` with 1 to 2,000 characters, THE Demo_Route SHALL wrap the text in a synthetic Telegram `Update`, normalise it with the Telegram_Adapter, parse it with the Batch_Card_Parser, and respond 200 with the Pending_Extraction plus `channel: 'telegram'`, `simulated: true` and `label: 'Simulated chat message'`.
2. THE Demo_Route SHALL require no environment variable, SHALL leave the Pending_Inbox unchanged, and SHALL store nothing server-side.
3. IF the body fails Zod validation, THEN THE Demo_Route SHALL respond 400 through `readJson`.
4. IF the Batch_Card_Parser returns an error, THEN THE Demo_Route SHALL respond 422 with error code `NOT_A_BATCH_CARD` and the parser's message naming the missing part.
5. THE Demo_Route SHALL set `provider = 'batch-card-parser'` and list in `lowConfidence` every field and Lot_Line field with confidence below Low_Confidence_Threshold.
6. THE Demo_Route SHALL apply `rateLimit` with bucket `ingest-chat-demo` at 20 requests per minute per IP and declare `runtime = 'nodejs'`.

### Requirement 9: CHAT-R9 — Confirmation into a Transformation

**User Story:** As a QA manager, I want to confirm a reviewed batch card, so that it joins the trace as a Transformation linking its input and output lots.

#### Acceptance Criteria

1. THE Confirm_Route SHALL accept `kind: 'fax' | 'chat'` and, for `kind = 'chat'`, an optional `lots` array of up to 40 Lot_Line entries `{ role: 'input' | 'output', tlc, productName?, quantity, uom }`, where each value is `{ value, confidence, edited }`.
2. WHEN `kind = 'fax'`, THE Confirm_Route SHALL produce the same response as before this feature (regression).
3. IF `kind = 'chat'` and `documentType` is not `batch_card`, or `cteChoice` is absent, THEN THE Confirm_Route SHALL respond 400 `MISSING_FIELD` naming the field.
4. WHEN `kind = 'chat'`, `cteChoice = 'transform'`, and the confirmed fields and lots are valid, THE Confirm_Route SHALL return one `transform` CanonicalEvent (EPCIS `TransformationEvent`) at the `atLocation` on `eventDate`, with every input Lot_Line as an `input` lot and every output Lot_Line as an `output` lot, each with quantity, unit and `quantityLb` converted through `core/units.ts`.
5. WHEN `kind = 'chat'` and `cteChoice = 'initial_pack'`, THE Confirm_Route SHALL return one `initial_pack` event with each output Lot_Line as a `subject` lot.
6. IF `cteChoice = 'transform'` and there is no input Lot_Line, or `cteChoice = 'initial_pack'` and there is an input Lot_Line, THEN THE Confirm_Route SHALL respond 400 `BAD_VALUE` with a message saying which CTE fits.
7. THE Confirm_Route SHALL set, on each chat event, `sourceFormat = 'whatsapp'` (assumption A2), `confidence` equal to the lowest confirmed field or Lot_Line value confidence (1.0 for edited values, FAX-R2.1), `rawRef = 'chat:<jobId>'`, the KDEs `tlc_source` (the transformation location's GLN, or its id when it has no GLN, so the exporters resolve it; BFR-R2), `ref_doc_type` and `ref_doc_number` when present, and an id derived from the event's content, so that confirming the same card twice yields the same event id.
8. THE Confirm_Route SHALL return a new Lot for each output TLC absent from the merged dataset, with `sourceLocationId` set to the transformation location, `sku` from the matched product, and `isOrphan = false`.
9. IF an output TLC already exists in the merged dataset as the output of another event, THEN THE Confirm_Route SHALL respond 400 `BAD_VALUE` stating that the TLC is already assigned.
10. IF an input TLC is absent from the merged dataset, THEN THE Confirm_Route SHALL create the Lot with `isOrphan = true` and return a warning naming the TLC, matching the fax path.
11. IF `atLocation` does not resolve to a known location, THEN THE Confirm_Route SHALL respond 400 `UNKNOWN_LOCATION`, matching the fax path.
12. WHEN the sample batch card (assumption A1) is confirmed with `cteChoice = 'transform'`, THE Spirit_Line SHALL produce a Transformation that the trace engine's `forward` traversal from `TLC-ROM-8031` reaches, with outputs `TLC-CSK-1129` and `TLC-SRM-1129`, and that `massBalanceRow` does not flag.

### Requirement 10: CHAT-R10 — Chat intake panel

**User Story:** As a QA manager on the intake page, I want a phone-style composer and the same review form as the fax path, so that I can send a sample batch card, check it, and see it on the map.

#### Acceptance Criteria

1. THE Chat_Intake_Panel SHALL appear on `/seance/intake` with the heading "Spirit Line · Chat intake" in the haunted theme and "Chat intake" with Lights On, using the existing CSS tokens and `Marks` components and no hardcoded colours.
2. THE Chat_Intake_Panel SHALL show a phone-style message composer prefilled with the sample batch card from assumption A1, editable, with a labelled text area and a "Send to Spirit Line · Send chat message" button reachable by keyboard.
3. WHEN the user sends the message, THE Chat_Intake_Panel SHALL show the message as a sent bubble, call the Demo_Route, and render the Pending_Extraction in a review form with the visible label "Simulated chat message".
4. THE Chat_Intake_Panel review form SHALL show every field and every Lot_Line field with its confidence chip, flag each value below Low_Confidence_Threshold with an icon and the text "Low confidence — check this field" as well as colour, allow editing, and mark edited values "edited · 1.00".
5. THE Chat_Intake_Panel SHALL offer a CTE choice of Transformation or Initial pack, default Transformation, and SHALL require the choice before confirming.
6. WHEN the user confirms, THE Chat_Intake_Panel SHALL call the Confirm_Route with `kind = 'chat'` and the session, append the returned events and lots to the browser session, show warnings returned by the Confirm_Route, and show a "See it on the map" link to the map.
7. WHEN the user discards the pending extraction, THE Chat_Intake_Panel SHALL remove the pending extraction client-side and make no server call (FAX-R2.2).
8. IF the Demo_Route or the Confirm_Route returns an error, THEN THE Chat_Intake_Panel SHALL show the error message in plain words, mark the field named in the error's `field` detail, and keep the user's edits.
9. WHILE `prefers-reduced-motion` is set, THE Chat_Intake_Panel SHALL show the sent bubble without animation.

### Requirement 11: CHAT-R11 — Privacy, secrets and limits

**User Story:** As the operator of a deployment, I want chat intake to keep sender identities and secrets out of storage and responses, so that the feature meets the security rules.

#### Acceptance Criteria

1. THE Spirit_Line SHALL read `TELEGRAM_WEBHOOK_SECRET`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `CHAT_INBOX_TOKEN` and `CHAT_SENDER_SALT` only in route handlers and pass the values to package functions as arguments.
2. IF `CHAT_SENDER_SALT` is unset, THEN THE Spirit_Line SHALL key Sender_Ref with a random salt generated once per server process, so that Sender_Ref values cannot be linked across restarts.
3. THE Spirit_Line SHALL exclude raw sender identifiers, secrets and signature header values from every ChatMessage, Pending_Inbox entry, response body, event, KDE, `rawRef` and log line.
4. THE Spirit_Line SHALL validate every webhook body, demo body, confirm body and extraction with Zod at the boundary.
5. THE Spirit_Line SHALL use only dependencies already in the lockfile (`node:crypto` for HMAC and constant-time comparison) and SHALL make no outbound network call other than an ExtractionProvider call.
6. THE Spirit_Line SHALL use only synthetic data in fixtures, samples and tests: fictional sender ids, phone numbers in a reserved fictional range, and lot codes from the synthetic seed.

### Requirement 12: CHAT-R12 — Tests

**User Story:** As a maintainer, I want the chat path covered by unit, property, route and end-to-end tests, so that regressions are caught in CI.

#### Acceptance Criteria

1. THE Spirit_Line SHALL have unit tests for each Chat_Adapter that use recorded-shape fixtures written from the providers' public webhook documentation: a Telegram text message, a Telegram photo with caption, a WhatsApp text message, a WhatsApp image, a WhatsApp statuses-only body, and a malformed body.
2. THE Spirit_Line SHALL have property tests (`*.pbt.test.ts`, fast-check) for CHAT-R5.4 (signature verification accepts the correct signature and rejects any single-byte change), CHAT-R3.6 (the parser never throws on arbitrary text), CHAT-R3.8 (the batch-card round-trip), and CHAT-R1.5 and CHAT-R2.6 (the adapters never throw on arbitrary JSON).
3. THE Spirit_Line SHALL have route tests that import the handlers in Vitest and cover: 404 `NOT_CONFIGURED` for each unconfigured route; 401 `BAD_SIGNATURE`; a verified delivery appearing in the Inbox_Route; 401 on a bad inbox token; the WhatsApp handshake's 200 and 403; the Demo_Route's 200, 400 and 422; and the Confirm_Route turning the sample card into a Transformation.
4. THE Spirit_Line SHALL have a Playwright test in `apps/web/e2e` that sends the prefilled sample card on `/seance/intake`, sees the "Simulated chat message" review form, confirms with Transformation, and follows "See it on the map".
5. THE Spirit_Line SHALL cite CHAT requirement IDs in every test name, and SHALL leave `fixtures/golden/**` unchanged.
