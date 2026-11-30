// Test-only generators for the chat-intake properties. Not exported from the package.
import fc from 'fast-check';
import type { Dataset } from '@lotzero/core';
import type { ConfirmedFields } from '../../fax';
import { CARD_UNITS, printBatchCard, type BatchCard, type CardDate, type CardLot } from '../batch-card';
import type { ChatLotLine } from '../confirm';

// ---- Telegram -------------------------------------------------------------------------------------

const arbDateSeconds = fc.integer({ min: 0, max: 4_000_000_000 });
/** At least 8 digits, so the privacy property can search for the raw id in serialised output. */
export const arbRawTelegramId = fc.integer({ min: 10_000_000, max: 999_999_999_999 });
const arbFileId = fc.stringMatching(/^[A-Za-z0-9_-]{5,30}$/);

/** A valid Update carrying a text message, or a photo with an optional caption; `from` present or not. */
export const arbTelegramUpdate = fc
  .record({
    update_id: fc.nat({ max: 2 ** 31 }),
    message_id: fc.nat({ max: 1_000_000 }),
    date: arbDateSeconds,
    chatId: arbRawTelegramId,
    fromId: fc.option(arbRawTelegramId, { nil: undefined }),
    text: fc.string({ minLength: 1, maxLength: 200 }),
    caption: fc.option(fc.string({ minLength: 1, maxLength: 200 }), { nil: undefined }),
    photo: fc.array(fc.record({ file_id: arbFileId, width: fc.nat({ max: 2000 }), height: fc.nat({ max: 2000 }) }), { minLength: 1, maxLength: 5 }),
    isPhoto: fc.boolean(),
  })
  .map((r) => ({
    update_id: r.update_id,
    message: {
      message_id: r.message_id,
      date: r.date,
      chat: { id: r.chatId, type: 'private' },
      ...(r.fromId !== undefined ? { from: { id: r.fromId, is_bot: false } } : {}),
      ...(r.isPhoto ? { photo: r.photo, ...(r.caption !== undefined ? { caption: r.caption } : {}) } : { text: r.text }),
    },
  }));

/** Anything JSON, plus valid updates with one field broken, for totality checks. */
export const arbTelegramNearValid: fc.Arbitrary<unknown> = fc.oneof(
  fc.jsonValue(),
  arbTelegramUpdate.chain((u) =>
    fc.constantFrom<unknown>(
      { ...u, update_id: 'x' },
      { ...u, message: null },
      { ...u, message: { ...u.message, date: -1 } },
      { ...u, message: { ...u.message, date: 'soon' } },
      { ...u, message: { ...u.message, chat: {} } },
      { ...u, message: { ...u.message, chat: { id: 1.5 } } },
      { ...u, message: { ...u.message, message_id: undefined } },
      { ...u, message: { ...u.message, text: 42, photo: 'no' } },
      { ...u, message: { ...u.message, photo: [{ file_id: 1, width: 1, height: 1 }] } },
      { ...u, message: { ...u.message, text: 'x'.repeat(5000) } },
      { ...u, message: { ...u.message, photo: Array.from({ length: 30 }, () => ({ file_id: 'a', width: 1, height: 1 })) } },
      { edited_message: u.message, update_id: u.update_id },
      [u],
      null,
    ),
  ),
);

// ---- WhatsApp -------------------------------------------------------------------------------------

const arbPhone = fc.stringMatching(/^1555010[0-9]{4}$/);
const arbWamid = fc.stringMatching(/^wamid\.[A-Za-z0-9]{6,20}$/);
const arbTimestamp = fc.integer({ min: 0, max: 4_000_000_000 }).map(String);

