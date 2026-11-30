import { err, ok, type Result } from '@lotzero/core';
import { build997, readReceived, serialize997, type Ack997, type Ack997Error, type Ack997Options } from './ack997';
import { parse856 } from './asn856';
import { detectDelimiters } from './delimiters';
import { parseEnvelope } from './envelope';
import { readInterchange } from './common';
import { parse850 } from './po850';
import { MAX_SEGMENTS } from './limits';
import { tokenize } from './tokenize';
import type { ParseError, SerializeError, X12Document, X12Warning } from './types';

export * from './types';
export { detectDelimiters } from './delimiters';
export { tokenize } from './tokenize';
export { parseEnvelope } from './envelope';
export { parse856 } from './asn856';
export { parse850 } from './po850';
export { serialize856 } from './serialize';
export { asnToEvents, findProduct, x12DateTime, type AsnContext, type AsnEvents } from './canonical';
export { MAX_SEGMENTS } from './limits';
export {
  build997,
  parse997,
  readReceived,
  serialize997,
  type Ak5Status,
  type Ak9Status,
  type Ack997,
  type Ack997Error,
  type Ack997Options,
  type AckElementNote,
  type AckOutcome,
  type AckSegmentNote,
  type GroupAck,
  type ReceivedGroup,
  type ReceivedInterchange,
  type ReceivedSet,
  type SetAck,
} from './ack997';
export {
  ack997ControlNumbers,
  ack997DateTime,
  ack997Status,
  draftAck997,
  type Ack997Draft,
  type Ack997DraftError,
  type Ack997DraftStatus,
} from './ack-draft';

/** Parse an X12 856 or 850 interchange. Never throws: returns the document or a ParseError with a segment index. */
export function parseX12(input: string): Result<X12Document, ParseError> {
  const text = input.replace(/^[\s﻿]+/, '');
  const d = detectDelimiters(text);
  if (!d.ok) return d;
  // count terminators before tokenize allocates a Segment per piece
  let terminators = 0;
  for (let i = text.indexOf(d.value.segment); i !== -1; i = text.indexOf(d.value.segment, i + 1))
    if (++terminators > MAX_SEGMENTS)
      return err({ code: 'TOO_LARGE', segmentIndex: MAX_SEGMENTS, message: `The interchange has more than ${MAX_SEGMENTS.toLocaleString('en-US')} segments; split it into smaller files` });
  const env = parseEnvelope(tokenize(text, d.value));
  if (!env.ok) return env;
  const { isa, transactions, stray } = env.value;
  const [tx, ...extra] = transactions;
  if (!tx) return err({ code: 'MISSING_REQUIRED_SEGMENT', segmentIndex: isa.index, segmentId: 'ST', message: 'Interchange contains no transaction set' });

  const warnings: X12Warning[] = [...env.value.warnings];
  for (const s of stray) warnings.push({ code: 'UNKNOWN_SEGMENT', segmentIndex: s.index, message: `Unrecognised ${s.id} segment outside a transaction set` });
  for (const t of extra) warnings.push({ code: 'EXTRA_TRANSACTION_SET', segmentIndex: t.st.index, message: `Only the first transaction set is mapped; ST*${t.st.el[0] ?? ''} ignored` });

  const interchange = readInterchange(isa);
  const set = tx.st.el[0];
  if (set === '856') {
    const r = parse856(tx, interchange);
    return r.ok ? ok({ kind: '856', asn: r.value.asn, warnings: [...warnings, ...r.value.warnings] }) : r;
  }
  if (set === '850') {
    const r = parse850(tx, interchange);
    return r.ok ? ok({ kind: '850', po: r.value.po, warnings: [...warnings, ...r.value.warnings] }) : r;
  }
  return err({ code: 'UNKNOWN_TRANSACTION_SET', segmentIndex: tx.st.index, segmentId: 'ST', message: `Transaction set "${set ?? ''}" is not supported (856 and 850 only)` });
}

export type AcknowledgeError =
  | { stage: 'read'; error: ParseError }
  | { stage: 'build'; error: Ack997Error }
  | { stage: 'serialize'; error: SerializeError };

/**
 * Draft a 997 for a received 856/850 interchange: read its envelope, parse it, acknowledge, serialize (ACK-R2..R6).
 * `extraWarnings` (e.g. from `asnToEvents`) make the affected sets `E`. Pure and total; nothing is sent anywhere.
 */
export function acknowledgeX12(
  input: string,
  opts: Ack997Options,
  extraWarnings: readonly X12Warning[] = [],
): Result<{ ack: Ack997; text: string; parse: Result<X12Document, ParseError> }, AcknowledgeError> {
  const received = readReceived(input);
  if (!received.ok) return err({ stage: 'read', error: received.error });
  const parse = parseX12(input);
  const outcome = parse.ok ? ok({ warnings: [...parse.value.warnings, ...extraWarnings] }) : parse;
  const ack = build997(received.value, outcome, opts);
  if (!ack.ok) return err({ stage: 'build', error: ack.error });
  const text = serialize997(ack.value);
  if (!text.ok) return err({ stage: 'serialize', error: text.error });
  return ok({ ack: ack.value, text: text.value, parse });
}
