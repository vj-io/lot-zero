import { listLots } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// GET /api/lots — every lot in the seed (orphans included), for the lot picker. POST { session? } — merged.
export const runtime = 'nodejs';

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'lots', 120);
  if (limited) return limited;
  return Response.json({ lots: listLots(loadDataset().graph) });
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'lots', 120);
  if (limited) return limited;
  const body = await readJson(req, WithSession);
  if (!body.ok) return body.error;
  return Response.json({ lots: listLots(loadDataset(body.value.session).graph) });
}