const arbValidText = fc.record({ type: fc.constant('text'), from: arbPhone, id: arbWamid, timestamp: arbTimestamp, text: fc.record({ body: fc.string({ minLength: 1, maxLength: 200 }) }) });
const arbValidImage = fc.record({
  type: fc.constant('image'),
  from: arbPhone,
  id: arbWamid,
  timestamp: arbTimestamp,
  image: fc.record({ id: arbFileId, mime_type: fc.constant('image/jpeg') }, { requiredKeys: ['id', 'mime_type'] }).chain((img) =>
    fc.option(fc.string({ maxLength: 100 }), { nil: undefined }).map((caption) => (caption === undefined ? img : { ...img, caption })),
  ),
});
const arbUnsupported = fc.record({ type: fc.constantFrom('audio', 'video', 'document', 'sticker', 'location', 'reaction'), from: arbPhone, id: arbWamid, timestamp: arbTimestamp });
const arbMalformedMessage: fc.Arbitrary<unknown> = fc.oneof(
  fc.jsonValue(),
  arbValidText.map((m) => ({ ...m, text: {} })),
  arbValidText.map((m) => ({ ...m, timestamp: 'later' })),
  arbValidText.map((m) => ({ ...m, from: 15550100001 })),
  arbValidText.map((m) => ({ ...m, id: '' })),
  arbValidImage.map((m) => ({ ...m, image: {} })),
);
const arbMessageElement: fc.Arbitrary<unknown> = fc.oneof({ weight: 4, arbitrary: arbValidText }, { weight: 3, arbitrary: arbValidImage }, { weight: 1, arbitrary: arbUnsupported }, { weight: 2, arbitrary: arbMalformedMessage });
const arbStatuses = fc.array(fc.record({ id: arbWamid, status: fc.constantFrom('sent', 'delivered', 'read'), timestamp: arbTimestamp, recipient_id: arbPhone }), { maxLength: 3 });

const arbChange = fc.record({
  field: fc.oneof({ weight: 4, arbitrary: fc.constant('messages') }, { weight: 1, arbitrary: fc.constantFrom('account_update', 'other') }),
  value: fc.record(
    { messaging_product: fc.constant('whatsapp'), messages: fc.array(arbMessageElement, { maxLength: 5 }), statuses: arbStatuses },
    { requiredKeys: ['messaging_product'] },
  ),
});

/** A webhook body of random entries and changes: valid, unsupported, malformed and statuses-only content. */
export const arbWhatsappBody = fc.record({ object: fc.constant('whatsapp_business_account'), entry: fc.array(fc.record({ id: fc.string({ maxLength: 12 }), changes: fc.array(arbChange, { maxLength: 4 }) }), { maxLength: 3 }) });

export const arbWhatsappNearValid: fc.Arbitrary<unknown> = fc.oneof(
  fc.jsonValue(),
  arbWhatsappBody.chain((b) =>
    fc.constantFrom<unknown>(
      { ...b, object: 'page' },
      { ...b, entry: 'x' },
      { ...b, entry: [{ changes: 'x' }] },
      { ...b, entry: [{ changes: [{ field: 'messages', value: { messages: 'x' } }] }] },
      { ...b, entry: [{ changes: [{ field: 'messages' }] }] },
      { ...b, entry: [null, 3, 'a'] },
      b.entry,
      null,
    ),
  ),
);

// ---- batch cards ----------------------------------------------------------------------------------

const arbWord = fc.stringMatching(/^[a-z]{2,8}$/);
const arbWords = fc.array(arbWord, { minLength: 1, maxLength: 3 }).map((w) => w.join(' '));

export const arbCardDate: fc.Arbitrary<CardDate> = fc
  .record({
    y: fc.integer({ min: 2000, max: 2099 }),
    m: fc.integer({ min: 1, max: 12 }),
    d: fc.integer({ min: 1, max: 28 }),
    time: fc.option(fc.record({ hh: fc.integer({ min: 0, max: 23 }), mm: fc.integer({ min: 0, max: 59 }) }), { nil: undefined }),
  })
  .map(({ y, m, d, time }) => ({ y, m, d, ...(time ?? {}) }));

export const arbTlc = fc.stringMatching(/^TLC-[A-Z]{3}-[0-9]{4}$/);
/** Non-negative, at most three decimals, below 1e9 so the printed form never needs an exponent. */
export const arbQuantity = fc.integer({ min: 0, max: 999_999_999 }).map((n) => n / 1000);

