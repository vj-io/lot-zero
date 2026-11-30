// X12 997 Functional Acknowledgment: build, serialize, parse. Requirements: .kiro/specs/edi-997-ack/requirements.md (ACK-R1..R8).
import { err, ok, type Result } from '@lotzero/core';
import { delimiterProblem, detectDelimiters, ISA_LENGTH, isaFields } from './delimiters';
import { parseEnvelope } from './envelope';
import { MAX_SEGMENTS } from './limits';
import { tokenize } from './tokenize';
import type { Delimiters, ParseError, Segment, SerializeError, X12Warning } from './types';

// ---------------------------------------------------------------------------------------------------------------
// Types

/** AK501 transaction set acknowledgment code. The builder uses A, E and R; the parser accepts all 004010 codes. */
export type Ak5Status = 'A' | 'E' | 'M' | 'R' | 'W' | 'X';
/** AK901 functional group acknowledgment code. The builder uses A, E, P and R. */
export type Ak9Status = 'A' | 'E' | 'M' | 'P' | 'R' | 'W' | 'X';
const AK5_STATUS: readonly string[] = ['A', 'E', 'M', 'R', 'W', 'X'];
const AK9_STATUS: readonly string[] = ['A', 'E', 'M', 'P', 'R', 'W', 'X'];

/** AK4 */
export interface AckElementNote {
  /** AK401, 1-based element position in the segment */
  position: number;
  /** AK402, data element reference number */
  elementRef?: string;
  /** AK403: 1 mandatory element missing, 7 invalid code value, … */
  code: string;
  /** AK404, copy of the bad element */
  badValue?: string;
}

/** AK3 plus its AK4s */
export interface AckSegmentNote {
  /** AK301 */
  segmentId: string;
  /** AK302, position in the transaction set (ST = 1) */
  position: number;
  /** AK303 */
  loopId?: string;
  /** AK304: 3 required segment missing, 8 segment has data element errors, … */
  code?: string;
  elements: AckElementNote[];
}

/** AK2 … AK5 for one received transaction set */
export interface SetAck {
  /** AK201 = received ST01 */
  setId: string;
  /** AK202 = received ST02 */
  controlNumber: string;
  notes: AckSegmentNote[];
  /** AK501 */
  status: Ak5Status;
  /** AK502..AK506 */
  codes: string[];
}

/** One 997 transaction set (ST … SE) acknowledging one received functional group */
export interface GroupAck {
  /** ST02 of this 997 set */
  controlNumber: string;
  /** AK101 = received GS01 */
  functionalId: string;
  /** AK102 = received GS06 */
  groupControlNumber: string;
  sets: SetAck[];
  /** AK901 */
  status: Ak9Status;
  /** AK902, sets included according to the received GE01 */
  included: number;
  /** AK903 */
  received: number;
  /** AK904 */
  accepted: number;
  /** AK905..AK909 */
  codes: string[];
}

export interface Ack997 {
  delimiters: Delimiters;
  interchange: {
    /** ISA05 */
    senderQualifier: string;
    /** ISA06, trimmed */
    senderId: string;
    /** ISA07 */
    receiverQualifier: string;
    /** ISA08, trimmed */
    receiverId: string;
    /** ISA09, YYMMDD */
    date: string;
    /** ISA10, HHMM */
    time: string;
    /** ISA11: standards id (U) or, from 00402 on, the repetition separator */
    standardsId: string;
    /** ISA12 */
    version: string;
    /** ISA13, nine digits */
    controlNumber: string;
    /** ISA15, T or P */
    usage: string;
  };
  group: {
    /** GS02 */
    senderId: string;
    /** GS03 */
    receiverId: string;
    /** GS04, CCYYMMDD */
    date: string;
    /** GS05, HHMM */
    time: string;
    /** GS06 */
    controlNumber: string;
    /** GS08 */
    version: string;
  };
  acks: GroupAck[];
  /** segments `parse997` did not map; always empty from `build997` */
  unknownSegments: { index: number; raw: string }[];
}

export interface ReceivedSet {
  stIndex: number;
  /** last segment ordinal of the set: its SE, or the segment before whatever interrupted it */
  lastIndex: number;
  /** ST01 */
  setId: string;
  /** ST02 */
  controlNumber: string;
  se?: { index: number; count: string; control: string };
}

