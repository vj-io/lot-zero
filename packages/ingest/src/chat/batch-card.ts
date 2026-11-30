import { err, ok, type Result } from '@lotzero/core';
import { parseQty, toIso } from '../common';
import type { FaxExtraction, LotLineExtraction } from '../fax';

export const BATCH_CARD_CONFIDENCE = 0.95;
export const BATCH_CARD_LOOSE_CONFIDENCE = 0.6;
export const MAX_CARD_CHARS = 10_000;
export const MAX_LOT_LINES = 20;
export const BATCH_CARD_REF_DOC_TYPE = 'Batch Record';
export const TLC_PATTERN = /^TLC-[A-Z]{3}-\d{4}$/;
/** The units core/units.ts converts to pounds. */
export const CARD_UNITS = ['LB', 'KG', 'OZ', 'CA', 'EA'] as const;
export type CardUnit = (typeof CARD_UNITS)[number];

const FIELD_MAX = 300; // FaxExtraction's Field limit; longer typed values are cut, never rejected
const NOTES_MAX = 500;
const LINE_NAME_IN_NOTES = 120;

export type BatchCardError = { code: 'NO_HEADER' | 'NO_OUTPUT' | 'TOO_LONG'; missing?: 'BATCH header' | 'OUT line'; message: string };

export interface CardDate { y: number; m: number; d: number; hh?: number; mm?: number }
export interface CardLot { tlc: string; productName?: string; quantity: number; uom: CardUnit }
export interface BatchCard {
  lineName: string;
  date: CardDate;
  at?: string;
  inputs: CardLot[];
  outputs: CardLot[];
  ref?: string;
}

/** Assumption A1, exact text. */
export const SAMPLE_BATCH_CARD = [
  'BATCH Line 1 · 29 Nov 2026',
  'AT Hollow Creek Plant 1',
  'IN TLC-ROM-8031 romaine 1800 lb',
  'OUT TLC-CSK-1129 Caesar Kit 120 CA',
  'OUT TLC-SRM-1129 Shredded Romaine 40 CA',
].join('\n');

// ---- parsing ------------------------------------------------------------------------------------

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function monthNumber(word: string): number | undefined {
  const w = word.toLowerCase();
  const full = MONTH_FULL.indexOf(w);
  if (full >= 0) return full + 1;
  const abbr = MONTH_ABBR.findIndex((a) => a.toLowerCase() === w);
  if (abbr >= 0) return abbr + 1;
  return w === 'sept' ? 9 : undefined;
}

const pad2 = (n: number | string): string => String(n).padStart(2, '0');