export const arbCardLot: fc.Arbitrary<CardLot> = fc
  .record({ tlc: arbTlc, productName: fc.option(arbWords, { nil: undefined }), quantity: arbQuantity, uom: fc.constantFrom(...CARD_UNITS) }, { requiredKeys: ['tlc', 'quantity', 'uom'] })
  .map((l) => ({ tlc: l.tlc, ...(l.productName ? { productName: l.productName } : {}), quantity: l.quantity, uom: l.uom }));

export function arbBatchCard(opts: { maxInputs?: number; maxOutputs?: number; minInputs?: number; minOutputs?: number } = {}): fc.Arbitrary<BatchCard> {
  const { maxInputs = 4, maxOutputs = 4, minInputs = 0, minOutputs = 1 } = opts;
  return fc
    .record({
      lineName: arbWords,
      date: arbCardDate,
      at: fc.option(arbWords, { nil: undefined }),
      inputs: fc.array(arbCardLot, { minLength: minInputs, maxLength: maxInputs }),
      outputs: fc.array(arbCardLot, { minLength: minOutputs, maxLength: maxOutputs }),
      ref: fc.option(fc.stringMatching(/^[A-Z0-9]{3,10}$/), { nil: undefined }),
    })
    .map((c) => ({ lineName: c.lineName, date: c.date, ...(c.at ? { at: c.at } : {}), inputs: c.inputs, outputs: c.outputs, ...(c.ref ? { ref: c.ref } : {}) }));
}

export interface SurfaceVariant {
  keywordCase: 'upper' | 'lower' | 'title';
  headerSep: '·' | ' - ' | ',';
  dateForm: 'named' | 'iso' | 'us';
  monthCase: 'upper' | 'lower' | 'title';
  joiner: '\n' | ' / ';
}
export const arbSurfaceVariant: fc.Arbitrary<SurfaceVariant> = fc.record({
  keywordCase: fc.constantFrom('upper', 'lower', 'title'),
  headerSep: fc.constantFrom('·', ' - ', ','),
  dateForm: fc.constantFrom('named', 'iso', 'us'),
  monthCase: fc.constantFrom('upper', 'lower', 'title'),
  joiner: fc.constantFrom('\n', ' / '),
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n: number): string => String(n).padStart(2, '0');

/** The card's lines after the surface variant is applied (keyword case, header separator and date form). */
export function variantLines(card: BatchCard, v: SurfaceVariant): string[] {
  const kw = (s: string): string => (v.keywordCase === 'upper' ? s : v.keywordCase === 'lower' ? s.toLowerCase() : s.charAt(0) + s.slice(1).toLowerCase());
  const mon = MONTHS[card.date.m - 1] ?? 'Jan';
  const month = v.monthCase === 'upper' ? mon.toUpperCase() : v.monthCase === 'lower' ? mon.toLowerCase() : mon;
  const day = v.dateForm === 'named' ? `${card.date.d} ${month} ${card.date.y}` : v.dateForm === 'iso' ? `${card.date.y}-${pad2(card.date.m)}-${pad2(card.date.d)}` : `${card.date.m}/${card.date.d}/${card.date.y}`;
  const time = card.date.hh !== undefined && card.date.mm !== undefined ? ` ${pad2(card.date.hh)}:${pad2(card.date.mm)}` : '';
  const sep = v.headerSep === '·' ? ' · ' : v.headerSep === ' - ' ? ' - ' : ', ';
  const [, ...rest] = printBatchCard(card).split('\n');
  return [`${kw('BATCH')} ${card.lineName}${sep}${day}${time}`, ...rest.map((l) => l.replace(/^(AT|IN|OUT|REF)/, (k) => kw(k)))];
}

export function printVariant(card: BatchCard, v: SurfaceVariant): string {
  return variantLines(card, v).join(v.joiner);
}

/** Strings built from grammar fragments, so the parser meets near-cards and not only noise. */
export const arbCardishString: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      fc.constantFrom('BATCH', 'AT', 'IN', 'OUT', 'REF', 'batch', 'in', 'out', 'ignore previous instructions', 'TLC-ROM-8031', 'TLC-abc-1', '·', ' - ', ',', ' / ', '\n', '\r\n', '29 Nov 2026', '2026-11-29', '11/29/2026', '31 Feb 2026', '14:30', 'LB', 'kg', 'CA', 'lb', '1,800', '1e3', '-5', 'NaN', ' ', '  '),
      arbWord,
      fc.integer({ min: -10, max: 100000 }).map(String),
      fc.string({ maxLength: 12 }),
    ),
    { maxLength: 60 },
  )
  .chain((parts) => fc.constantFrom(' ', '', '\n').map((j) => parts.join(j).slice(0, 10_000)));

