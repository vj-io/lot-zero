# Design Document

Feature: Spirit Line · Chat Intake (`chat-intake`). Requirements: `.kiro/specs/chat-intake/requirements.md` (CHAT-R1 to CHAT-R12, assumptions A1 to A6).

## Overview

Spirit Line turns a chat message (typed batch card or photo of one) into a pending `FaxExtraction` with `documentType = 'batch_card'`. A person reviews and confirms it on `/seance/intake`; only then does `/api/ingest/confirm` (new `kind: 'chat'`) return a `SessionDelta` with one Transformation (or Initial pack) event that the browser appends to its session.

The design follows the repository's existing split:

- **Pure logic in `packages/ingest/src/chat/`**: provider adapters, Sender_Ref hashing, signature verification, the batch-card parser and printer, the photo path through the existing `ExtractionProvider`, the Pending_Extraction builder, and the confirmed-card → `CanonicalEvent` mapping. No I/O, no `process.env`, every fallible function returns `Result<T, E>` and none throws on bad input.
- **Thin adapters in `apps/web`**: four new route handlers under `app/api/ingest/chat/`, one in-memory inbox module in `lib/server/`, an extension of the existing confirm route, and a new UI section on the intake page.

The demo path (`POST /api/ingest/chat/demo`) needs no secrets and stores nothing, which keeps the no-login demo flow intact (product priority). Webhook routes respond 404 until their secrets are set.

### Research findings that shape the design

