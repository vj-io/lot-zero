import { err, ok, type Result } from '@lotzero/core';
import { parse856 } from './asn856';
import { detectDelimiters } from './delimiters';
import { parseEnvelope } from './envelope';
import { readInterchange } from './common';
import { parse850 } from './po850';
import { tokenize } from './tokenize';
import type { ParseError, X12Document, X12Warning } from './types';

export * from './types';
export { detectDelimiters } from './delimiters';
export { tokenize } from './tokenize';
export { parseEnvelope } from './envelope';
export { parse856 } from './asn856';
export { parse850 } from './po850';
export { serialize856 } from './serialize';
export { asnToEvents, findProduct, x12DateTime, type AsnContext, type AsnEvents } from './canonical';

/** Parse an X12 856 or 850 interchange. Never throws: returns the document or a ParseError with a segment index. */
export function parseX12(input: string): Result<X12Document, ParseError> {
  const text = input.replace(/^[\s﻿]+/, '');
  const d = detectDelimiters(text);
  if (!d.ok) return d;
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
