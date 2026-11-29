import type { Delimiters, Segment } from './types';

/** Split into segments. Whitespace (incl. CR/LF) between segments is tolerated; empty segments are skipped. */
export function tokenize(input: string, d: Delimiters): Segment[] {
  const out: Segment[] = [];
  for (const piece of input.split(d.segment)) {
    const raw = piece.replace(/^\s+/, '');
    if (!raw) continue;
    const [id = '', ...el] = raw.split(d.element);
    out.push({ index: out.length, id: id.trim(), el, raw });
  }
  return out;
}
