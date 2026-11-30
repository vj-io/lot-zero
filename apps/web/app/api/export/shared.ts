// Shared by the export routes (FX-8): download file name and response headers.

/** `lotzero_<kind>_<TLC>_<yyyymmddThhmmssZ>.<ext>`; TLC characters unsafe in a header or file name become `_`. */
export function fileName(kind: 'fda' | 'fda-template' | 'epcis', tlc: string, at: Date, ext: string): string {
  const stamp = at.toISOString().replace(/\.\d+Z$/, 'Z').replace(/[-:]/g, '');
  return `lotzero_${kind}_${tlc.replace(/[^A-Za-z0-9._-]/g, '_')}_${stamp}.${ext}`;
}

/** Download headers; the X- count headers are exposed to browser code. */
export function fileHeaders(contentType: string, name: string, counts: Record<string, number>, generationMs: number): Headers {
  const h = new Headers({
    'Content-Type': contentType,
    'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'no-store',
    'X-Generation-Ms': generationMs.toFixed(2),
  });
  for (const [k, v] of Object.entries(counts)) h.set(k, String(v));
  h.set('Access-Control-Expose-Headers', [...Object.keys(counts), 'X-Generation-Ms', 'Content-Disposition'].join(', '));
  return h;
}
