// Display formatting only; every number shown comes from an API response.

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const lb1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export const formatInt = (n: number): string => int.format(n);
export const formatLb = (n: number): string => `${n >= 100 ? int.format(n) : lb1.format(n)} lb`;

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

/** "24 Nov 2026" from an ISO date-time, read in the record's own offset (no browser time zone). */
export function formatDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ''} ${m[1]}`;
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
