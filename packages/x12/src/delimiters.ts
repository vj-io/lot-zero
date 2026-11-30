import { err, ok, type Result } from '@lotzero/core';
import type { Delimiters, ParseError } from './types';

// ISA is fixed width (106 chars incl. terminator). Widths of ISA01..ISA16.
const ISA_WIDTHS = [2, 10, 2, 10, 2, 15, 2, 15, 6, 4, 1, 5, 9, 1, 1, 1];
/** Index of the element separator before each ISA field; the last entry lands on the terminator. */
const ISA_DELIMITER_AT: number[] = [];
let p = 3;
for (const w of ISA_WIDTHS) {
  ISA_DELIMITER_AT.push(p);
  p += 1 + w;
}
export const ISA_LENGTH = p + 1; // 106
const COMPONENT_AT = ISA_LENGTH - 2;
const SEGMENT_AT = ISA_LENGTH - 1;

/** ISA01..ISA16 read by fixed position, so a field that happens to contain a delimiter cannot shift the others. Call after `detectDelimiters` succeeded. */
export function isaFields(input: string): string[] {
  return ISA_WIDTHS.map((w, i) => {
    const at = (ISA_DELIMITER_AT[i] ?? 0) + 1;
    return input.slice(at, at + w);
  });
}

/** A legal delimiter: one printable ASCII char, not alphanumeric, not a space. CR/LF are tolerated after a terminator but are not delimiters. */
const legalChar = (c: string) => c.length === 1 && /^[\x21-\x7e]$/.test(c) && !/[A-Za-z0-9]/.test(c);

export function delimiterProblem(d: Delimiters): string | undefined {
  const { element: e, component: c, segment: s } = d;
  if (![e, c, s].every(legalChar)) return 'delimiters must be single printable non-alphanumeric characters';
  if (new Set([e, c, s]).size !== 3) return 'delimiters must be distinct';
  return undefined;
}

/** Read the delimiters from the fixed-width ISA. `input` must start at "ISA". */
export function detectDelimiters(input: string): Result<Delimiters, ParseError> {
  const fail = (code: ParseError['code'], message: string) => err<ParseError>({ code, segmentIndex: 0, segmentId: 'ISA', message });
  if (input.length < ISA_LENGTH) return fail('ISA_TOO_SHORT', `ISA must be ${ISA_LENGTH} characters, got ${input.length}`);
  if (!input.startsWith('ISA')) return fail('BAD_DELIMITERS', 'Interchange does not start with ISA');
  const d: Delimiters = { element: input.charAt(3), component: input.charAt(COMPONENT_AT), segment: input.charAt(SEGMENT_AT) };
  const bad = delimiterProblem(d);
  if (bad) return fail('BAD_DELIMITERS', `ISA ${bad}`);
  const off = ISA_DELIMITER_AT.find((i) => input.charAt(i) !== d.element);
  if (off !== undefined) return fail('BAD_DELIMITERS', `ISA element separator missing at position ${off}`);
  return ok(d);
}
