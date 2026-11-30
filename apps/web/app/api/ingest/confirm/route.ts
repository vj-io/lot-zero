import { z } from 'zod';
import { SessionData } from '@lotzero/core';
import { batchCardToEvents, ChatLotLine, extractionToEvents, FAX_FIELD_KEYS, MAX_CHAT_LOTS } from '@lotzero/ingest';
import { loadDataset } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const NO_SESSION_TENANT = 'sess_00000000-0000-0000-0000-000000000000';

const Common = {
  jobId: z.string().min(1).max(100),
  documentType: z.enum(['coa', 'cooling_record', 'bol', 'packing_slip', 'batch_card', 'unknown']),
  cteChoice: z.enum(['transform', 'initial_pack']).optional(),
  fields: z.partialRecord(z.enum(FAX_FIELD_KEYS), z.object({ value: z.string().max(300), confidence: z.number().min(0).max(1), edited: z.boolean() })),
  session: SessionData.optional(),
};
const Body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('fax'), ...Common }),
  z.object({ kind: z.literal('chat'), ...Common, lots: z.array(ChatLotLine).max(MAX_CHAT_LOTS).default([]) }),
]);

/**
 * The user's confirmed (possibly edited) fields become events. Stateless: the pending job lives in
 * the client, so discarding one is a client-side action with no server call (FAX-R2.2).
 */
export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-confirm', 30);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  const { jobId, documentType, cteChoice, fields, session } = body.value;
  const { ds } = loadDataset(session);
  const ctx = { documentType, cteChoice, dataset: ds, tenantId: session?.id ?? NO_SESSION_TENANT, jobId };
  const res = body.value.kind === 'chat' ? batchCardToEvents({ fields, lots: body.value.lots }, ctx) : extractionToEvents(fields, ctx);
  if (!res.ok) return jsonError(400, res.error.code, res.error.message, { field: res.error.field });
  const { delta, warnings } = res.value;
  return Response.json({ jobId, events: delta.events, lots: delta.lots, locations: delta.locations, warnings });
}
