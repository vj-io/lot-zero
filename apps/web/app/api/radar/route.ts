import { searchRadar } from '@lotzero/radar';
import { jsonError } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { loadDataset } from '@/lib/server/dataset';

export const runtime = 'nodejs';

const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '');

/** GET /api/radar?since=YYYYMMDD (default: 30 days ago). Reads the seed only. */
export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'radar', 20);
  if (limited) return limited;
  const since = new URL(req.url).searchParams.get('since') ?? ymd(new Date(Date.now() - 30 * 86_400_000));
  if (!/^\d{8}$/.test(since)) return jsonError(400, 'BAD_REQUEST', 'since must be YYYYMMDD');
  const r = await searchRadar({ since, dataset: loadDataset().ds });
  if (!r.ok) return jsonError(502, 'RADAR_UNAVAILABLE', `${r.error.message}. No cached reports yet, try again.`);
  return Response.json(r.value);
}
