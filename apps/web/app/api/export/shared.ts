// Shared by the export routes (FX-8): download file name and response headers.

/** `lotzero_<kind>_<TLC>_<yyyymmddThhmmssZ>.<ext>`; TLC characters unsafe in a header or file name become `_`. */
export function fileName(kind: 'fda' | 'fda-template' | 'epcis' | 'holds', tlc: string, at: Date, ext: string): string {
  const stamp = at.toISOString().replace(/\.\d+Z$/, 'Z').replace(/[-:]/g, '');
  return `lotzero_${kind}_${tlc.replace(/[^A-Za-z0-9._-]/g, '_')}_${stamp}.${ext}`;
}

/** Cache, timing and exposed X- count headers shared by every export response (also the JSON body of holds). */
export function countHeaders(counts: Record<string, number>, generationMs: number): Headers {
  const h = new Headers({ 'Cache-Control': 'no-store', 'X-Generation-Ms': generationMs.toFixed(2) });
  for (const [k, v] of Object.entries(counts)) h.set(k, String(v));
  h.set('Access-Control-Expose-Headers', [...Object.keys(counts), 'X-Generation-Ms', 'Content-Disposition'].join(', '));
  return h;
}

/** Download headers; the X- count headers are exposed to browser code. */
export function fileHeaders(contentType: string, name: string, counts: Record<string, number>, generationMs: number): Headers {
  const h = countHeaders(counts, generationMs);
  h.set('Content-Type', contentType);
  h.set('Content-Disposition', `attachment; filename="${name}"`);
  return h;
}

/** One Exorcise click makes six export requests (CSV, XLSX, FDA template, EPCIS, two hold-list formats), so 60/min allows ten clicks a minute per IP. */
export const EXPORT_PER_MINUTE = 60;
