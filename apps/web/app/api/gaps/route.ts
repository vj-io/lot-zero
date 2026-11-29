import { z } from 'zod';
import { dataGaps } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// GET /api/gaps?partnerId= — the engine's data gaps over the seed (GC-8). POST { partnerId?, session? } — merged.
export const runtime = 'nodejs';

const PartnerId = z.string().min(1).max(200);
const Body = WithSession.extend({ partnerId: PartnerId.optional() });

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'gaps', 120);
  if (limited) return limited;
  const raw = new URL(req.url).searchParams.get('partnerId');
  const partnerId = PartnerId.optional().safeParse(raw ?? undefined);
  if (!partnerId.success) return jsonError(400, 'BAD_REQUEST', 'partnerId must be 1–200 characters');
  return Response.json({ gaps: dataGaps(loadDataset().ds, partnerId.data) });
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'gaps', 120);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  return Response.json({ gaps: dataGaps(loadDataset(body.value.session).ds, body.value.partnerId) });
}
