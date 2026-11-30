import { err, ok, type Result } from '@lotzero/core';
import { opt, pairs, parseQty } from './common';
import type { Interchange, ParseError, Po850, Po850Line, Segment, Transaction, X12Warning } from './types';

/** Parse an 850 purchase order into a PO number and its PO1 lines (reference documents; no CTE events). */
export function parse850(tx: Transaction, interchange: Interchange): Result<{ po: Po850; warnings: X12Warning[] }, ParseError> {
  const warnings: X12Warning[] = [];
  const unknownSegments: Po850['unknownSegments'] = [];
  const fail = (s: Segment | undefined, message: string, note: Pick<ParseError, 'element' | 'missingSegmentId'>) =>
    err<ParseError>({ code: 'MISSING_REQUIRED_SEGMENT', segmentIndex: (s ?? tx.st).index, segmentId: (s ?? tx.st).id, message, ...note });
  const skip = (s: Segment) => {
    unknownSegments.push({ index: s.index, raw: s.raw });
    warnings.push({ code: 'UNKNOWN_SEGMENT', segmentIndex: s.index, message: `Unrecognised ${s.id} segment preserved, not mapped` });
  };

  let beg: Segment | undefined;
  const lines: Po850Line[] = [];
  for (const s of tx.body) {
    if (s.id === 'BEG' && !beg) beg = s;
    else if (s.id === 'PO1') {
      const quantity = parseQty(s.el[1]);
      const uom = opt(s.el[2]);
      if (quantity === undefined || !uom) return fail(s, 'PO1 needs a plain decimal quantity (PO102) and a unit (PO103)', {
          element: quantity === undefined ? { position: 2, reason: s.el[1] ? 'invalid' : 'missing' } : { position: 3, reason: 'missing' },
        });
      lines.push({ lineId: s.el[0] ?? '', quantity, uom, productIds: pairs(s.el, 5) });
    } else if (s.id === 'PID' && lines.length && opt(s.el[4]) && !lines[lines.length - 1]?.description) {
      (lines[lines.length - 1] as Po850Line).description = opt(s.el[4]);
    } else if (s.id !== 'CTT') skip(s);
  }
  const poNumber = opt(beg?.el[2]);
  if (!beg || !poNumber) return fail(beg, 'BEG*..*..*<PO number> is required', beg ? { element: { position: 3, reason: 'missing' } } : { missingSegmentId: 'BEG' });
  return ok({ po: { interchange, poNumber, date: opt(beg.el[4]), lines, unknownSegments }, warnings });
}
