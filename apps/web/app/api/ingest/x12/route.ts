import { SessionData, type Lot } from '@lotzero/core';
import { asnToEvents, findProduct, parseX12, type X12Warning } from '@lotzero/x12';
import { loadDataset } from '@/lib/server/dataset';
import { jsonError, readUpload } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

/** Only the first MAX_WARNINGS warnings are returned; `warningCount` is the total (one per unknown segment adds up fast). */
const MAX_WARNINGS = 100;
const capped = (warnings: X12Warning[]) => ({ warnings: warnings.slice(0, MAX_WARNINGS), warningCount: warnings.length });

/** UTF-8, falling back to latin1 for files that are not valid UTF-8. */
function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('latin1').decode(bytes);
  }
}

/** POST /api/ingest/x12 — multipart `file` (856 or 850) and optional `session` (SessionData JSON). Stateless: returns rows for the client to append. */
export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-x12', 30);
  if (limited) return limited;
  const up = await readUpload(req);
  if (!up.ok) return up.error;

  let session: SessionData | undefined;
  const rawSession = up.value.form.get('session');
  if (typeof rawSession === 'string' && rawSession.trim()) {
    let json: unknown;
    try {
      json = JSON.parse(rawSession);
    } catch {
      return jsonError(400, 'BAD_JSON', 'The "session" field is not valid JSON');
    }
    const parsed = SessionData.safeParse(json);
    if (!parsed.success) return jsonError(400, 'VALIDATION_FAILED', 'The "session" field failed validation', parsed.error.issues.slice(0, 20));
    session = parsed.data;
  }

  const doc = parseX12(decode(up.value.bytes));
  if (!doc.ok) return jsonError(422, 'PARSE_ERROR', doc.error.message, doc.error);
  const jobId = `job_${crypto.randomUUID()}`;

  if (doc.value.kind === '850') {
    const { po } = doc.value;
    const referenceDocuments = [{ type: 'PO', number: po.poNumber, date: po.date, lines: po.lines }];
    return Response.json({ jobId, kind: '850', events: [], lots: [], locations: [], referenceDocuments, ...capped(doc.value.warnings), duplicate: false });
  }

  const { ds } = loadDataset(session);
  const { asn } = doc.value;
  const tenantId = session?.id ?? 'sess_anonymous';
  const mapped = asnToEvents(asn, { tenantId, fileName: up.value.name, locations: ds.locations, products: ds.products });

  // lots the dataset has never seen become orphans (TE-R4.1)
  const known = new Set(ds.lots.map((l) => l.tlc));
  const inEvents = new Set(mapped.events.flatMap((e) => e.lots.map((l) => l.tlc)));
  const lots: Lot[] = [];
  for (const item of asn.orders.flatMap((o) => o.items)) {
    if (!item.lot || known.has(item.lot) || !inEvents.has(item.lot)) continue;
    known.add(item.lot);
    const product = findProduct(item, ds.products);
    lots.push({
      tenantId,
      tlc: item.lot,
      productName: product?.name ?? item.description ?? 'Unknown product',
      ...(product ? { sku: product.sku } : {}),
      ...(product?.gtin ? { gtin: product.gtin } : {}),
      isOrphan: true,
    });
  }

  const existing = new Set(ds.events.map((e) => e.id));
  const duplicate = mapped.events.length > 0 && mapped.events.every((e) => existing.has(e.id));
  return Response.json({ jobId, kind: '856', events: mapped.events, lots, locations: mapped.newLocations, ...capped([...doc.value.warnings, ...mapped.warnings]), duplicate });
}
