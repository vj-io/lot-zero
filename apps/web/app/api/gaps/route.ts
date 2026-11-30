import { z } from 'zod';
import type { Dataset } from '@lotzero/core';
import { dataGaps, dataGapsForPartner } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// GET /api/gaps?partnerId= — the engine's data gaps over the seed (GC-8). POST { partnerId?, session? } — merged.
export const runtime = 'nodejs';

const PartnerId = z.string().min(1).max(200);
const Body = WithSession.extend({ partnerId: PartnerId.optional() });

/** All gaps, or one partner's; an unknown partner id is a 404, not an empty list (BFC-R7 · GC-R2.1, TE-R4.2). */
function gapsResponse(ds: Dataset, partnerId: string | undefined): Response {
  if (partnerId === undefined) return Response.json({ gaps: dataGaps(ds) });
  const r = dataGapsForPartner(ds, partnerId);
  return r.ok ? Response.json({ gaps: r.value }) : jsonError(404, 'NOT_FOUND', r.error.message);
}

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'gaps', 120);
  if (limited) return limited;
  const raw = new URL(req.url).searchParams.get('partnerId');
  const partnerId = PartnerId.optional().safeParse(raw ?? undefined);
  if (!partnerId.success) return jsonError(400, 'BAD_REQUEST', 'partnerId must be 1–200 characters');
  return gapsResponse(loadDataset().ds, partnerId.data);
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'gaps', 120);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  return gapsResponse(loadDataset(body.value.session).ds, body.value.partnerId);
}