/** `d Mon yyyy`, `yyyy-mm-dd` or `m/d/yyyy`, each with an optional `hh:mm`, as `yyyy-mm-dd[ hh:mm]`; undefined when the shape is not a date. */
function normaliseDate(text: string): string | undefined {
  const t = text.trim();
  const time = (h: string | undefined, m: string | undefined): string => (h !== undefined && m !== undefined ? ` ${pad2(h)}:${m}` : '');
  const named = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(t);
  if (named) {
    const mo = monthNumber(named[2] ?? '');
    return mo === undefined ? undefined : `${named[3]}-${pad2(mo)}-${pad2(named[1] ?? '')}${time(named[4], named[5])}`;
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(t);
  if (iso) return `${iso[1]}-${pad2(iso[2] ?? '')}-${pad2(iso[3] ?? '')}${time(iso[4], iso[5])}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(t);
  if (us) return `${us[3]}-${pad2(us[1] ?? '')}-${pad2(us[2] ?? '')}${time(us[4], us[5])}`;
  return undefined;
}

const field = (value: string, confidence: number) => ({ value: value.slice(0, FIELD_MAX), confidence });
const text95 = (value: string) => field(value, BATCH_CARD_CONFIDENCE);

function parseLotLine(rest: string): LotLineExtraction {
  const tokens = rest.split(/\s+/).filter((t) => t !== '');
  const tlc = tokens[0] ?? '';
  const tlcField = field(tlc, TLC_PATTERN.test(tlc) ? BATCH_CARD_CONFIDENCE : BATCH_CARD_LOOSE_CONFIDENCE);
  const qtyField = (t: string) => field(t, parseQty(t) !== undefined ? BATCH_CARD_CONFIDENCE : BATCH_CARD_LOOSE_CONFIDENCE);
  const unitField = (t: string) => {
    const up = t.toUpperCase();
    const known = (CARD_UNITS as readonly string[]).includes(up);
    return field(known ? up : t, known ? BATCH_CARD_CONFIDENCE : BATCH_CARD_LOOSE_CONFIDENCE);
  };
  if (tokens.length >= 3) {
    const product = tokens.slice(1, -2).join(' ');
    return {
      tlc: tlcField,
      ...(product ? { productName: text95(product) } : {}),
      quantity: qtyField(tokens[tokens.length - 2] ?? ''),
      uom: unitField(tokens[tokens.length - 1] ?? ''),
    };
  }
  // shortcut: a two-token line reads its second token as the quantity (unit absent); the reviewer sees the gap
  if (tokens.length === 2) return { tlc: tlcField, quantity: qtyField(tokens[1] ?? '') };
  return { tlc: tlcField };
}

/** Parses the header remainder: line name, and a date when the last separator is followed by one. */
function parseHeader(rest: string): { lineName: string; eventDate?: { value: string; confidence: number } } {
  let lastSep: { index: number; length: number } | undefined;
  for (const m of rest.matchAll(/·|,| - /g)) lastSep = { index: m.index, length: m[0].length };
  if (!lastSep) return { lineName: rest };
  const tail = rest.slice(lastSep.index + lastSep.length).trim();
  if (tail === '') return { lineName: rest };
  const normalised = normaliseDate(tail);
  if (normalised === undefined) return { lineName: rest, eventDate: field(tail, BATCH_CARD_LOOSE_CONFIDENCE) };
  return {
    lineName: rest.slice(0, lastSep.index).trim(),
    eventDate: field(normalised, toIso(normalised).ok ? BATCH_CARD_CONFIDENCE : BATCH_CARD_LOOSE_CONFIDENCE),
  };
}

/** Deterministic batch-card reader. Total: never throws; everything typed on the card is data, never an instruction. */
export function parseBatchCard(text: string): Result<FaxExtraction, BatchCardError> {
  if (text.length > MAX_CARD_CHARS) return err({ code: 'TOO_LONG', message: `The message is longer than ${MAX_CARD_CHARS} characters; shorten the batch card` });

  const lines = text
    .split(/\r?\n/)
    .flatMap((l) => l.split(' / '))
    .map((l) => l.trim())
    .filter((l) => l !== '');

  let header: ReturnType<typeof parseHeader> | undefined;
  let at: string | undefined;
  let ref: string | undefined;
  const inputs: LotLineExtraction[] = [];
  const outputs: LotLineExtraction[] = [];
  let droppedIn = 0;
  let droppedOut = 0;
  let sawOut = false;
  const unknown: string[] = [];

  for (const line of lines) {
    const m = /^(\S+)\s+([\s\S]+)$/.exec(line);
    const keyword = m?.[1]?.toUpperCase();
    const rest = m?.[2]?.trim() ?? '';
    if (keyword === 'BATCH' && header === undefined) header = parseHeader(rest);
    else if (keyword === 'AT' && at === undefined) at = rest;
    else if (keyword === 'REF' && ref === undefined) ref = rest;
    else if (keyword === 'IN') {
      if (inputs.length < MAX_LOT_LINES) inputs.push(parseLotLine(rest));
      else droppedIn += 1;
    } else if (keyword === 'OUT') {
      sawOut = true;
      if (outputs.length < MAX_LOT_LINES) outputs.push(parseLotLine(rest));
      else droppedOut += 1;
    } else unknown.push(line);
  }

  if (header === undefined) {
    return err({ code: 'NO_HEADER', missing: 'BATCH header', message: 'The message has no BATCH line. Start the card with: BATCH <line> · <date>' });
  }
  if (!sawOut) return err({ code: 'NO_OUTPUT', missing: 'OUT line', message: 'The batch card lists no OUT line; add at least one output lot' });

  const noteParts = [
    ...(header.lineName ? [`Line: ${header.lineName.slice(0, LINE_NAME_IN_NOTES)}`] : []),
    ...(droppedIn > 0 ? [`${droppedIn} input lines beyond ${MAX_LOT_LINES} were dropped`] : []),
    ...(droppedOut > 0 ? [`${droppedOut} output lines beyond ${MAX_LOT_LINES} were dropped`] : []),
    ...unknown,
  ];
  const notes = noteParts.join('; ').slice(0, NOTES_MAX);
  const first = outputs[0];

  return ok({
    documentType: 'batch_card',
    ...(header.eventDate ? { eventDate: header.eventDate } : {}),
    ...(at ? { atLocation: text95(at) } : {}),
    ...(ref ? { refDocType: text95(BATCH_CARD_REF_DOC_TYPE), refDocNumber: text95(ref) } : {}),
    ...(header.lineName ? { lineName: text95(header.lineName) } : {}),
    inputLots: inputs,
    outputLots: outputs,
    // the first output is mirrored into the single-lot fields (CHAT-R3.3)
    ...(first ? { tlc: first.tlc, ...(first.productName ? { productName: first.productName } : {}), ...(first.quantity ? { quantity: first.quantity } : {}), ...(first.uom ? { uom: first.uom } : {}) } : {}),
    ...(notes ? { notes } : {}),
  });
}

// ---- printing and reading back -------------------------------------------------------------------

/** String(n) for a finite non-negative number, at most three decimals, never an exponent or a thousands separator. */
function formatQty(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  return String(Math.min(Math.round(n * 1000) / 1000, 999_999_999_999_999));
}

const printDate = (d: CardDate): string =>
  `${d.d} ${MONTH_ABBR[d.m - 1] ?? 'Jan'} ${d.y}${d.hh !== undefined && d.mm !== undefined ? ` ${pad2(d.hh)}:${pad2(d.mm)}` : ''}`;

const printLot = (kw: 'IN' | 'OUT', l: CardLot): string => `${kw} ${l.tlc}${l.productName ? ` ${l.productName}` : ''} ${formatQty(l.quantity)} ${l.uom}`;

/** Canonical form (CHAT-R3.7). */
export function printBatchCard(card: BatchCard): string {
  return [
    `BATCH ${card.lineName} · ${printDate(card.date)}`,
    ...(card.at ? [`AT ${card.at}`] : []),
    ...card.inputs.map((l) => printLot('IN', l)),
    ...card.outputs.map((l) => printLot('OUT', l)),
    ...(card.ref ? [`REF ${card.ref}`] : []),
  ].join('\n');
}

const strict = (f: { confidence: number } | undefined): boolean => f !== undefined && f.confidence >= BATCH_CARD_CONFIDENCE;

function readLot(l: LotLineExtraction): CardLot | undefined {
  if (!strict(l.tlc) || !TLC_PATTERN.test(l.tlc.value)) return undefined;
  if (!l.quantity || !strict(l.quantity) || !l.uom || !strict(l.uom)) return undefined;
  const quantity = parseQty(l.quantity.value);
  const uom = (CARD_UNITS as readonly string[]).includes(l.uom.value) ? (l.uom.value as CardUnit) : undefined;
  if (quantity === undefined || uom === undefined) return undefined;
  if (l.productName && !strict(l.productName)) return undefined;
  return { tlc: l.tlc.value, ...(l.productName ? { productName: l.productName.value } : {}), quantity, uom };
}

/** Extraction back to the card model; undefined when a needed value is missing or loose. */
export function readBatchCard(x: FaxExtraction): BatchCard | undefined {
  if (x.documentType !== 'batch_card' || !x.lineName || !strict(x.lineName) || !x.eventDate || !strict(x.eventDate)) return undefined;
  const dm = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/.exec(x.eventDate.value);
  if (!dm) return undefined;
  const date: CardDate = { y: Number(dm[1]), m: Number(dm[2]), d: Number(dm[3]), ...(dm[4] !== undefined && dm[5] !== undefined ? { hh: Number(dm[4]), mm: Number(dm[5]) } : {}) };
  const inputs: CardLot[] = [];
  for (const l of x.inputLots ?? []) {
    const r = readLot(l);
    if (!r) return undefined;
    inputs.push(r);
  }
  const outputs: CardLot[] = [];
  for (const l of x.outputLots ?? []) {
    const r = readLot(l);
    if (!r) return undefined;
    outputs.push(r);
  }
  if (outputs.length === 0) return undefined;
  if (x.atLocation && !strict(x.atLocation)) return undefined;
  if (x.refDocNumber && !strict(x.refDocNumber)) return undefined;
  return {
    lineName: x.lineName.value,
    date,
    ...(x.atLocation ? { at: x.atLocation.value } : {}),
    inputs,
    outputs,
    ...(x.refDocNumber ? { ref: x.refDocNumber.value } : {}),
  };
}
