// Words and numbers for sentences a QA manager reads: engine gap messages, crew notes and panels share these, so a
// figure reads the same everywhere (BFS-R6). Pure; no I/O, no dependency, safe in a client bundle (@lotzero/trace/text).
import type { CteType } from '@lotzero/core';

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const lb1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "1,734 lb": whole pounds with thousands separators from 100 up, one decimal below. */
export function formatLb(n: number): string {
  return `${n >= 100 ? int.format(n) : lb1.format(n)} lb`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "24 Nov 2026" from an ISO date-time, read in the record's own offset (no browser time zone). */
export function formatDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

const CTE_LABEL: Record<CteType, string> = {
  harvest: 'Harvest',
  cool: 'Cooling',
  initial_pack: 'Initial packing',
  ship: 'Shipping',
  receive: 'Receiving',
  transform: 'Transformation',
};

/** A CTE in words, for the start of a sentence: "Receiving", "Transformation". */
export function cteLabel(cte: CteType): string {
  return CTE_LABEL[cte];
}

/**
 * The scope-shrink percentage, one rule wherever it is shown (BFS-R7 / 2.19): rounded half up to one decimal and always
 * printed with that decimal, "96.2%". `pct` is the engine's shrinkPct (0..100); nothing is recomputed here.
 */
export function formatShrinkPct(pct: number): string {
  return `${(Math.round(pct * 10) / 10).toFixed(1)}%`;
}