- **Telegram Bot API webhooks.** `setWebhook` accepts a `secret_token` (1–256 characters of `A-Z a-z 0-9 _ -`); Telegram then sends it in the `X-Telegram-Bot-Api-Secret-Token` header on every delivery. An `Update` carries at most one of `message`, `edited_message`, `callback_query` and others. `Message.date` is Unix seconds; `Message.photo` is an array of `PhotoSize { file_id, file_unique_id, width, height, file_size? }` in several sizes; a photo's text is `caption`. Telegram retries a delivery until it receives a 2xx. Source: [Telegram Bot API, setWebhook and Update](https://core.telegram.org/bots/api#setwebhook).
- **WhatsApp Cloud API webhooks (Meta Graph).** The verification handshake is `GET ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…`, answered with the challenge as the body. Deliveries are `POST` with `X-Hub-Signature-256: sha256=<hex HMAC-SHA256 of the raw payload keyed with the app secret>`. The body is `{ object: 'whatsapp_business_account', entry: [{ id, changes: [{ field: 'messages', value: { messaging_product, metadata, contacts?, messages?, statuses? } }] }] }`. A message has `from` (the sender's phone number), `id` (`wamid.…`), `timestamp` (Unix seconds as a string), `type`, and a `text: { body }` or `image: { id, mime_type, sha256, caption? }` object. Status updates arrive in `statuses` with no `messages`. Meta retries non-2xx deliveries. Sources: [WhatsApp Cloud API webhooks overview](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks), [Graph API webhook verification and payload signing](https://developers.facebook.com/docs/graph-api/webhooks/getting-started).
- **Constant-time comparison.** Node's `crypto.timingSafeEqual(a, b)` throws `RangeError` when the buffers differ in length, so every caller checks the length first and treats a mismatch as a rejection (CHAT-R5.3). HMAC uses `crypto.createHmac('sha256', key)`. Both are in `node:crypto`; no new dependency. Source: [Node.js crypto docs](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b).
- **Media download.** Both providers deliver a media id, and fetching the bytes needs a provider API call (`getFile` / `GET /{media-id}`). `security.md` forbids that outbound call, so routes queue photos as `not_configured` (A4).

Content was rephrased for compliance with licensing restrictions.

### Facts read from the codebase

- `packages/ingest/src/fax.ts`: `FaxExtraction` (Zod), `FAX_FIELD_KEYS`, `LOW_CONFIDENCE = 0.8`, `ExtractionProvider`, `ExtractError` (`NO_EXTRACTOR | UNSUPPORTED_TYPE | INVALID_OUTPUT | PROVIDER_ERROR`), `sniffMediaType`, `getProvider`, `ConfirmedField(s)`, `ConfirmError` (`MISSING_FIELD | BAD_VALUE | UNKNOWN_LOCATION | UNSUPPORTED`, with `field`), `overallConfidence`, `extractionToEvents` (its batch-card branch handles one output lot only, with a warning).
- `packages/ingest/src/common.ts`: `normName`, `sha256Hex`, `resolveLocation`/`locationResolver`, `findProduct`/`productFinder`, `toIso(date, time?)` (yyyy-mm-dd, m/d/yyyy, `-08:00` offset, calendar-checked), `parseQty`.
- `packages/core`: `CanonicalEvent`, `EventLot`, `Lot`, `Tlc`, `IsoDateTime`, `EPCIS_TYPE_FOR_CTE`, `SOURCE_FORMATS` (contains `whatsapp`, no `telegram`), `toPounds(quantity, uom, product)` (LB, KG, OZ direct; CA, EA via product weights; else `UNKNOWN_UOM`), `SessionData`, `SessionDelta`, `Result`, `ok`, `err`. Core is not edited.
- `apps/web/lib/server/http.ts`: `jsonError`, `readBodyBytes(req, max)` (returns `TOO_LARGE` before reading a declared oversize body), `readJson(req, schema)`. `rate-limit.ts`: `rateLimit(req, bucket, perMinute)`, which already carries the in-memory `ponytail:` precedent.
- `apps/web/components/Marks.tsx`: `Term`, `Plate`, `SourceTag`, `UncertainMark`, `FORMAT_LABEL.whatsapp = 'CHAT'` (so chat events already render as "CHAT" on the map).
- Seed 412: product `CSK` "Caesar Kit 12 oz" (`caseWeightLb: 9`), `SRM` "Shredded Romaine 2 lb" (`caseWeightLb: 12`), location "Hollow Creek Plant 1" (processor). The sample card's product names ("Caesar Kit", "Shredded Romaine") do not equal the seed names under `normName`, so product resolution needs the TLC's SKU segment (see "Product resolution" below).

## Architecture

```mermaid
flowchart LR
  subgraph Providers
    TG[Telegram Bot API]
    WA[WhatsApp Cloud API]
  end
  subgraph apps/web route handlers
    TR["POST /api/ingest/chat/telegram"]
    WR["GET + POST /api/ingest/chat/whatsapp"]
    IR["GET /api/ingest/chat/inbox"]
    DR["POST /api/ingest/chat/demo"]
    CR["POST /api/ingest/confirm (kind fax | chat)"]
    INBOX[("lib/server/chat-inbox.ts\nin-memory, 24 h, max 100")]
  end
  subgraph "packages/ingest/src/chat (pure)"
    SIG[signature.ts]
    SR[sender-ref.ts]
    TA[telegram.ts]
    WAA[whatsapp.ts]
    BC[batch-card.ts]
    PH[photo.ts]
    PE[pending.ts]
    CF[confirm.ts]
  end
  UI["Intake.tsx → ChatIntake.tsx\n(Spirit Line · Chat intake)"]
  TG --> TR
  WA --> WR
  TR --> SIG --> TA
  WR --> SIG --> WAA
  TA --> SR
  WAA --> SR
  TR --> BC --> PE --> INBOX
  WR --> BC
  IR --> INBOX
  UI -->|text| DR --> TA
  DR --> BC --> PE
  UI -->|confirmed fields + lots + session| CR --> CF
  CF -->|SessionDelta| UI
  PH -.->|future allowed media fetch| PE
```

### Request flows

**Demo (public, no secrets):**

```mermaid
sequenceDiagram
  participant U as Browser (ChatIntake)
  participant D as /api/ingest/chat/demo
  participant C as /api/ingest/confirm
  U->>D: POST { text }
  D->>D: rateLimit · readJson(DemoBody)
  D->>D: demoUpdate(text) → normaliseTelegram → parseBatchCard → toPendingExtraction
  D-->>U: 200 Pending_Extraction + { channel: 'telegram', simulated: true, label }
  Note over U: person reviews, edits, picks CTE
  U->>C: POST { kind: 'chat', jobId, documentType, cteChoice, fields, lots, session }
  C->>C: loadDataset(session) → batchCardToEvents
  C-->>U: 200 { jobId, events, lots, locations, warnings }
  U->>U: appendDelta(...) · "See it on the map"
```

**Webhook (configured deployments only):**

```mermaid
sequenceDiagram
  participant P as Provider
  participant R as telegram or whatsapp route
  participant I as chat-inbox
  P->>R: POST raw bytes + signature header
  R->>R: rateLimit → secret set? (404) → readBodyBytes 256 KB (413)
  R->>R: verify signature over raw bytes (401, inbox untouched)
  R->>R: JSON.parse → adapter → per message: parse text / caption, or not_configured
  R->>I: addEntries(entries, now)
  R-->>P: 200 { accepted: n }
```

The handler order is fixed: rate limit, configuration check, size check, signature check, then parsing. The signature is never computed over an oversize body (CHAT-R6.8) and JSON is never parsed before the signature passes (CHAT-R5.5).

### Design decisions

| Decision | Choice | Rationale |
|---|---|---|
| Where chat-to-event mapping lives | New `batchCardToEvents` in `packages/ingest/src/chat/confirm.ts`; `extractionToEvents` (fax) is untouched | The fax batch-card branch handles one output lot and emits a warning; changing it risks the fax regression (CHAT-R9.2). The chat mapper reuses `toIso`, `locationResolver`, `productFinder`, `overallConfidence`. |
| Confirm route body | `z.discriminatedUnion('kind', [FaxBody, ChatBody])` | Fax bodies validate exactly as before; chat adds `lots`. |
| Source format | `'whatsapp'` for every chat event, with `rawRef = 'chat:<jobId>'` (CHAT-R9.7). The channel is kept on the inbox entry and in the demo response, not on the event | A2; core is not edited. The map already labels `whatsapp` as "CHAT". A2's mention of the channel in `rawRef` is superseded by the exact `rawRef` format CHAT-R9.7 fixes; reported as a decision. |
| Product resolution for chat lots | Existing lot's SKU → TLC SKU segment (`TLC-<SKU>-nnnn`) → `normName` exact → unique `normName` prefix | The sample card writes "Caesar Kit" for product "Caesar Kit 12 oz"; the SKU segment resolves it deterministically. Unique-prefix avoids guessing when two products share a prefix. |
| Output TLC "already assigned" (CHAT-R9.9) | Reject when another event (different id) lists the TLC with role `output`, or as `subject` of a `harvest` or `initial_pack` event | Per the glossary, a TLC is assigned at initial packing or transformation (harvest in this model). An event with the same content-derived id is the same confirmation repeated and is allowed, which keeps confirmation idempotent. |
| Inbox placement | `apps/web/lib/server/chat-inbox.ts`, functions take `now` | Server state belongs in the adapter layer; injecting `now` makes TTL and eviction testable and property-testable without fake timers. |
| Sender salt fallback | `processSalt = randomBytes(32)` created once at module load in `chat-inbox.ts`; routes pass `process.env.CHAT_SENDER_SALT || processSalt` | CHAT-R11.1 (env read only in route handlers), CHAT-R11.2. |
| Demo Sender_Ref salt | Fixed constant `DEMO_SENDER_SALT = 'lotzero-demo-chat'` and fictional chat id `DEMO_CHAT_ID = 100000001` | The demo needs no environment variable (CHAT-R8.2); the synthetic sender identifies nobody. |
| Field paths for lot fields | `inputLots.<i>.<key>` and `outputLots.<i>.<key>` in `lowConfidence`; `lots.<i>.<key>` in confirm errors | Flat strings fit the existing `lowConfidence: string[]` and `details.field` shapes. |
| UI reuse | Extract the fax card's field row into `components/intake/ReviewField.tsx`; `FaxCard` and the new chat card both use it | The user asked to reuse the fax review form. The extracted component keeps the fax markup byte-for-byte when given its default props, so existing fax e2e tests stay valid. |
| Bubble animation | Tailwind `motion-safe:` utilities on a CSS transition; no Framer Motion | CHAT-R10.9 with no extra JS; reduced motion shows the bubble instantly. |

## Components and Interfaces

All signatures are TypeScript; `Result`, `ok`, `err` come from `@lotzero/core`. `packages/ingest/src/index.ts` gains `export * from './chat';`.

### `packages/ingest/src/chat/types.ts`

```ts
export const CHAT_CHANNELS = ['telegram', 'whatsapp'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];
export const ChatMessage = z.object({ … });          // see Data Models
export type ChatMessage = z.infer<typeof ChatMessage>;

/** One provider's webhook body → messages. Total: never throws, returns [] for anything it cannot read. */
export type ChatAdapter = (body: unknown, opts: { senderSalt: string }) => ChatMessage[];
```

### `packages/ingest/src/chat/sender-ref.ts` (CHAT-R1.3, R2.4, R11.2–R11.3)

```ts
export const SENDER_REF_LENGTH = 16;
/** HMAC-SHA256(salt, `${channel}:${rawId}`) as lowercase hex, first 16 characters. */
export function senderRef(channel: ChatChannel, rawId: string, salt: string): string;
```

The channel prefix keeps a Telegram user id and a WhatsApp number with the same digits from colliding. The raw id is used only as HMAC input and is never returned, stored or logged.

### `packages/ingest/src/chat/signature.ts` (CHAT-R5)

```ts
export const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';
export const WHATSAPP_SIGNATURE_HEADER = 'x-hub-signature-256';

/** Constant-time equality of two strings; false (not a throw) when lengths differ. */
export function safeEqual(a: string, b: string): boolean;

/** CHAT-R5.1: header must equal the configured secret. null/undefined header → false. */
export function verifyTelegramSecret(header: string | null | undefined, secret: string): boolean;

/** `sha256=` + lowercase hex HMAC-SHA256(secret, rawBody). */
export function whatsappSignature(rawBody: Uint8Array, secret: string): string;

/** CHAT-R5.2–R5.3: header must match /^sha256=[0-9a-f]{64}$/ and equal whatsappSignature in constant time. */
export function verifyWhatsappSignature(rawBody: Uint8Array, header: string | null | undefined, secret: string): boolean;
```

`safeEqual` encodes both strings as UTF-8, returns false if byte lengths differ, else `timingSafeEqual`. `verifyWhatsappSignature` returns false on a malformed header before any comparison. An empty secret always yields false (defence in depth; routes already 404 on an unset secret).

### `packages/ingest/src/chat/telegram.ts` (CHAT-R1)

```ts
export const TelegramUpdate = z.object({ … });       // see Data Models
export const normaliseTelegram: ChatAdapter;
/** Synthetic Update for the demo route (CHAT-R8.1). `date` = floor(now / 1000). */
export function demoTelegramUpdate(text: string, now: Date): TelegramUpdate;
export const DEMO_CHAT_ID = 100000001;
```

Behaviour: `TelegramUpdate.safeParse(body)`; on failure or when `message` is absent, `[]`. A `message` with non-empty `text` gives `kind: 'text'`. Otherwise a non-empty `photo` gives `kind: 'photo'`, `mediaRef` = `file_id` of the size with the greatest `width × height` (first one wins on a tie), and `text = caption` when present. Neither → `[]`. `messageId = `${senderRef('telegram', String(chat.id), salt)}:${message_id}``. `receivedAt = unixToIso(date)`. The result is checked with `ChatMessage.safeParse`; a message that fails (for example a text over the 4,096 limit) is dropped.

### `packages/ingest/src/chat/whatsapp.ts` (CHAT-R2)

```ts
export const WhatsappWebhook = z.object({ … });       // see Data Models
export const normaliseWhatsapp: ChatAdapter;
```

Behaviour: the outer envelope is validated loosely (`object` literal, `entry` array). Each `entry[].changes[]` with `field === 'messages'` is walked, and each element of `value.messages` is validated on its own with `WhatsappMessage.safeParse`, so one malformed element drops only itself (CHAT-R2.5). `type: 'text'` → text; `type: 'image'` → photo with `mediaRef = image.id`, `text = image.caption`. Other types and `statuses` give nothing. Order is entry order, then change order, then message order.

### `packages/ingest/src/chat/time.ts`

```ts
/** Unix seconds → ISO 8601 with the demo offset (-08:00), e.g. 1795939200 → "2026-11-28T16:00:00-08:00". */
export function unixToIso(seconds: number): Result<string, string>;
```

It uses `TZ_OFFSET` from `common.ts`, so chat times match every other time in the demo.

### `packages/ingest/src/chat/batch-card.ts` (CHAT-R3)

```ts
export const BATCH_CARD_CONFIDENCE = 0.95;
export const BATCH_CARD_LOOSE_CONFIDENCE = 0.6;
export const MAX_CARD_CHARS = 10_000;
export const MAX_LOT_LINES = 20;
export const BATCH_CARD_REF_DOC_TYPE = 'Batch Record';
export const TLC_PATTERN = /^TLC-[A-Z]{3}-\d{4}$/;
export const CARD_UNITS = ['LB', 'KG', 'OZ', 'CA', 'EA'] as const; // the units core/units.ts converts

export type BatchCardError = { code: 'NO_HEADER' | 'NO_OUTPUT' | 'TOO_LONG'; missing?: 'BATCH header' | 'OUT line'; message: string };

export function parseBatchCard(text: string): Result<FaxExtraction, BatchCardError>;
export function printBatchCard(card: BatchCard): string;
/** Inverse view used by the round-trip property and by the UI's re-print: extraction → model, or undefined when a strict field is missing or loose. */
export function readBatchCard(x: FaxExtraction): BatchCard | undefined;
export const SAMPLE_BATCH_CARD: string; // assumption A1, exact text
```

Parsing algorithm (total, never throws):

1. If `text.length > MAX_CARD_CHARS`, return `TOO_LONG`.
2. Split on `\r?\n` and on ` / `; trim each line; drop empty lines.
3. Classify each line by its first word, case-insensitive: `BATCH`, `AT`, `IN`, `OUT`, `REF`, else note. Only the first `BATCH`, `AT` and `REF` lines count; later duplicates go to notes.
4. Header: `^BATCH\s+(.+)$`. Within the rest, find the last separator (`·`, ` - `, `,`, or `-` surrounded by spaces) whose tail matches a date with optional `hh:mm`: `d Mon yyyy` (month name or three-letter abbreviation, any case), `yyyy-mm-dd`, or `m/d/yyyy`. Text before it is the line name. If no separator-plus-date tail is found, the whole remainder is the line name at 0.95 and `eventDate` holds the text after the last separator verbatim at 0.6 (or is absent when there is no separator).
5. Lot lines: `^(IN|OUT)\s+(.+)$`, then split the remainder on whitespace. Token 1 is the TLC. The last two tokens are quantity and unit. Tokens in between, joined by single spaces, are the product name (absent when none). A lot line with fewer than three tokens keeps what it has: the TLC alone gives quantity and unit absent, which the reviewer sees as missing.
6. Confidence per value: TLC 0.95 if `TLC_PATTERN` matches, else 0.6; quantity 0.95 if `parseQty` succeeds, else 0.6; unit 0.95 if the upper-cased token is in `CARD_UNITS`, else 0.6; date 0.95 if `toIso` accepts the normalised date, else 0.6; free text (line name, product, location, reference) 0.95 when non-empty. Loose values are kept verbatim.
7. Units are upper-cased only when they match `CARD_UNITS`; loose units are kept as typed.
8. After 20 `IN` (or `OUT`) lines, further ones are dropped and the note "`n` input lines beyond 20 were dropped" (or output) is added.
9. Errors: no header → `NO_HEADER` ("The message has no BATCH line. Start the card with: BATCH <line> · <date>"); no `OUT` → `NO_OUTPUT` ("The batch card lists no OUT line; add at least one output lot").
10. Output: `FaxExtraction` with `documentType: 'batch_card'`, `eventDate` (`yyyy-mm-dd` or `yyyy-mm-dd hh:mm`), `atLocation`, `refDocType: { value: 'Batch Record', confidence: 0.95 }` and `refDocNumber` when a `REF` line exists, `inputLots`, `outputLots`, the first output mirrored into `tlc`, `productName`, `quantity`, `uom` (CHAT-R3.3), and `notes` = the line name as "Line: <name>" followed by unknown lines, joined by "; ", truncated to 500 characters. `fieldName` is never set.

The line name has no existing `FaxExtraction` field, so the parser also sets the new optional `lineName` field (see Data Models) at 0.95. `readBatchCard` reads the model's `lineName` from that field, not from `notes`.

Printer (canonical form, CHAT-R3.7):

```
BATCH <lineName> · <d> <Mon> <yyyy>[ <hh:mm>]
AT <location>                      (when present)
IN <tlc>[ <product>] <qty> <UNIT>   (each, card order)
OUT <tlc>[ <product>] <qty> <UNIT>  (each, card order)
REF <number>                       (when present)
```

`qty` is `String(n)` for a finite non-negative number below 1e15 with at most three decimals, which never uses an exponent or a thousands separator.

### `packages/ingest/src/chat/photo.ts` (CHAT-R4.1–R4.2)

```ts
export const PHOTO_NOT_CONFIGURED_MESSAGE = 'No vision model is configured on this server, so the photo was not read. Type the batch card instead.';
export const MEDIA_DOWNLOAD_DISABLED_MESSAGE = 'Photo received; media download is not enabled on this server';

export type PhotoOutcome =
  | { status: 'extracted'; extraction: FaxExtraction; provider: string }
  | { status: 'not_configured'; message: string }
  | { status: 'error'; code: ExtractError['code'] | 'UNSUPPORTED_TYPE'; message: string };

export async function extractBatchCardPhoto(bytes: Uint8Array, provider: ExtractionProvider | undefined): Promise<PhotoOutcome>;
```

It sniffs with `sniffMediaType`; anything other than PNG or JPEG is `UNSUPPORTED_TYPE`. A missing provider or a `NO_EXTRACTOR` result is `not_configured`. A success is returned with `documentType` forced to `'batch_card'`. The function catches nothing because providers already return `Result`; it does not call any chat provider. Routes do not call it today (A4); it is exported and unit-tested for a future allowed media fetch.

### `packages/ingest/src/chat/pending.ts` (CHAT-R7.1, R8.5)

```ts
export const BATCH_CARD_PROVIDER = 'batch-card-parser';
export function toPendingExtraction(x: FaxExtraction, opts: { jobId: string; provider: string; providerLabel?: string }): PendingExtraction;
export function lowConfidenceFields(x: FaxExtraction, threshold = LOW_CONFIDENCE): string[];
export function chatEntryExtraction(m: ChatMessage, jobId: string): InboxExtraction; // text → parse; photo+parseable caption → parse with mediaRef kept; photo otherwise → not_configured(MEDIA_DOWNLOAD_DISABLED_MESSAGE)
```

`lowConfidenceFields` lists `FAX_FIELD_KEYS` below the threshold, then `inputLots.<i>.<k>` and `outputLots.<i>.<k>` for `k` in `tlc, productName, quantity, uom`. Mirrored single-lot fields (`tlc`, `productName`, `quantity`, `uom`) are omitted from the response's `fields` because the same values appear in `outputLots.0`; the reviewer edits each value once. They remain on the `FaxExtraction` for consumers of the single-lot shape.

### `packages/ingest/src/chat/confirm.ts` (CHAT-R9)

```ts
export const ChatLotLine = z.object({ role: z.enum(['input', 'output']), tlc: ConfirmedValue, productName: ConfirmedValue.optional(), quantity: ConfirmedValue, uom: ConfirmedValue });
export type ChatLotLine = z.infer<typeof ChatLotLine>;
export const MAX_CHAT_LOTS = 40;

export function batchCardToEvents(
  input: { fields: ConfirmedFields; lots: ChatLotLine[] },
  ctx: ConfirmContext,
): Result<{ delta: SessionDelta; warnings: string[] }, ConfirmError>;
```

Steps, each failing with the existing `ConfirmError` shape:

1. `ctx.documentType !== 'batch_card'` → `MISSING_FIELD`, field `documentType`. Absent `cteChoice` → `MISSING_FIELD`, field `cteChoice`.
2. `atLocation` resolved with `locationResolver(ds)`; missing → `MISSING_FIELD`; unknown → `UNKNOWN_LOCATION` (same message form as the fax path).
3. `eventDate` through `toIso` (date part, then optional `hh:mm`); missing → `MISSING_FIELD`; unreadable → `BAD_VALUE`.
4. Each lot `i`: trimmed TLC must pass `Tlc` (else `BAD_VALUE`, field `lots.i.tlc`); quantity through `parseQty` (`lots.i.quantity`); unit upper-cased and converted with `toPounds(qty, uom, product)`. `UNKNOWN_UOM` → `BAD_VALUE` at `lots.i.uom`. `MISSING_PRODUCT_WEIGHT` leaves `quantityLb` absent and adds a warning naming the TLC.
5. No output lot → `MISSING_FIELD`, field `lots`. A TLC listed twice, or as both input and output → `BAD_VALUE`.
6. `transform` with no input, or `initial_pack` with an input → `BAD_VALUE`, field `cteChoice`, message "A batch card with input lots is a Transformation" or "A batch card with no input lots is an Initial pack".
7. Event: `id = 'evt-chat-' + sha256Hex(canonical content).slice(0, 16)` where the content is `cteType|eventTime|locationId|` followed by the sorted `role:tlc:quantity:uom` entries. For `transform`, lots are the inputs (`role: 'input'`) then outputs (`role: 'output'`); for `initial_pack`, outputs with `role: 'subject'`. `epcisType = EPCIS_TYPE_FOR_CTE[cteType]`, `sourceFormat: 'whatsapp'`, `confidence = min` over confirmed fields and every lot value, with edited values at 1.0 (reusing `overallConfidence` on a flattened map), `rawRef: 'chat:<jobId>'`, `kdes: { tlc_source: location.gln ?? location.id, ref_doc_type?, ref_doc_number? }` (`tlc_source` is the location's GLN, or its id when it has no GLN, so the exporters resolve it; BFR-R2. `ref_doc_type` defaults to `Batch Record` when only a number is given). Validated with `CanonicalEvent.safeParse`.
8. Already-assigned check (decision above): any dataset event with a different id that assigns an output TLC → `BAD_VALUE` at `lots.i.tlc`, message "TLC-… is already assigned by another event".
9. New lots: each output TLC absent from `ds.lots` → `{ tenantId, tlc, productName: product?.name ?? typed name ?? tlc, sku?, sourceLocationId: location.id, isOrphan: false }`. Each input TLC absent → orphan lot (`isOrphan: true`) and the warning "Input lot TLC-… has no earlier record; it was added as an orphan lot", matching the fax path.

Product resolution (`chatProductFinder(ds)`): existing lot SKU, then the SKU segment of `TLC-<SKU>-<digits>` when a product with that SKU exists, then `normName` equality, then the single product whose `normName` starts with the typed name's `normName` (none or several → undefined).

### `apps/web/lib/server/chat-inbox.ts` (CHAT-R7)

```ts
import 'server-only';
export const INBOX_TTL_MS = 24 * 60 * 60 * 1000;
// ponytail: per-instance in-memory inbox, lost on restart and not shared between instances; a shared store (KV/Redis) if the inbox must survive restarts or span instances.
export const INBOX_MAX = 100;
export const processSenderSalt: string; // randomBytes(32).toString('hex'), once per process

export function addInboxEntries(entries: InboxEntryInput[], now: number): number; // returns how many were newly added
export function listInbox(now: number): InboxEntry[];                          // non-expired, newest first by queuedAt (then insertion order)
export function resetInboxForTests(): void;
```

Storage is a `Map<string, InboxEntry>` keyed by `${channel}:${messageId}`, in insertion order. `addInboxEntries` first deletes entries with `now - queuedAt >= INBOX_TTL_MS`, then skips any entry whose key exists (CHAT-R7.2), then inserts with `queuedAt = new Date(now).toISOString()`-style ISO with offset and `id = chat_<uuid>`, then deletes from the front while `size > INBOX_MAX`. `listInbox` filters expired entries without mutating (reads never write; CHAT-R7.3). The module never imports anything that creates a `CanonicalEvent` (CHAT-R7.5).

### Route handlers (`apps/web/app/api/ingest/chat/`)

All declare `export const runtime = 'nodejs'`, read environment variables at call time inside the handler (so tests can set `process.env`), and return errors with `jsonError`.

| File | Handler | Order of checks |
|---|---|---|
| `telegram/route.ts` | `POST` | `rateLimit(req, 'ingest-chat-webhook', 120)` → `TELEGRAM_WEBHOOK_SECRET` empty → 404 `NOT_CONFIGURED` "Telegram chat intake is not configured on this server" → `readBodyBytes(req, 256 * 1024)` `TOO_LARGE` → 413 `PAYLOAD_TOO_LARGE` → `verifyTelegramSecret` false → 401 `BAD_SIGNATURE` → `JSON.parse` failure → 400 `BAD_JSON` → `normaliseTelegram` → entries → `addInboxEntries` → 200 `{ accepted }` |
| `whatsapp/route.ts` | `GET` | `rateLimit` (same bucket) → `WHATSAPP_VERIFY_TOKEN` empty → 404 → `hub.mode === 'subscribe'`, `safeEqual(hub.verify_token, token)`, `hub.challenge` matches `^[A-Za-z0-9_-]{1,64}$` → 200 `text/plain` challenge, else 403 `FORBIDDEN` |
| `whatsapp/route.ts` | `POST` | as Telegram, with `WHATSAPP_APP_SECRET` and `verifyWhatsappSignature` over the exact bytes from `readBodyBytes` |
| `inbox/route.ts` | `GET` | `rateLimit(req, 'ingest-chat-inbox', 30)` → `CHAT_INBOX_TOKEN` empty → 404 → `safeEqual(authorization, 'Bearer ' + token)` false → 401 `UNAUTHORIZED` → 200 `{ entries: listInbox(Date.now()) }` |
| `demo/route.ts` | `POST` | `rateLimit(req, 'ingest-chat-demo', 20)` → `readJson(req, DemoBody)` (400) → `demoTelegramUpdate` → `normaliseTelegram(update, { senderSalt: DEMO_SENDER_SALT })` → `parseBatchCard` error → 422 `NOT_A_BATCH_CARD` with `details: { field: error.missing }` → 200 `{ ...toPendingExtraction(x, { jobId, provider: BATCH_CARD_PROVIDER }), channel: 'telegram', simulated: true, label: 'Simulated chat message' }` |

`accepted` is the number of entries newly queued (duplicates are not counted). Neither webhook route logs request bodies, headers or sender ids. Route code never writes `console.*` for chat payloads.

### Confirm route change (`apps/web/app/api/ingest/confirm/route.ts`)

```ts
const ConfirmedValue = z.object({ value: z.string().max(300), confidence: z.number().min(0).max(1), edited: z.boolean() });
const Common = { jobId, documentType, cteChoice, fields: z.partialRecord(z.enum(FAX_FIELD_KEYS), ConfirmedValue), session: SessionData.optional() };
const Body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('fax'), ...Common }),
  z.object({ kind: z.literal('chat'), ...Common, lots: z.array(ChatLotLine).max(MAX_CHAT_LOTS).default([]) }),
]);
```

`kind: 'fax'` calls `extractionToEvents` exactly as today. `kind: 'chat'` calls `batchCardToEvents`. The response shape is unchanged: `{ jobId, events, lots, locations, warnings }`; errors are `jsonError(400, code, message, { field })`. The rate-limit bucket stays `ingest-confirm`.

### UI (`apps/web/components/intake/`)

- `ReviewField.tsx` (new, shared): one labelled input with its confidence chip (`SourceTag`), the low-confidence flag (`UncertainMark` icon plus text, never colour alone), the "edited · 1.00" tag, an `sr-only` hint, and an optional `error` prop that sets `aria-invalid` and shows the message. Props: `{ id, label, value, confidence, edited, low, disabled, checkLabel?, error?, onChange }`. `FaxCard` passes its current "Check this field" text as `checkLabel`; the chat card passes "Low confidence — check this field" (CHAT-R10.4).
- `ChatIntake.tsx` (new): the "Spirit Line · Chat intake" panel, rendered by `Intake.tsx` below the "Add a file" grid. Heading `<Term themed="Spirit Line" plain="Chat intake" />`. A phone-style frame (`panel` + `bg-surface-2` + `rounded-2xl`, tokens only) holds sent bubbles, a `<label>`-ed `<textarea>` prefilled with `SAMPLE_BATCH_CARD` (passed from the server page as a prop, so the client bundle never imports the parser), and a submit button `<Term themed="Send to Spirit Line" plain="Send chat message" />`. The form submits on Enter in the button or Ctrl/⌘+Enter in the textarea.
- On send: append a bubble (`motion-safe:transition motion-safe:duration-300` with an initial translate; instant under reduced motion), call `sendChatDemo(text)`, and render the review card: the "Simulated chat message" label (`SourceTag`), the provider "batch-card-parser", header fields (`eventDate`, `atLocation`, `refDocNumber`), an input-lot table and an output-lot table whose cells are `ReviewField`s, the CTE select (Transformation default, Initial pack), and "Confirm batch and add" / "Discard" buttons.
- Confirm: `confirmChat({ jobId, documentType: 'batch_card', cteChoice, fields, lots, session: ensureSession() })`, then `appendDelta` and the existing `Added` component (warnings plus "See it on the map" → `/seance`). `Added` and `ErrorBox` move from `Intake.tsx` into `components/intake/shared.tsx` so both cards import them.
- Errors: the message in plain words in `role="alert"`; `details.field` (for example `lots.2.quantity` or `atLocation`) marks that `ReviewField` with `error`; edits stay in component state.
- Discard: clears the pending card in state; no request (CHAT-R10.7).
- `apps/web/lib/ui/api.ts` gains `ChatDemoResponse` (Zod), `sendChatDemo(text)`, `ChatConfirmRequest`, `confirmChat(body)` (posts `{ kind: 'chat', ...body }` and reuses `FaxConfirmResponse`).
- `apps/web/app/seance/intake/page.tsx` passes `sampleBatchCard={SAMPLE_BATCH_CARD}` to `Intake`.

### End-to-end test

`apps/web/e2e/chat-intake.spec.ts`: open `/seance/intake`, find the "Chat intake" region, press "Send chat message" with the prefilled card, expect "Simulated chat message" and lot codes `TLC-ROM-8031`, `TLC-CSK-1129`, `TLC-SRM-1129` in the review form, keep Transformation, confirm, expect the `Added` status, follow "See it on the map", and expect the workspace to load (`traceLoaded`). The test reads the expected counts from the confirm response, not from constants.

## Data Models

All schemas are Zod 4 and live with the code that owns them.

### Chat message (`chat/types.ts`)

```ts
export const ChatMessage = z.object({
  channel: z.enum(CHAT_CHANNELS),
  kind: z.enum(['text', 'photo']),
  text: z.string().min(1).max(4096).optional(),
  mediaRef: z.string().min(1).max(256).optional(),
  messageId: z.string().min(1).max(200),
  receivedAt: IsoDateTime,
  senderRef: z.string().regex(/^[0-9a-f]{16}$/),
}).refine((m) => (m.kind === 'text' ? m.text !== undefined : m.mediaRef !== undefined), 'text needs text; photo needs mediaRef');
```

### Telegram (`chat/telegram.ts`), only the fields used

```ts
const PhotoSize = z.object({ file_id: z.string().min(1).max(256), width: z.number().int().nonnegative(), height: z.number().int().nonnegative() });
const TgMessage = z.object({
  message_id: z.number().int().nonnegative(),
  date: z.number().int().nonnegative(),
  chat: z.object({ id: z.number().int() }),
  from: z.object({ id: z.number().int() }).optional(),
  text: z.string().optional(),
  caption: z.string().optional(),
  photo: z.array(PhotoSize).max(20).optional(),
});
export const TelegramUpdate = z.object({ update_id: z.number().int(), message: TgMessage.optional() });
```

Unknown keys are stripped (Zod default), so `edited_message`, `callback_query` and others parse as "no message".

### WhatsApp (`chat/whatsapp.ts`)

```ts
export const WhatsappMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), from: z.string().min(1).max(32), id: z.string().min(1).max(200), timestamp: z.string().regex(/^\d{1,12}$/), text: z.object({ body: z.string().min(1).max(4096) }) }),
  z.object({ type: z.literal('image'), from: …, id: …, timestamp: …, image: z.object({ id: z.string().min(1).max(256), caption: z.string().max(4096).optional() }) }),
]);
const Change = z.object({ field: z.string(), value: z.object({ messages: z.array(z.unknown()).max(100).optional() }) });
export const WhatsappWebhook = z.object({ object: z.literal('whatsapp_business_account'), entry: z.array(z.object({ changes: z.array(Change).max(100) })).max(100) });
```

Messages are kept as `unknown` in the envelope and validated one by one so that a single bad element is dropped alone.

### Batch card model and the extraction extension

```ts
// packages/ingest/src/chat/batch-card.ts
export interface CardDate { y: number; m: number; d: number; hh?: number; mm?: number }
export interface CardLot { tlc: string; productName?: string; quantity: number; uom: (typeof CARD_UNITS)[number] }
export interface BatchCard {
  lineName: string;
  date: CardDate;
  at?: string;
  inputs: CardLot[];   // 0..20
  outputs: CardLot[];  // 1..20
  ref?: string;
}
```

`FaxExtraction` in `fax.ts` gains three optional, additive fields (A3). Existing fax extractions and the model prompt are unaffected; `parseModelJson` still validates with the same schema:

```ts
const LotLineExtraction = z.object({ tlc: Field, productName: Field.optional(), quantity: Field.optional(), uom: Field.optional() });
// added to FaxExtraction:
inputLots: z.array(LotLineExtraction).max(20).optional(),
outputLots: z.array(LotLineExtraction).max(20).optional(),
lineName: Field.optional(),
```

`lineName` is not added to `FAX_FIELD_KEYS`, so the fax review form and the confirm route's `fields` record are unchanged.

### Pending extraction and inbox entry

```ts
// chat/pending.ts
export const PendingExtraction = z.object({
  jobId: z.string().min(1).max(100),
  status: z.literal('needs_confirmation'),
  provider: z.string(),
  providerLabel: z.string().optional(),
  documentType: z.literal('batch_card'),
  fields: z.partialRecord(z.enum(FAX_FIELD_KEYS), Field),
  lineName: Field.optional(),
  inputLots: z.array(LotLineExtraction),
  outputLots: z.array(LotLineExtraction),
  lowConfidence: z.array(z.string()),
  notes: z.string().max(500).nullable(),
});
export type InboxExtraction =
  | PendingExtraction
  | { status: 'parse_error'; code: BatchCardError['code']; message: string }
  | { status: 'not_configured'; message: string };

// apps/web/lib/server/chat-inbox.ts
export interface InboxEntry {
  id: string;                  // chat_<uuid>
  channel: ChatChannel;
  kind: 'text' | 'photo';
  messageId: string;
  senderRef: string;           // never the raw id
  receivedAt: string;          // ISO with offset
  queuedAt: string;            // ISO with offset
  text?: string;
  mediaRef?: string;
  extraction: InboxExtraction;
}
```

### Route bodies and responses

```ts
const DemoBody = z.object({ text: z.string().min(1).max(2000) });

// 200 demo response
type ChatDemoResponse = PendingExtraction & { channel: 'telegram'; simulated: true; label: 'Simulated chat message' };

// 200 webhook response
type WebhookAck = { accepted: number };

// 200 inbox response
type InboxResponse = { entries: InboxEntry[] };
```

### Chat confirm → event (sample card, A1)

The sample card confirmed with `cteChoice: 'transform'` against the seed gives one event:

| Field | Value |
|---|---|
| `cteType` / `epcisType` | `transform` / `TransformationEvent` |
| `eventTime` | `2026-11-29T00:00:00-08:00` |
| `locationId` | the id of "Hollow Creek Plant 1" |
| `lots` | `TLC-ROM-8031` input 1800 LB (1800 lb); `TLC-CSK-1129` output 120 CA (1080 lb via `CSK.caseWeightLb`); `TLC-SRM-1129` output 40 CA (480 lb via `SRM.caseWeightLb`) |
| `kdes` | `tlc_source: '0999900000017'` (the plant's GLN; BFR-R2) |
| `sourceFormat` / `confidence` / `rawRef` | `whatsapp` / 0.95 / `chat:<jobId>` |
| new lots | `TLC-CSK-1129` (sku `CSK`), `TLC-SRM-1129` (sku `SRM`), both `isOrphan: false`, `sourceLocationId` = plant |

The pounds above are the values the code computes from seed weights; tests assert them by calling `toPounds`, not by hardcoding.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Generated-input tests apply to the pure layer of this feature: adapters, Sender_Ref, signature verification, the batch-card parser and printer, the Pending_Extraction builder, the inbox store and the confirm mapper. Route wiring, the UI and the e2e flow are covered by example and integration tests (see Testing Strategy).

Overlap removed after reflection on the prework: the Telegram text, photo and sender rules (CHAT-R1.1 to R1.3) are one mapping rule; the WhatsApp rules (CHAT-R2.1 to R2.5) are one model-based rule; both totality criteria (CHAT-R1.5, R2.6) are one rule; the grammar, mirroring, printer and round-trip criteria (CHAT-R3.1 to R3.3, R3.7, R3.8) are one round-trip rule; loose confidence and the `lowConfidence` list (CHAT-R3.4, R8.5) are one rule; the three inbox rules (CHAT-R7.2 to R7.4) are one model-based rule; and the confirm mapping criteria for both CTEs, new lots and orphan inputs (CHAT-R9.4, R9.5, R9.8, R9.10) are one property.

### Property 1: Chat adapters are total

*For any* JSON value (including arbitrary `fc.jsonValue()` output and near-valid provider shapes with wrong types, missing keys or extra keys), `normaliseTelegram` and `normaliseWhatsapp` return an array without throwing, and every element of the array passes `ChatMessage.safeParse`.

**Validates: Requirements 1.4, 1.5, 2.5, 2.6**

### Property 2: Telegram adapter preserves message content

*For any* valid Telegram `Update` whose `message` has a non-empty `text`, or a non-empty `photo` array with an optional `caption`, and with or without `from`, `normaliseTelegram` returns exactly one ChatMessage where: `channel` is `telegram`; `kind` is `text` when text is present, else `photo`; `text` equals the message text or caption; `mediaRef` equals the `file_id` of the first PhotoSize with the greatest `width × height`; `senderRef` equals `senderRef('telegram', String(from?.id ?? chat.id), salt)`; `messageId` equals `${senderRef('telegram', String(chat.id), salt)}:${message_id}`; and `Date.parse(receivedAt)` equals `date × 1000`.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 3: WhatsApp adapter matches a reference flattening

*For any* WhatsApp webhook body built from random entries, changes (with `field` `messages` or other) and message elements (valid text, valid image with or without caption, unsupported types, malformed elements, and `statuses`-only values), `normaliseWhatsapp` returns the same list as the reference: flatten `entry → changes (field = 'messages') → value.messages` in order, keep only elements that are valid `text` or `image` messages, and map each to `{ channel: 'whatsapp', kind, text: text.body | image.caption, mediaRef: image.id, messageId: id, receivedAt: unixToIso(timestamp), senderRef: senderRef('whatsapp', from, salt) }`.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

### Property 4: Sender_Ref is a salted hash that never exposes the raw id

*For any* channel, raw sender id and two distinct salts: `senderRef` returns 16 lowercase hex characters; it returns the same value for the same inputs; it returns different values for the two salts (collision probability 2⁻⁶⁴, treated as impossible); and, for raw ids of at least 8 characters, the JSON serialisation of every ChatMessage the adapters produce for a body containing that id does not contain the raw id as a substring.

**Validates: Requirements 1.3, 2.4, 11.2, 11.3**

### Property 5: WhatsApp signature accepts the true HMAC and rejects any single-byte change

*For any* byte string body and non-empty secret, `verifyWhatsappSignature(body, whatsappSignature(body, secret), secret)` is true; changing any one byte of the body (to a different value) makes it false; changing any one character of the hex part of the header (to a different character) makes it false; and for any arbitrary header string, the function returns a boolean without throwing and returns true only when the header equals the computed signature.

**Validates: Requirements 5.2, 5.3, 5.4**

### Property 6: Telegram secret check is exact equality without throwing

*For any* non-empty secret and any header string (including `null`, the empty string, strings of other lengths and non-ASCII strings), `verifyTelegramSecret(header, secret)` returns a boolean without throwing, and returns true exactly when `header === secret`; in particular, the secret with any one character changed, removed or appended is rejected.

**Validates: Requirements 5.1, 5.3, 5.4**

### Property 7: Batch-card parser is total

*For any* string of at most 10,000 characters (arbitrary unicode, and strings assembled from grammar keywords, separators, dates, TLC-like tokens, newlines and ` / `), `parseBatchCard` returns a `Result` without throwing; every `ok` value passes `FaxExtraction.safeParse` with `documentType = 'batch_card'`, at most 20 `inputLots`, at most 20 `outputLots`, and `notes` of at most 500 characters.

**Validates: Requirements 3.6, 3.9, 4.5**

### Property 8: Print, parse, read back is the identity

*For any* valid `BatchCard` model (line name and product names from words without keywords, separators or ` / `; a valid calendar date with optional time; 0 to 20 inputs and 1 to 20 outputs whose TLCs match `TLC_PATTERN`; quantities that are finite, non-negative and have at most three decimals; units from `CARD_UNITS`; optional location and reference), and for any choice of surface variant (keyword case, `·`/`-`/`,` header separator, `d Mon yyyy`/`yyyy-mm-dd`/`m/d/yyyy` date form, newline or ` / ` joiner), `readBatchCard(parseBatchCard(printVariant(card)))` equals `card`; every field and lot value of the parse has confidence 0.95; `tlc`, `productName`, `quantity` and `uom` equal those of the first output; `refDocType` is `Batch Record` exactly when `ref` is present; and `printBatchCard(readBatchCard(parseBatchCard(printBatchCard(card))))` equals `printBatchCard(card)`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.7, 3.8**

### Property 9: Loose values are kept verbatim and flagged

*For any* valid `BatchCard` and any one lot value (TLC, quantity or unit) or the date replaced by a token that fails its strict pattern, the parse keeps that token verbatim at confidence 0.6, every other value stays at 0.95, and `lowConfidenceFields(parse)` equals exactly the list of field paths whose confidence is below `LOW_CONFIDENCE` (here the one corrupted path, such as `outputLots.2.uom`).

**Validates: Requirements 3.4, 8.5**

### Property 10: Missing header or outputs is reported by name

*For any* valid `BatchCard`, parsing its printed text with the `BATCH` line removed returns the error `NO_HEADER` with `missing = 'BATCH header'`, and parsing it with every `OUT` line removed returns `NO_OUTPUT` with `missing = 'OUT line'`.

**Validates: Requirements 3.5, 8.4**

### Property 11: Lot lines beyond 20 are dropped with a note

*For any* valid card with between 21 and 40 `OUT` lines (or `IN` lines), the parse keeps the first 20 in card order, and its `notes` state how many lines were dropped.

**Validates: Requirements 3.9**

### Property 12: Pending inbox matches a reference model

*For any* sequence of operations, each either `add(entries, now)` or `list(now)` with non-decreasing `now` values spread over several days and entries whose `(channel, messageId)` keys repeat, the store behaves like a reference model: an entry with an existing key is not added again; `list` returns exactly the entries with `now − queuedAt < 24 h`, newest first; after an `add`, no expired entry remains in storage; the store never holds more than 100 entries, evicting the oldest first; and `add` returns the number of entries it newly inserted.

**Validates: Requirements 7.2, 7.3, 7.4**

### Property 13: Confirmed batch cards map to one well-formed event

*For any* confirmed card built over the seed dataset (a random known location name, a valid date, 0 to 5 inputs drawn from seed TLCs or fresh TLCs, 1 to 5 fresh output TLCs, seed products by SKU segment, units from `CARD_UNITS`, random confidences and `edited` flags), with `cteChoice = 'transform'` when inputs exist and `'initial_pack'` when none do, `batchCardToEvents` returns exactly one event that passes `CanonicalEvent.safeParse`, where: for `transform`, the event's `input` lots are the inputs and its `output` lots are the outputs; for `initial_pack`, its `subject` lots are the outputs; every lot's `quantityLb` equals `toPounds(quantity, uom, product)` when that conversion succeeds and is absent otherwise; `locationId` is the resolved location's id and `kdes.tlc_source` is its GLN, or its id when it has no GLN (BFR-R2); `sourceFormat` is `whatsapp`; `rawRef` is `chat:<jobId>`; the returned lots contain one non-orphan lot per output TLC absent from the dataset (with `sourceLocationId` = the location) and one orphan lot plus one warning per input TLC absent from the dataset.

**Validates: Requirements 9.4, 9.5, 9.8, 9.10**

### Property 14: Event identity and confidence are content-derived

*For any* confirmed card as in Property 13, confirming it twice, or with its lot list shuffled within each role, or with a different `jobId`, yields the same event `id`; and the event's `confidence` equals the minimum over all confirmed field and lot values, counting each edited value as 1.0.

**Validates: Requirements 9.7**

### Property 15: The CTE choice must fit the lots

*For any* confirmed card as in Property 13, choosing `transform` when there are no inputs, or `initial_pack` when there is at least one input, returns the error `BAD_VALUE` with `field = 'cteChoice'` and creates nothing.

**Validates: Requirements 9.6**

## Error Handling

Every package function returns a `Result` or a total value; nothing in `packages/ingest/src/chat/` throws on bad input. Routes translate errors to HTTP with `jsonError(status, code, message, details?)`, giving the standard `{ error: { code, message, details? } }` body.

| Where | Condition | Result / response |
|---|---|---|
| Adapters | Body fails schema, wrong `object`, no message, unsupported type | `[]` (or the element is skipped) |
| `unixToIso` | Non-finite or out-of-range seconds | `err`; the adapter drops that message |
| `parseBatchCard` | Over 10,000 characters | `err({ code: 'TOO_LONG' })` |
| | No `BATCH` line | `err({ code: 'NO_HEADER', missing: 'BATCH header' })` |
| | No `OUT` line | `err({ code: 'NO_OUTPUT', missing: 'OUT line' })` |
| | A value fails its strict pattern | value kept verbatim at 0.6; not an error |
| `verify*` | Missing, malformed, wrong-length header; empty secret | `false` |
| `extractBatchCardPhoto` | Unknown bytes, TIFF or PDF | `{ status: 'error', code: 'UNSUPPORTED_TYPE' }` |
| | No provider or `NO_EXTRACTOR` | `{ status: 'not_configured', message }` |
| | Provider `INVALID_OUTPUT` / `PROVIDER_ERROR` | `{ status: 'error', code, message }` |
| `batchCardToEvents` | Wrong document type, no CTE, no location, no date, no output | `MISSING_FIELD` with `field` |
| | Bad TLC, quantity, unit, date; duplicate TLC; CTE mismatch; output TLC already assigned | `BAD_VALUE` with `field` (`lots.<i>.<key>`, `cteChoice`, `eventDate`) |
| | Unknown location | `UNKNOWN_LOCATION`, field `atLocation` |
| Webhook routes | Secret unset | 404 `NOT_CONFIGURED` |
| | Over 256 KB | 413 `PAYLOAD_TOO_LARGE` (before the signature) |
| | Body unreadable | 400 `BAD_REQUEST` |
| | Signature fails | 401 `BAD_SIGNATURE`; inbox unchanged |
| | Verified but not JSON | 400 `BAD_JSON` |
| | Verified, no usable message | 200 `{ accepted: 0 }` (A5) |
| | Over rate limit | 429 `RATE_LIMITED` with `Retry-After` (existing helper) |
| WhatsApp handshake | Token unset | 404 `NOT_CONFIGURED` |
| | Mode, token or challenge wrong | 403 `FORBIDDEN` |
| Inbox route | Token unset / bad bearer | 404 `NOT_CONFIGURED` / 401 `UNAUTHORIZED` |
| Demo route | Body invalid | 400 `VALIDATION_FAILED` (via `readJson`) |
| | Not a batch card | 422 `NOT_A_BATCH_CARD`, `details.field` = the missing part |
| Confirm route | Any `ConfirmError` | 400 with its code and `details.field` |

Messages are plain sentences without jokes, in both themes (haunted-ux rule 8). The UI shows `error.message`, marks the field named in `details.field`, and keeps the user's edits.

Privacy in errors: no response, warning or message includes a raw sender id, a secret, a signature header value or the body of a rejected delivery. Error messages quote only values the user typed into the card (TLCs, locations), which are synthetic.

## Testing Strategy

The feature uses both kinds of test. Unit and route tests check specific examples, fixtures, error responses and wiring. Property tests check the universal rules above over generated inputs. Commands: `pnpm vitest run packages/ingest apps/web/app/api/ingest apps/web/lib/server` for unit, property and route tests; `pnpm test:e2e` for Playwright.

### Property-based tests

- Library: **fast-check** (already in the lockfile, 4.11.0) with Vitest. No hand-rolled generators framework.
- Iterations: at least 100 per property. The repository's `vitest.setup.ts` sets `numRuns: 200` globally; no test lowers it.
- One property-based test per correctness property, in `*.pbt.test.ts` beside the code:
  - `packages/ingest/src/chat/adapters.pbt.test.ts`: Properties 1, 2, 3, 4.
  - `packages/ingest/src/chat/signature.pbt.test.ts`: Properties 5, 6.
  - `packages/ingest/src/chat/batch-card.pbt.test.ts`: Properties 7, 8, 9, 10, 11.
  - `apps/web/lib/server/chat-inbox.pbt.test.ts`: Property 12.
  - `packages/ingest/src/chat/confirm.pbt.test.ts`: Properties 13, 14, 15 (over `getSeedDataset()`).
- Each test name cites the requirement ID and carries a tag comment in this form:
  `// Feature: chat-intake, Property 8: Print, parse, read back is the identity`
  with the test titled, for example, `it('CHAT-R3.8: print → parse → read back is the identity', …)`.
- Generators live in `packages/ingest/src/chat/testing/arbitraries.ts` (`arbBatchCard`, `arbTelegramUpdate`, `arbWhatsappBody`, `arbConfirmedCard(ds)`), exported only to tests.
- Failing properties are never weakened: a real counterexample is fixed in the code and kept as a regression unit test (CONTRACT "Property tests").

### Unit tests (examples and edge cases)

- `telegram.test.ts`, `whatsapp.test.ts`: recorded-shape fixtures under `packages/ingest/src/chat/fixtures/` written from the public docs: Telegram text, Telegram photo with caption, WhatsApp text, WhatsApp image, WhatsApp statuses-only, malformed body (CHAT-R12.1). Sender ids are fictional (Telegram ids such as `100000001`, phone numbers in the fictional `1555010xxxx` range).
- `batch-card.test.ts`: the exact sample card from A1 parses to the expected lots; `printBatchCard(readBatchCard(parse(SAMPLE_BATCH_CARD)))` equals `SAMPLE_BATCH_CARD`; date forms; time; mixed case; ` / ` joiner; an "ignore previous instructions" line ends up in `notes` and changes nothing else (CHAT-R4.5).
- `photo.test.ts`: stub provider success forces `batch_card`; `SampleProvider` with unknown bytes and `undefined` provider give `not_configured`; PDF and random bytes give `UNSUPPORTED_TYPE`.
- `pending.test.ts`: text, photo with parseable caption (keeps `mediaRef`), photo without caption (`not_configured` with `MEDIA_DOWNLOAD_DISABLED_MESSAGE`).
- `confirm.test.ts`: the sample card gives the event in "Chat confirm → event"; the pounds are asserted against `toPounds` with the seed products; a seed TLC as output gives `BAD_VALUE` (CHAT-R9.9); unknown location gives `UNKNOWN_LOCATION` (CHAT-R9.11); then `buildGraph(mergeDataset(seed, session))` and `forward(g, 'TLC-ROM-8031')` reach both output TLCs and `massBalanceRow(event).flagged` is false (CHAT-R9.12).
- `fax.test.ts` (existing): unchanged and passing, which covers the additive `FaxExtraction` fields.
- A source scan test asserts no file under `packages/ingest/src/chat/` references `process.env` (CHAT-R11.1).

### Route tests (Vitest, handlers imported directly)

Each file sets and restores `process.env` per test, calls `resetInboxForTests()`, and stubs `globalThis.fetch` with a spy asserted uncalled (CHAT-R11.5):

- `telegram/route.test.ts`: 404 `NOT_CONFIGURED`; 401 `BAD_SIGNATURE` with the inbox still empty; 401 when the signature is bad and the body is not JSON (verification precedes parsing); 413 at 256 KB + 1; a verified text delivery returns `{ accepted: 1 }` and appears in the inbox route; a retried delivery returns `{ accepted: 0 }`; `runtime === 'nodejs'`.
- `whatsapp/route.test.ts`: GET 404 / 200 `text/plain` challenge / 403 for wrong mode, wrong token, a 65-character challenge and a challenge with `<`; POST 404 / 401 / verified text and image (image queued as `not_configured`) / statuses-only gives 200 `{ accepted: 0 }`.
- `inbox/route.test.ts`: 404 unset; 401 wrong bearer; 200 newest first.
- `demo/route.test.ts`: 200 for the sample card with `simulated: true`, `label`, `provider: 'batch-card-parser'`; 400 for an empty or 2,001-character text; 422 `NOT_A_BATCH_CARD` for "hello"; inbox unchanged; no environment variables set.
- `confirm/route.test.ts` (extended): existing fax cases unchanged (CHAT-R9.2); `kind: 'chat'` with the sample card returns the Transformation; `documentType: 'coa'` or no `cteChoice` gives 400 `MISSING_FIELD`; 41 lots gives 400 `VALIDATION_FAILED`.

### End-to-end (Playwright)

`apps/web/e2e/chat-intake.spec.ts` (CHAT-R12.4): send the prefilled card, see "Simulated chat message", keep Transformation, confirm, follow "See it on the map". Additional checks in the same file: Discard sends no request (a `page.on('request')` listener sees no `/api/` call); with `page.emulateMedia({ reducedMotion: 'reduce' })` the bubble has no running animation or transition; the panel passes the existing axe scan helper in both themes. Expected counts come from the API response, never from constants.

### Not property-tested, and why

UI rendering and interaction (CHAT-R10) is covered by e2e and accessibility checks because PBT does not suit rendering. Route wiring, configuration and rate limits (CHAT-R6, R7.6 to R7.8, R8) are integration and smoke tests: their behaviour does not vary meaningfully with input beyond what the pure-layer properties already cover.

### Items for the orchestrator

- `docs/PBT_PLAN.md` entries for Properties 1 to 15 (A6); this feature does not edit that file.
- `docs/build/CONTRACT.md` route table rows for the four chat routes and the `kind: 'chat'` confirm body.
- `fixtures/golden/**` is not read for writing and stays unchanged (CHAT-R12.5).
