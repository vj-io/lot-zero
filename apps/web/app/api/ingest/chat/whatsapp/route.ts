import { normaliseWhatsapp, safeEqual, verifyWhatsappSignature, WHATSAPP_SIGNATURE_HEADER } from '@lotzero/ingest';
import { jsonError } from '@/lib/server/http';
import { queueMessages, readVerifiedWebhook, senderSalt } from '@/lib/server/chat-webhook';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const CHALLENGE = /^[A-Za-z0-9_-]{1,64}$/;

/** Meta's subscription handshake: echo the challenge only for the right token, and only if it is plain text-safe. */
export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-chat-webhook', 120);
  if (limited) return limited;
  const token = process.env.WHATSAPP_VERIFY_TOKEN ?? '';
  if (token === '') return jsonError(404, 'NOT_CONFIGURED', 'WhatsApp chat intake is not configured on this server');
  const q = new URL(req.url).searchParams;
  const challenge = q.get('hub.challenge') ?? '';
  if (q.get('hub.mode') !== 'subscribe' || !safeEqual(q.get('hub.verify_token') ?? '', token) || !CHALLENGE.test(challenge)) {
    return jsonError(403, 'FORBIDDEN', 'Verification failed');
  }
  return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export async function POST(req: Request): Promise<Response> {
  const header = req.headers.get(WHATSAPP_SIGNATURE_HEADER);
  const r = await readVerifiedWebhook(req, {
    secret: process.env.WHATSAPP_APP_SECRET ?? '',
    notConfigured: 'WhatsApp chat intake is not configured on this server',
    verify: (bytes, secret) => verifyWhatsappSignature(bytes, header, secret),
  });
  if (!r.ok) return r.res;
  return queueMessages(normaliseWhatsapp(r.body, { senderSalt: senderSalt() }));
}