export interface ReceivedGroup {
  gsIndex: number;
  lastIndex: number;
  /** GS01 */
  functionalId: string;
  /** GS02 */
  senderId: string;
  /** GS03 */
  receiverId: string;
  /** GS06 */
  controlNumber: string;
  /** GS08 */
  version: string;
  ge?: { index: number; count: string; control: string };
  sets: ReceivedSet[];
}

/** The envelope headers of a received interchange (ACK-R1). Segment ordinals match `tokenize`. */
export interface ReceivedInterchange {
  delimiters: Delimiters;
  senderQualifier: string;
  senderId: string;
  receiverQualifier: string;
  receiverId: string;
  standardsId: string;
  version: string;
  controlNumber: string;
  usage: string;
  groups: ReceivedGroup[];
  /** the scan stopped at MAX_SEGMENTS */
  truncated: boolean;
}

/** What parsing the received file produced: `parseX12`'s result, optionally with extra warnings (e.g. from `asnToEvents`). */
export type AckOutcome = Result<{ readonly warnings: readonly X12Warning[] }, ParseError>;

export interface Ack997Options {
  /** ISA13 of the 997, nine digits */
  interchangeControlNumber: string;
  /** GS06 of the 997, 1-9 digits */
  groupControlNumber: string;
  /** ST02 of the first 997 set, 4-9 digits; later sets (one per received group) increment at the same width */
  setControlNumber: string;
  /** CCYYMMDD */
  date: string;
  /** HHMM */
  time: string;
}

export interface Ack997Error {
  code: 'INVALID_OPTION' | 'NOTHING_TO_ACKNOWLEDGE' | 'MISSING_ENVELOPE_FIELD';
  field: string;
  message: string;
}

// ---------------------------------------------------------------------------------------------------------------
// ACK-R1: read the received envelope

/**
 * Read the ISA, GS/GE and ST/SE headers of an interchange without mapping its body. Tolerates an unbalanced
 * envelope; fails only when the ISA itself is unreadable. Never throws.
 */
