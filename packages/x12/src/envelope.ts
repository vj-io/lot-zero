import { err, ok, type Result } from '@lotzero/core';
import type { ParseError, ParseErrorCode, Segment, Transaction, X12Warning } from './types';

export interface Envelope {
  isa: Segment;
  transactions: Transaction[];
  /** segments outside any ST..SE (between GS and ST, after IEA) */
  stray: Segment[];
  warnings: X12Warning[];
}

/** Validate ISA/IEA, GS/GE and ST/SE balance. Imbalance is an error; count and control-number mismatches are warnings. */
export function parseEnvelope(segs: Segment[]): Result<Envelope, ParseError> {
  const isa = segs[0];
  if (!isa || isa.id !== 'ISA') return err({ code: 'ISA_TOO_SHORT', segmentIndex: 0, message: 'Interchange must start with ISA' });
  const warnings: X12Warning[] = [];
  const fail = (s: Segment, message: string, code: ParseErrorCode = 'UNBALANCED_ENVELOPE') =>
    err<ParseError>({ code, segmentIndex: s.index, segmentId: s.id, message });
  const check = (s: Segment, what: string, got: string | undefined, want: number | string, code: X12Warning['code']) => {
    const same = typeof want === 'number' ? (got ?? '').trim() !== '' && Number(got) === want : (got ?? '').trim() === want;
    if (!same)
      warnings.push({ code, segmentIndex: s.index, message: `${s.id} ${what} is "${got ?? ''}", expected ${want}` });
  };

  const transactions: Transaction[] = [];
  const stray: Segment[] = [];
  let gs: Segment | undefined;
  let st: Segment | undefined;
  let body: Segment[] = [];
  let groups = 0;
  let txInGroup = 0;
  let iea: Segment | undefined;

  for (const s of segs.slice(1)) {
    if (iea) {
      stray.push(s);
      continue;
    }
    switch (s.id) {
      case 'ISA':
        return fail(s, 'Second ISA before IEA');
      case 'GS':
        if (gs) return fail(s, 'GS inside an open group (missing GE)');
        gs = s;
        groups++;
        txInGroup = 0;
        break;
      case 'ST':
        if (!gs) return fail(s, 'ST outside a GS group');
        if (st) return fail(s, 'ST inside an open transaction set (missing SE)');
        st = s;
        body = [];
        break;
      case 'SE':
        if (!st) return fail(s, 'SE without ST');
        check(s, 'segment count', s.el[0], body.length + 2, 'SE_COUNT_MISMATCH');
        check(s, 'control number', s.el[1], st.el[1] ?? '', 'CONTROL_NUMBER_MISMATCH');
        transactions.push({ st, se: s, body });
        st = undefined;
        txInGroup++;
        break;
      case 'GE':
        if (!gs) return fail(s, 'GE without GS');
        if (st) return fail(s, 'GE before SE');
        check(s, 'transaction count', s.el[0], txInGroup, 'CONTROL_NUMBER_MISMATCH');
        check(s, 'control number', s.el[1], gs.el[5] ?? '', 'CONTROL_NUMBER_MISMATCH');
        gs = undefined;
        break;
      case 'IEA':
        if (st) return fail(s, 'IEA before SE');
        if (gs) return fail(s, 'IEA before GE');
        check(s, 'group count', s.el[0], groups, 'CONTROL_NUMBER_MISMATCH');
        check(s, 'control number', s.el[1], isa.el[12] ?? '', 'CONTROL_NUMBER_MISMATCH');
        iea = s;
        break;
      default:
        (st ? body : stray).push(s);
    }
  }
  const last = segs[segs.length - 1] ?? isa;
  if (st) return fail(last, 'Missing SE for open transaction set');
  if (gs) return fail(last, 'Missing GE for open group');
  if (!iea) return fail(last, 'Missing IEA');
  return ok({ isa, transactions, stray, warnings });
}
