import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { SessionData, type Lot } from '@lotzero/core';
import { applyMapping, CANONICAL_FIELDS, missingRequired, parseCsv, proposeMapping, type Mapping } from '@lotzero/ingest';
import { loadDataset } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const MAX_CSV_BYTES = 5 * 1024 * 1024;
/** Placeholder tenant when the caller sends no session; the client should send its session so rows merge. */
const NO_SESSION_TENANT = 'sess_00000000-0000-0000-0000-000000000000';

const Body = z.object({
  csv: z.string().min(1).max(MAX_CSV_BYTES),
  fileName: z.string().min(1).max(200),
  cte: z.enum(['receive', 'ship']).default('receive'),
  mapping: z.partialRecord(z.enum(CANONICAL_FIELDS), z.string().max(200)).optional(),
  confirm: z.boolean().optional(),
  session: SessionData.optional(),
});

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-csv', 30);
  if (limited) return limited;
  const body = await readJson(req, Body, MAX_CSV_BYTES + 64 * 1024);
  if (!body.ok) return body.error;
  const { csv, fileName, cte, confirm, session } = body.value;

  const parsed = parseCsv(csv);
  if (!parsed.ok) return jsonError(400, 'BAD_CSV', parsed.error);
  const { headers, rows } = parsed.value;
  const proposal = proposeMapping(headers, { cte, duplicates: parsed.value.duplicates });
  const mapping: Mapping = body.value.mapping ?? proposal.mapping;
  for (const [field, header] of Object.entries(mapping)) {
    if (header && !headers.includes(header)) return jsonError(400, 'UNKNOWN_HEADER', `mapping.${field} names a column that is not in the file: "${header}"`, { field });
  }
  const missing = missingRequired(mapping, cte);
  const jobId = `job_${randomUUID()}`;

  if (!confirm) {
    const { ds } = loadDataset(session);
    const preview = applyMapping(rows.slice(0, 10), mapping, { cte, dataset: ds, tenantId: session?.id ?? NO_SESSION_TENANT, fileName }).map((r, i) =>
      r.ok ? { row: i + 1, event: r.value.event, orphanLots: r.value.newLots.map((l) => l.tlc) } : { row: i + 1, error: r.error },
    );
    return Response.json({ jobId, headers, proposedMapping: proposal.mapping, unmapped: proposal.unmapped, ambiguous: proposal.ambiguous, mapping, preview, missingRequired: missing, rowCount: rows.length });
  }

  if (missing.length) return jsonError(422, 'UNMAPPED_REQUIRED', `Map these required fields before confirming: ${missing.join(', ')}`, { missingRequired: missing });
  const { ds } = loadDataset(session);
  const results = applyMapping(rows, mapping, { cte, dataset: ds, tenantId: session?.id ?? NO_SESSION_TENANT, fileName });
  const lots: Lot[] = [];
  const events = [];
  const rowErrors = [];
  for (const r of results) {
    if (!r.ok) rowErrors.push(r.error);
    else {
      events.push(r.value.event);
      lots.push(...r.value.newLots);
    }
  }
  // Locations are never created from a CSV: an unknown name is a row error.
  return Response.json({ jobId, events, lots, locations: [], rowErrors });
}
