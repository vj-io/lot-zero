import { err, ok, type Result } from '@lotzero/core';
import { build997, readReceived, serialize997, type Ack997, type Ack997Options, type ReceivedInterchange } from './ack997';
import type { ParseError, X12Document, X12Warning } from './types';

// Adapter-facing draft of a 997 (ACK-R2.4, ACK-R5.3). The route handler and the MCP tool both call this, so the
// control-number rule lives in one place. Pure: the clock reading is a parameter. Nothing is sent to anyone.

/** Overall status of the draft: A accepted, E accepted with errors, R rejected, P partially accepted. */
export type Ack997DraftStatus = 'A' | 'E' | 'R' | 'P';

export interface Ack997Draft {
  /** `ack_997_<ISA13>.edi` */
  fileName: string;
  /** the serialized 997 interchange */
  text: string;
  status: Ack997DraftStatus;
  ack: Ack997;
}

/**
 * Control numbers of the 997, derived only from the received interchange so the same file always gets the same
 * acknowledgment numbers:
 * - ISA13 = the received ISA13 (nine digits). The sender and receiver are swapped, so it does not collide with the
 *   partner's own numbering, and the partner can match the 997 to its interchange at a glance.
 * - GS06 = the same number without leading zeros (`000000412` → `412`; `000000000` → `0`).
 * - ST02 = `0001` (later 997 sets, one per received group, count up from there).
 * - When the received ISA13 is not nine digits, `000000001` / `1` / `0001` are used.
 */
export function ack997ControlNumbers(received: Pick<ReceivedInterchange, 'controlNumber'>): Pick<Ack997Options, 'interchangeControlNumber' | 'groupControlNumber' | 'setControlNumber'> {
  const isa13 = /^\d{9}$/.test(received.controlNumber.trim()) ? received.controlNumber.trim() : '000000001';
  return { interchangeControlNumber: isa13, groupControlNumber: String(Number(isa13)), setControlNumber: '0001' };
}

/** ISA09/GS04 date (CCYYMMDD) and ISA10/GS05 time (HHMM) of `now`, in UTC. An invalid or out-of-range date gives empty strings, which `build997` rejects. */
export function ack997DateTime(now: Date): Pick<Ack997Options, 'date' | 'time'> {
  const t = now.getTime();
  if (!Number.isFinite(t) || now.getUTCFullYear() < 0 || now.getUTCFullYear() > 9999) return { date: '', time: '' };
  const iso = now.toISOString(); // 2026-11-30T07:16:05.000Z
  return { date: iso.slice(0, 10).replace(/-/g, ''), time: iso.slice(11, 16).replace(':', '') };
}

/** One status for the whole draft: every group A → A; every group R → R; some sets rejected and some accepted → P; else E. */
export function ack997Status(ack: Ack997): Ack997DraftStatus {
  const sets = ack.acks.flatMap((g) => g.sets);
  const accepted = ack.acks.reduce((n, g) => n + g.accepted, 0);
  if (accepted === 0) return 'R';
  if (accepted < sets.length) return 'P';
  return ack.acks.every((g) => g.status === 'A') ? 'A' : 'E';
}

export type Ack997DraftError = { stage: 'read'; error: ParseError } | { stage: 'build' | 'serialize'; message: string };

/**
 * Draft a 997 for `input`, given what `parseX12(input)` already returned and any extra warnings (e.g. from
 * `asnToEvents`, which make the affected set `E`). Fails only when there is nothing to address it to (unreadable
 * ISA, no GS group, empty GS01/GS06/ST01/ST02). Never throws.
 */
export function draftAck997(
  input: string,
  parse: Result<X12Document, ParseError>,
  extraWarnings: readonly X12Warning[],
  now: Date,
): Result<Ack997Draft, Ack997DraftError> {
  const received = readReceived(input);
  if (!received.ok) return err({ stage: 'read', error: received.error });
  const outcome = parse.ok ? ok({ warnings: [...parse.value.warnings, ...extraWarnings] }) : parse;
  const opts = { ...ack997ControlNumbers(received.value), ...ack997DateTime(now) };
  const ack = build997(received.value, outcome, opts);
  if (!ack.ok) return err({ stage: 'build', message: ack.error.message });
  const text = serialize997(ack.value);
  if (!text.ok) return err({ stage: 'serialize', message: text.error.message });
  return ok({ fileName: `ack_997_${opts.interchangeControlNumber}.edi`, text: text.value, status: ack997Status(ack.value), ack: ack.value });
}