export function readReceived(input: string): Result<ReceivedInterchange, ParseError> {
  const text = input.replace(/^[\s]+/, '');
  const dr = detectDelimiters(text);
  if (!dr.ok) return dr;
  const d = dr.value;
  const f = isaFields(text);
  const at = (i: number) => f[i] ?? '';
  const groups: ReceivedGroup[] = [];
  let g: ReceivedGroup | undefined;
  let s: ReceivedSet | undefined;
  let truncated = false;
  let index = 0;

  // the same splitting as tokenize, one segment at a time, so the cap bounds the work
  for (let start = 0; start <= text.length; ) {
    let end = text.indexOf(d.segment, start);
    if (end === -1) end = text.length;
    const raw = text.slice(start, end).replace(/^\s+/, '');
    start = end + 1;
    if (!raw) continue;
    if (index >= MAX_SEGMENTS) {
      truncated = true;
      break;
    }
    const i = index++;
    const cut = raw.indexOf(d.element);
    const id = (cut === -1 ? raw : raw.slice(0, cut)).trim();
    const el = () => raw.split(d.element).slice(1);
    let done = false;
    switch (id) {
      case 'GS': {
        const e = el();
        s = undefined;
        g = { gsIndex: i, lastIndex: i, functionalId: (e[0] ?? '').trim(), senderId: (e[1] ?? '').trim(), receiverId: (e[2] ?? '').trim(), controlNumber: (e[5] ?? '').trim(), version: (e[7] ?? '').trim(), sets: [] };
        groups.push(g);
        break;
      }
      case 'ST': {
        const e = el();
        s = undefined;
        if (g) {
          s = { stIndex: i, lastIndex: i, setId: (e[0] ?? '').trim(), controlNumber: (e[1] ?? '').trim() };
          g.sets.push(s);
        }
        break;
      }
      case 'SE':
        if (s) {
          const e = el();
          s.se = { index: i, count: e[0] ?? '', control: e[1] ?? '' };
          s.lastIndex = i;
          s = undefined;
        }
        break;
      case 'GE':
        s = undefined;
        if (g) {
          const e = el();
          g.ge = { index: i, count: e[0] ?? '', control: e[1] ?? '' };
          g.lastIndex = i;
          g = undefined;
        }
        break;
      case 'IEA':
      case 'ISA':
        if (i > 0) {
          s = undefined;
          g = undefined;
          done = true; // IEA ends the interchange; a second ISA is not read (parseX12 rejects it)
        }
        break;
    }
    if (done) break;
    if (s) s.lastIndex = i;
    if (g) g.lastIndex = i;
  }

  return ok({
    delimiters: d,
    senderQualifier: at(4),
    senderId: at(5).trim(),
    receiverQualifier: at(6),
    receiverId: at(7).trim(),
    standardsId: at(10),
    version: at(11),
    controlNumber: at(12),
    usage: at(14),
    groups,
    truncated,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// ACK-R2..R5: build

const SUPPORTED_SETS = new Set(['856', '850']);
/** Data element reference numbers for the elements `parse856` / `parse850` can blame (AK402). */
const ELEMENT_REF: Record<string, Record<number, string>> = {
  HL: { 1: '628', 2: '734', 3: '735' },
  SN1: { 2: '382', 3: '355' },
  BEG: { 3: '324' },
  PO1: { 2: '330', 3: '355' },
};
/** Errors whose position is already covered by an AK5 code, or that are not about a segment. */
const NO_NOTE = new Set<ParseError['code']>(['UNKNOWN_TRANSACTION_SET', 'UNBALANCED_ENVELOPE', 'ISA_TOO_SHORT', 'BAD_DELIMITERS']);
const SEGMENT_ID = /^[A-Z][A-Z0-9]{1,2}$/;
const MAX_CODES = 5;
const MAX_COUNT = 999_999;

const countMatches = (got: string, want: number) => got.trim() !== '' && Number(got) === want;
const within = (i: number | undefined, from: number, to: number) => i !== undefined && i >= from && i <= to;

function noteFor(e: ParseError, set: ReceivedSet): AckSegmentNote[] {
  if (NO_NOTE.has(e.code)) return [];
  const position = e.segmentIndex - set.stIndex + 1;
  if (e.missingSegmentId !== undefined && SEGMENT_ID.test(e.missingSegmentId))
    return [{ segmentId: e.missingSegmentId, position, code: '3', elements: [] }];
  const id = e.segmentId ?? '';
  if (!SEGMENT_ID.test(id)) return [];
  if (e.element) {
    const ref = ELEMENT_REF[id]?.[e.element.position];
    const el: AckElementNote = { position: e.element.position, code: e.element.reason === 'missing' ? '1' : '7' };
    if (ref !== undefined) el.elementRef = ref;
    return [{ segmentId: id, position, code: '8', elements: [el] }];
  }
  return [{ segmentId: id, position, elements: [] }];
}

/**
 * Acknowledge a received interchange (ACK-R2). Pure: control numbers, date and time come from `opts`.
 * One 997 set per received group; one AK2/AK5 per received set. Never throws.
 */
export function build997(doc: ReceivedInterchange, outcome: AckOutcome, opts: Ack997Options): Result<Ack997, Ack997Error> {
  const bad = (code: Ack997Error['code'], field: string, message: string) => err<Ack997Error>({ code, field, message });
  if (!/^\d{9}$/.test(opts.interchangeControlNumber)) return bad('INVALID_OPTION', 'interchangeControlNumber', 'must be nine digits');
  if (!/^\d{1,9}$/.test(opts.groupControlNumber)) return bad('INVALID_OPTION', 'groupControlNumber', 'must be 1-9 digits');
  if (!/^\d{4,9}$/.test(opts.setControlNumber)) return bad('INVALID_OPTION', 'setControlNumber', 'must be 4-9 digits');
  if (!/^\d{8}$/.test(opts.date)) return bad('INVALID_OPTION', 'date', 'must be CCYYMMDD');
  if (!/^\d{4}$/.test(opts.time)) return bad('INVALID_OPTION', 'time', 'must be HHMM');
  const [first] = doc.groups;
  if (!first) return bad('NOTHING_TO_ACKNOWLEDGE', 'groups', 'The interchange has no GS functional group to acknowledge');
  for (const [i, g] of doc.groups.entries()) {
    if (!g.functionalId) return bad('MISSING_ENVELOPE_FIELD', `groups[${i}].functionalId`, `GS01 is empty in the group at segment ${g.gsIndex}`);
    if (!g.controlNumber) return bad('MISSING_ENVELOPE_FIELD', `groups[${i}].controlNumber`, `GS06 is empty in the group at segment ${g.gsIndex}`);
    for (const [j, s] of g.sets.entries())
      if (!s.setId || !s.controlNumber)
        return bad('MISSING_ENVELOPE_FIELD', `groups[${i}].sets[${j}]`, `ST${s.setId ? '02' : '01'} is empty in the set at segment ${s.stIndex}; AK2 cannot name it`);
  }
  const width = opts.setControlNumber.length;
  const base = Number(opts.setControlNumber);
  const stNumbers = doc.groups.map((_, k) => String(base + k).padStart(width, '0'));
  if (stNumbers.some((n) => n.length > 9)) return bad('INVALID_OPTION', 'setControlNumber', 'too large for one 997 set per received group');

  const failure = outcome.ok ? undefined : outcome.error;
  const warnings = outcome.ok ? outcome.value.warnings : [];
  const allSets = doc.groups.flatMap((g) => g.sets);
  const mapped = allSets[0]; // parseX12 maps the first set; warnings without a segment index belong to it
  const blamed = failure && allSets.find((s) => within(failure.segmentIndex, s.stIndex, s.lastIndex));
  // warnings outside every group (ISA..GS, IEA) count against every group
  const outside = warnings.some((w) => w.segmentIndex !== undefined && !doc.groups.some((g) => within(w.segmentIndex, g.gsIndex, g.lastIndex)));

  const acks = doc.groups.map((g, k): GroupAck => {
    const sets = g.sets.map((set): SetAck => {
      const mine = warnings.filter((w) => within(w.segmentIndex, set.stIndex, set.lastIndex) || (w.segmentIndex === undefined && set === mapped));
      const codes: string[] = [];
      if (!SUPPORTED_SETS.has(set.setId)) codes.push('1');
      if (!set.se) codes.push('2');
      else {
        if (set.se.control.trim() !== set.controlNumber) codes.push('3');
        if (!countMatches(set.se.count, set.se.index - set.stIndex + 1)) codes.push('4');
      }
      const notes = failure && set === blamed ? noteFor(failure, set) : [];
      if (notes.length) codes.push('5');
      // NO_GLN and BAD_DATE are only emitted when asnToEvents produced no event at all, so nothing of the set was taken in (BFC-R4 · EDI-R1.1)
      const takenIn = (w: { code: string }) => w.code !== 'NO_GLN' && w.code !== 'BAD_DATE';
      const status: Ak5Status = failure || mine.some((w) => w.code === 'EXTRA_TRANSACTION_SET' || !takenIn(w)) ? 'R' : mine.length || codes.length ? 'E' : 'A';
      return { setId: set.setId, controlNumber: set.controlNumber, notes, status, codes: codes.slice(0, MAX_CODES) };
    });

    const codes: string[] = [];
    if (!g.ge) codes.push('3');
    else {
      if (g.ge.control.trim() !== g.controlNumber) codes.push('4');
      if (!countMatches(g.ge.count, g.sets.length)) codes.push('5');
    }
    const geCount = g.ge?.count.trim() ?? '';
    const included = /^\d{1,6}$/.test(geCount) ? Number(geCount) : Math.min(g.sets.length, MAX_COUNT);
    const received = sets.length;
    const accepted = sets.filter((s) => s.status === 'A' || s.status === 'E').length;
    const inGroupOnly = warnings.some((w) => within(w.segmentIndex, g.gsIndex, g.lastIndex) && !g.sets.some((s) => within(w.segmentIndex, s.stIndex, s.lastIndex)));
    const status: Ak9Status =
      accepted === 0 ? 'R' : accepted < received ? 'P' : sets.some((s) => s.status === 'E') || codes.length || inGroupOnly || outside ? 'E' : 'A';
    return {
      controlNumber: stNumbers[k] ?? opts.setControlNumber,
      functionalId: g.functionalId,
      groupControlNumber: g.controlNumber,
      sets,
      status,
      included,
      received,
      accepted,
      codes,
    };
  });

  return ok({
    delimiters: { ...doc.delimiters },
    interchange: {
      senderQualifier: doc.receiverQualifier,
      senderId: doc.receiverId,
      receiverQualifier: doc.senderQualifier,
      receiverId: doc.senderId,
      date: opts.date.slice(2),
      time: opts.time,
      standardsId: doc.standardsId,
      version: doc.version,
      controlNumber: opts.interchangeControlNumber,
      usage: doc.usage,
    },
    group: {
      senderId: first.receiverId,
      receiverId: first.senderId,
      date: opts.date,
      time: opts.time,
      controlNumber: opts.groupControlNumber,
      version: first.version || '004010',
    },
    acks,
    unknownSegments: [],
  });
}

// ---------------------------------------------------------------------------------------------------------------
// ACK-R6: serialize

/** Serialize a 997 with a 106-character ISA and recomputed SE01, GE01 and IEA01. Colliding values are refused. Never throws. */
export function serialize997(ack: Ack997): Result<string, SerializeError> {
  const bad = (code: SerializeError['code'], field: string, message: string) => err<SerializeError>({ code, field, message });
  const d = ack.delimiters;
  const problem = delimiterProblem(d);
  if (problem) return bad('BAD_DELIMITERS', 'delimiters', problem);
  const { interchange: ic, group: gp } = ack;

  // formats
  const fmt: [string, string, RegExp, string][] = [
    ['interchange.senderQualifier', ic.senderQualifier, /^.{2}$/s, 'two characters'],
    ['interchange.receiverQualifier', ic.receiverQualifier, /^.{2}$/s, 'two characters'],
    ['interchange.date', ic.date, /^\d{6}$/, 'YYMMDD'],
    ['interchange.time', ic.time, /^\d{4}$/, 'HHMM'],
    ['interchange.standardsId', ic.standardsId, /^.$/s, 'one character'],
    ['interchange.version', ic.version, /^.{5}$/s, 'five characters'],
    ['interchange.controlNumber', ic.controlNumber, /^\d{9}$/, 'nine digits'],
    ['interchange.usage', ic.usage, /^.$/s, 'one character'],
    ['group.date', gp.date, /^\d{8}$/, 'CCYYMMDD'],
    ['group.time', gp.time, /^\d{4}$/, 'HHMM'],
    ['group.controlNumber', gp.controlNumber, /^\d{1,9}$/, '1-9 digits'],
    ['group.version', gp.version, /^.+$/s, 'non-empty'],
  ];
  for (const [field, value, re, what] of fmt) if (!re.test(value)) return bad('INVALID_FIELD', field, `must be ${what}`);
  const pad = (s: string) => (s.length > 15 || s !== s.trim() ? undefined : s.padEnd(15));
  const sender = pad(ic.senderId);
  const receiver = pad(ic.receiverId);
  if (sender === undefined) return bad('INVALID_FIELD', 'interchange.senderId', 'must be at most 15 characters with no edge spaces');
  if (receiver === undefined) return bad('INVALID_FIELD', 'interchange.receiverId', 'must be at most 15 characters with no edge spaces');
  if (ack.acks.length === 0) return bad('INVALID_FIELD', 'acks', 'a 997 needs at least one acknowledgment set');

  // every value: required ones non-empty, all free of active delimiters and line breaks
  const values: [string, string, boolean][] = []; // field, value, may be empty
  const v = (field: string, value: string | undefined, mayBeEmpty = false) => {
    if (value !== undefined) values.push([field, value, mayBeEmpty]);
  };
  const count = (field: string, n: number, min: number) => (Number.isSafeInteger(n) && n >= min && n <= MAX_COUNT ? undefined : bad('INVALID_FIELD', field, `must be an integer from ${min} to ${MAX_COUNT}`));
  v('interchange.senderQualifier', ic.senderQualifier, true);
  v('interchange.receiverQualifier', ic.receiverQualifier, true);
  v('interchange.senderId', ic.senderId, true);
  v('interchange.receiverId', ic.receiverId, true);
  v('interchange.usage', ic.usage);
  v('interchange.version', ic.version);
  v('group.senderId', gp.senderId, true);
  v('group.receiverId', gp.receiverId, true);
  v('group.version', gp.version);
  for (const [i, a] of ack.acks.entries()) {
    const f = `acks[${i}]`;
    if (!/^\d{4,9}$/.test(a.controlNumber)) return bad('INVALID_FIELD', `${f}.controlNumber`, 'must be 4-9 digits');
    if (!AK9_STATUS.includes(a.status)) return bad('INVALID_FIELD', `${f}.status`, `"${a.status}" is not an AK901 code`);
    if (a.codes.length > MAX_CODES) return bad('INVALID_FIELD', `${f}.codes`, `at most ${MAX_CODES} AK9 error codes`);
    const c = count(`${f}.included`, a.included, 0) ?? count(`${f}.received`, a.received, 0) ?? count(`${f}.accepted`, a.accepted, 0);
    if (c) return c;
    v(`${f}.functionalId`, a.functionalId);
    v(`${f}.groupControlNumber`, a.groupControlNumber);
    a.codes.forEach((x, k) => v(`${f}.codes[${k}]`, x));
    for (const [j, s] of a.sets.entries()) {
      const fs = `${f}.sets[${j}]`;
      if (!AK5_STATUS.includes(s.status)) return bad('INVALID_FIELD', `${fs}.status`, `"${s.status}" is not an AK501 code`);
      if (s.codes.length > MAX_CODES) return bad('INVALID_FIELD', `${fs}.codes`, `at most ${MAX_CODES} AK5 error codes`);
      v(`${fs}.setId`, s.setId);
      v(`${fs}.controlNumber`, s.controlNumber);
      s.codes.forEach((x, k) => v(`${fs}.codes[${k}]`, x));
      for (const [k, n] of s.notes.entries()) {
        const fn = `${fs}.notes[${k}]`;
        const c2 = count(`${fn}.position`, n.position, 1);
        if (c2) return c2;
        v(`${fn}.segmentId`, n.segmentId);
        v(`${fn}.loopId`, n.loopId);
        v(`${fn}.code`, n.code);
        for (const [m, e] of n.elements.entries()) {
          const fe = `${fn}.elements[${m}]`;
          const c3 = count(`${fe}.position`, e.position, 1);
          if (c3) return c3;
          v(`${fe}.elementRef`, e.elementRef);
          v(`${fe}.code`, e.code);
          v(`${fe}.badValue`, e.badValue);
        }
      }
    }
  }
  const active = [d.element, d.component, d.segment];
  for (const [field, value, mayBeEmpty] of values) {
    if (value === '' && !mayBeEmpty) return bad('INVALID_FIELD', field, 'empty string; leave the field undefined instead');
    const hit = active.find((c) => value.includes(c)) ?? (/[\r\n]/.test(value) ? 'a line break' : undefined);
    if (hit !== undefined) return bad('DELIMITER_COLLISION', field, `value contains the active delimiter ${JSON.stringify(hit)}`);
  }
  // ISA11 may legitimately be the repetition separator, but never the element or segment delimiter
  if ([d.element, d.segment, '\r', '\n'].includes(ic.standardsId)) return bad('DELIMITER_COLLISION', 'interchange.standardsId', 'ISA11 cannot be the element or segment delimiter');

  const seg = (...els: (string | undefined)[]) => {
    const a = [...els];
    while (a.length && (a[a.length - 1] === undefined || a[a.length - 1] === '')) a.pop();
    return a.map((x) => x ?? '').join(d.element) + d.segment;
  };
  const isa =
    ['ISA', '00', ' '.repeat(10), '00', ' '.repeat(10), ic.senderQualifier, sender, ic.receiverQualifier, receiver, ic.date, ic.time, ic.standardsId, ic.version, ic.controlNumber, '0', ic.usage, d.component].join(d.element) +
    d.segment;
  if (isa.length !== ISA_LENGTH) return bad('INVALID_FIELD', 'ISA', `internal: ISA is ${isa.length} characters`);

  const out: string[] = [isa, seg('GS', 'FA', gp.senderId, gp.receiverId, gp.date, gp.time, gp.controlNumber, 'X', gp.version)];
  for (const a of ack.acks) {
    const body = [seg('ST', '997', a.controlNumber), seg('AK1', a.functionalId, a.groupControlNumber)];
    for (const s of a.sets) {
      body.push(seg('AK2', s.setId, s.controlNumber));
      for (const n of s.notes) {
        body.push(seg('AK3', n.segmentId, String(n.position), n.loopId, n.code));
        for (const e of n.elements) body.push(seg('AK4', String(e.position), e.elementRef, e.code, e.badValue));
      }
      body.push(seg('AK5', s.status, ...s.codes));
    }
    body.push(seg('AK9', a.status, String(a.included), String(a.received), String(a.accepted), ...a.codes));
    body.push(seg('SE', String(body.length + 1), a.controlNumber));
    out.push(...body);
  }
  out.push(seg('GE', String(ack.acks.length), gp.controlNumber), seg('IEA', '1', ic.controlNumber));
  return ok(out.join('\n') + '\n');
}

// ---------------------------------------------------------------------------------------------------------------
// ACK-R7: parse

/** Parse a 997 interchange. Unknown or out-of-place segments are preserved and warned about. Never throws. */
export function parse997(input: string): Result<{ ack: Ack997; warnings: X12Warning[] }, ParseError> {
  const text = input.replace(/^[\s]+/, '');
  const dr = detectDelimiters(text);
  if (!dr.ok) return dr;
  const d = dr.value;
  let terminators = 0;
  for (let i = text.indexOf(d.segment); i !== -1; i = text.indexOf(d.segment, i + 1))
    if (++terminators > MAX_SEGMENTS)
      return err({ code: 'TOO_LARGE', segmentIndex: MAX_SEGMENTS, message: `The interchange has more than ${MAX_SEGMENTS.toLocaleString('en-US')} segments` });
  const segs = tokenize(text, d);
  const env = parseEnvelope(segs);
  if (!env.ok) return env;
  const warnings: X12Warning[] = [...env.value.warnings];
  const unknownSegments: Ack997['unknownSegments'] = [];
  const unknown = (s: Segment, why = 'preserved, not mapped') => {
    unknownSegments.push({ index: s.index, raw: s.raw });
    warnings.push({ code: 'UNKNOWN_SEGMENT', segmentIndex: s.index, message: `Unrecognised ${s.id} segment ${why}` });
  };
  const fail = (s: Segment, message: string, note: Pick<ParseError, 'element' | 'missingSegmentId'> = {}, code: ParseError['code'] = 'MISSING_REQUIRED_SEGMENT') =>
    err<ParseError>({ code, segmentIndex: s.index, segmentId: s.id, message, ...note });
  const el = (s: Segment, n: number) => s.el[n - 1] ?? '';
  const int = (v: string) => (/^\d{1,9}$/.test(v) ? Number(v) : undefined);
  const opt = (v: string) => (v === '' ? undefined : v);

  const gss = segs.filter((s) => s.id === 'GS' && s.index < (segs.find((x) => x.id === 'IEA')?.index ?? Infinity));
  const [gs, ...moreGs] = gss;
  if (!gs) return fail(env.value.isa, 'A 997 needs a GS functional group', { missingSegmentId: 'GS' });
  if (el(gs, 1) !== 'FA') return fail(gs, `GS01 is "${el(gs, 1)}"; a 997 group uses FA`, { element: { position: 1, reason: 'invalid' } }, 'UNKNOWN_TRANSACTION_SET');
  for (const g of moreGs) warnings.push({ code: 'UNKNOWN_SEGMENT', segmentIndex: g.index, message: 'Only the first functional group header is read; its sets are still acknowledged' });
  for (const s of env.value.stray) if (s.id !== 'GS' && s.id !== 'GE') unknown(s, 'outside a transaction set');

  const acks: GroupAck[] = [];
  for (const tx of env.value.transactions) {
    if (el(tx.st, 1) !== '997')
      return fail(tx.st, `Transaction set "${el(tx.st, 1)}" is not a 997`, { element: { position: 1, reason: 'invalid' } }, 'UNKNOWN_TRANSACTION_SET');
    let ak1: { functionalId: string; groupControlNumber: string } | undefined;
    let summary: Omit<GroupAck, 'controlNumber' | 'functionalId' | 'groupControlNumber' | 'sets'> | undefined;
    const sets: SetAck[] = [];
    let set: SetAck | undefined;
    let note: AckSegmentNote | undefined;
    for (const s of tx.body) {
      if (summary) {
        unknown(s, 'after AK9, preserved, not mapped');
        continue;
      }
      switch (s.id) {
        case 'AK1':
          if (ak1 || sets.length || set) {
            unknown(s, 'out of place, preserved, not mapped');
            break;
          }
          if (!el(s, 1) || !el(s, 2)) return fail(s, 'AK1 needs a functional identifier code and a group control number', { element: { position: el(s, 1) ? 2 : 1, reason: 'missing' } });
          ak1 = { functionalId: el(s, 1), groupControlNumber: el(s, 2) };
          break;
        case 'AK2':
          if (!ak1) return fail(s, 'AK1 must come before AK2', { missingSegmentId: 'AK1' });
          if (set) return fail(s, `AK2 for set ${set.controlNumber} has no AK5`, { missingSegmentId: 'AK5' });
          if (!el(s, 1) || !el(s, 2)) return fail(s, 'AK2 needs a set identifier and a control number', { element: { position: el(s, 1) ? 2 : 1, reason: 'missing' } });
          set = { setId: el(s, 1), controlNumber: el(s, 2), notes: [], status: 'A', codes: [] };
          note = undefined;
          break;
        case 'AK3': {
          if (!set) {
            unknown(s, 'outside an AK2 loop, preserved, not mapped');
            break;
          }
          const position = int(el(s, 2));
          if (!SEGMENT_ID.test(el(s, 1)) || position === undefined || position < 1)
            return fail(s, 'AK3 needs a segment id and a positive segment position', { element: { position: SEGMENT_ID.test(el(s, 1)) ? 2 : 1, reason: 'invalid' } });
          note = { segmentId: el(s, 1), position, elements: [] };
          const loopId = opt(el(s, 3));
          const code = opt(el(s, 4));
          if (loopId !== undefined) note.loopId = loopId;
          if (code !== undefined) note.code = code;
          set.notes.push(note);
          break;
        }
        case 'AK4': {
          if (!note) {
            unknown(s, 'outside an AK3 loop, preserved, not mapped');
            break;
          }
          const position = int((el(s, 1).split(d.component)[0] ?? '').trim());
          if (position === undefined || position < 1 || !el(s, 3))
            return fail(s, 'AK4 needs a positive element position and an error code', { element: { position: position === undefined || position < 1 ? 1 : 3, reason: 'invalid' } });
          const e: AckElementNote = { position, code: el(s, 3) };
          const ref = opt(el(s, 2));
          const value = opt(el(s, 4));
          if (ref !== undefined) e.elementRef = ref;
          if (value !== undefined) e.badValue = value;
          note.elements.push(e);
          break;
        }
        case 'AK5':
          if (!set) {
            unknown(s, 'outside an AK2 loop, preserved, not mapped');
            break;
          }
          if (!AK5_STATUS.includes(el(s, 1))) return fail(s, `AK501 "${el(s, 1)}" is not an acknowledgment code`, { element: { position: 1, reason: el(s, 1) ? 'invalid' : 'missing' } });
          set.status = el(s, 1) as Ak5Status;
          set.codes = s.el.slice(1, 1 + MAX_CODES).filter((x) => x !== '');
          sets.push(set);
          set = undefined;
          note = undefined;
          break;
        case 'AK9': {
          if (!ak1) return fail(s, 'AK1 must come before AK9', { missingSegmentId: 'AK1' });
          if (set) return fail(s, `AK2 for set ${set.controlNumber} has no AK5`, { missingSegmentId: 'AK5' });
          if (!AK9_STATUS.includes(el(s, 1))) return fail(s, `AK901 "${el(s, 1)}" is not an acknowledgment code`, { element: { position: 1, reason: el(s, 1) ? 'invalid' : 'missing' } });
          const nums = [2, 3, 4].map((n) => int(el(s, n)));
          const badAt = nums.findIndex((n) => n === undefined);
          if (badAt !== -1) return fail(s, 'AK902-AK904 must be counts', { element: { position: badAt + 2, reason: el(s, badAt + 2) ? 'invalid' : 'missing' } });
          summary = {
            status: el(s, 1) as Ak9Status,
            included: nums[0] ?? 0,
            received: nums[1] ?? 0,
            accepted: nums[2] ?? 0,
            codes: s.el.slice(4, 4 + MAX_CODES).filter((x) => x !== ''),
          };
          break;
        }
        default:
          unknown(s);
      }
    }
    if (!ak1) return fail(tx.st, 'A 997 set needs AK1', { missingSegmentId: 'AK1' });
    if (set) return fail(tx.se, `AK2 for set ${set.controlNumber} has no AK5`, { missingSegmentId: 'AK5' });
    if (!summary) return fail(tx.se, 'A 997 set needs AK9', { missingSegmentId: 'AK9' });
    acks.push({ controlNumber: el(tx.st, 2), functionalId: ak1.functionalId, groupControlNumber: ak1.groupControlNumber, sets, ...summary });
  }
  if (!acks.length) return fail(gs, 'The 997 group contains no transaction set', { missingSegmentId: 'ST' });

  const f = isaFields(text);
  const at = (i: number) => f[i] ?? '';
  const ack: Ack997 = {
    delimiters: d,
    interchange: {
      senderQualifier: at(4),
      senderId: at(5).trim(),
      receiverQualifier: at(6),
      receiverId: at(7).trim(),
      date: at(8),
      time: at(9),
      standardsId: at(10),
      version: at(11),
      controlNumber: at(12),
      usage: at(14),
    },
    group: { senderId: el(gs, 2), receiverId: el(gs, 3), date: el(gs, 4), time: el(gs, 5), controlNumber: el(gs, 6), version: el(gs, 8) },
    acks,
    unknownSegments,
  };
  return ok({ ack, warnings });
}