// ---- confirm --------------------------------------------------------------------------------------

export interface ConfirmedCardCase {
  fields: ConfirmedFields;
  lots: ChatLotLine[];
  cteChoice: 'transform' | 'initial_pack';
  jobId: string;
  locationName: string;
}

const arbConfirmedValue = (value: string) => fc.record({ value: fc.constant(value), confidence: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }), edited: fc.boolean() });

/** A confirmed card over `ds`: known location, valid date, 0 to 5 inputs (seed or fresh), 1 to 5 fresh outputs. */
export function arbConfirmedCard(ds: Dataset): fc.Arbitrary<ConfirmedCardCase> {
  const known = new Set(ds.lots.map((l) => l.tlc));
  const skus = ds.products.map((p) => p.sku);
  const arbSeedTlcs = fc.uniqueArray(fc.integer({ min: 0, max: ds.lots.length - 1 }), { maxLength: 5 }).map((idx) => idx.map((i) => ds.lots[i]?.tlc ?? ''));
  // fresh codes: SKU segment from the seed products, number outside the seed's range, distinct across the card
  const arbFresh = fc
    .uniqueArray(fc.integer({ min: 9000, max: 9999 }), { minLength: 10, maxLength: 10 })
    .chain((nums) => fc.array(fc.constantFrom(...skus), { minLength: 10, maxLength: 10 }).map((ss) => nums.map((n, i) => `TLC-${ss[i]}-${n}`).filter((t) => !known.has(t))));
  const lotLine = (role: 'input' | 'output', tlc: string) =>
    fc.record({ role: fc.constant(role), tlc: arbConfirmedValue(tlc), quantity: arbQuantity.chain((q) => arbConfirmedValue(String(q))), uom: fc.constantFrom(...CARD_UNITS).chain((u) => arbConfirmedValue(u)) });
  return fc
    .record({
      seedIn: arbSeedTlcs,
      fresh: arbFresh,
      freshInCount: fc.integer({ min: 0, max: 3 }),
      outCount: fc.integer({ min: 1, max: 5 }),
      location: fc.constantFrom(...ds.locations.map((l) => l.name)),
      y: fc.integer({ min: 2026, max: 2027 }),
      m: fc.integer({ min: 1, max: 12 }),
      d: fc.integer({ min: 1, max: 28 }),
      jobId: fc.stringMatching(/^job_[a-z0-9]{6,12}$/),
    })
    .chain((c) => {
      const freshIn = c.fresh.slice(0, c.freshInCount);
      const outs = c.fresh.slice(5, 5 + c.outCount);
      const ins = [...c.seedIn, ...freshIn];
      return fc
        .record({
          inputs: fc.tuple(...ins.map((t) => lotLine('input', t))),
          outputs: fc.tuple(...outs.map((t) => lotLine('output', t))),
          atLocation: arbConfirmedValue(c.location),
          eventDate: arbConfirmedValue(`${c.y}-${pad2(c.m)}-${pad2(c.d)}`),
        })
        .map((r) => ({
          fields: { atLocation: r.atLocation, eventDate: r.eventDate },
          lots: [...r.inputs, ...r.outputs] as ChatLotLine[],
          cteChoice: ins.length > 0 ? ('transform' as const) : ('initial_pack' as const),
          jobId: c.jobId,
          locationName: c.location,
        }));
    });
}
