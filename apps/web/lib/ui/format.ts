import { formatDay, formatLb, formatShrinkPct } from '@lotzero/trace/text';

// Display formatting only; every number shown comes from an API response.

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export const formatInt = (n: number): string => int.format(n);
// one pounds, day and shrink-percentage formatter for the engine's gap messages, the crew notes and the panels (BFS-R6, BFS-R7)
export { formatDay, formatLb, formatShrinkPct };

/**
 * The products a SKU-level recall would cover, in plain words (BFS-R6 / 2.17): their names when every code is known,
 * otherwise plain wording; a product code is never shown as "CSK products".
 */
export function scopeProductPhrase(skus: readonly string[], names: ReadonlyMap<string, string>): string {
  const known = skus.map((c) => names.get(c));
  if (!skus.length || known.some((n) => n === undefined)) return 'every lot of the same products';
  const list = known as string[];
  return `every ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1) ?? ''}` : list[0]} lot`;
}

/**
 * Pounds shown for a location (BFA-R5 / TE-R2.2). At a transform location `quantityLb` counts traced
 * inputs plus traced outputs, so the split figures are shown instead; elsewhere `quantityLb` as today.
 */
export function locationPounds(x: { quantityLb: number; inputLb?: number; outputLb?: number }): string {
  if (x.inputLb !== undefined && x.outputLb !== undefined) {
    return `${formatLb(x.inputLb)} in · ${formatLb(x.outputLb)} out`;
  }
  return formatLb(x.quantityLb);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${formatInt(n)} ${n === 1 ? one : many}`;

/**
 * The accessible name of a copy button: "Copy " + the label with its first letter lower-cased, unless the label
 * starts with an acronym ("MCP config" stays "Copy MCP config", not "Copy mCP config").
 */
export function copyLabel(label: string): string {
  const acronym = /^[A-Z]{2}/.test(label);
  return `Copy ${acronym ? label : label.charAt(0).toLowerCase() + label.slice(1)}`;
}

/** Pounds out above pounds in at a transformation: only then does "kits include other ingredients" explain anything. */
export function outExceedsIn(x: { quantityLb?: number; inputLb?: number; outputLb?: number }): boolean {
  return x.inputLb !== undefined && x.outputLb !== undefined && x.outputLb > x.inputLb;
}
