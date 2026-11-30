import { safeEqual } from '@lotzero/ingest';
import { listInbox } from '@/lib/server/chat-inbox';
import { jsonError } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

/** The pending queue, for the operator. Bearer token only; entries carry hashed sender refs, never raw ids. */
export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-chat-inbox', 30);
  if (limited) return limited;
  const token = process.env.CHAT_INBOX_TOKEN ?? '';
  if (token === '') return jsonError(404, 'NOT_CONFIGURED', 'The chat inbox is not configured on this server');
  if (!safeEqual(req.headers.get('authorization') ?? '', `Bearer ${token}`)) return jsonError(401, 'UNAUTHORIZED', 'A valid bearer token is required');
  return Response.json({ entries: listInbox(Date.now()) });
}
