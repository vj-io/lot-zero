import type { Interchange, Segment } from './types';

/** '' and missing become undefined. */
export const opt = (v: string | undefined): string | undefined => (v === undefined || v === '' ? undefined : v);

/** Strict decimal: digits with an optional fraction. No sign, no exponent, no Infinity. */
export function parseQty(v: string | undefined): number | undefined {
  if (v === undefined || !/^\d+(\.\d+)?$/.test(v)) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function readInterchange(isa: Segment): Interchange {
  const f = (i: number) => isa.el[i] ?? '';
  return { senderId: f(5).trim(), receiverId: f(7).trim(), controlNumber: f(12), date: f(8), time: f(9) };
}

/** LIN/PO1 style qualifier/id pairs starting at `from`. */
export function pairs(el: string[], from: number): Record<string, string> {
  const out: [string, string][] = [];
  for (let i = from; i + 1 < el.length; i += 2) {
    const q = el[i];
    const v = el[i + 1];
    if (q && v) out.push([q, v]);
  }
  return Object.fromEntries(out); // own data properties, even for a qualifier named __proto__
}
