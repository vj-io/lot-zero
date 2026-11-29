import { randomUUID } from 'node:crypto';
import { FAX_FIELD_KEYS, getProvider, LOW_CONFIDENCE, SAMPLE_PROVIDER_LABEL, SAMPLE_PROVIDER_NAME, sniffMediaType, type ExtractError } from '@lotzero/ingest';
import { jsonError, readUpload } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const STATUS: Record<ExtractError['code'], number> = { NO_EXTRACTOR: 422, UNSUPPORTED_TYPE: 415, INVALID_OUTPUT: 502, PROVIDER_ERROR: 502 };

/** Extraction only. Nothing becomes an event here (FAX-R1.3); /api/ingest/confirm does that. */
export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-fax', 10);
  if (limited) return limited;
  const upload = await readUpload(req);
  if (!upload.ok) return upload.error;

  const mediaType = sniffMediaType(upload.value.bytes);
  if (!mediaType) return jsonError(415, 'UNSUPPORTED_TYPE', 'Only PNG, JPEG or PDF faxes and scans are accepted (detected by content, not file name).');
  if (mediaType === 'image/tiff') return jsonError(415, 'UNSUPPORTED_TYPE', 'TIFF is not supported by the vision model; convert the scan to PNG, JPEG or PDF.');

  const provider = getProvider();
  const res = await provider.extract({ bytes: upload.value.bytes, mediaType });
  if (!res.ok) return jsonError(STATUS[res.error.code], res.error.code, res.error.message);

  const { documentType, notes } = res.value;
  const fields: Record<string, { value: string; confidence: number }> = {};
  for (const k of FAX_FIELD_KEYS) {
    const f = res.value[k];
    if (f) fields[k] = f;
  }
  const lowConfidence = Object.entries(fields).filter(([, f]) => f.confidence < LOW_CONFIDENCE).map(([k]) => k);
  return Response.json({
    jobId: `job_${randomUUID()}`,
    status: 'needs_confirmation',
    provider: provider.name,
    ...(provider.name === SAMPLE_PROVIDER_NAME ? { providerLabel: SAMPLE_PROVIDER_LABEL } : {}),
    mediaType,
    documentType,
    fields,
    lowConfidence,
    notes: notes ?? null,
  });
}
