import { createHmac, timingSafeEqual } from 'node:crypto';

export const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';
export const WHATSAPP_SIGNATURE_HEADER = 'x-hub-signature-256';

const SIGNATURE_FORMAT = /^sha256=[0-9a-f]{64}$/;

/** Constant-time equality of two strings; false (never a throw) when the UTF-8 lengths differ. */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** CHAT-R5.1: the header must equal the configured secret. A missing header or an empty secret gives false. */
export function verifyTelegramSecret(header: string | null | undefined, secret: string): boolean {
  if (secret === '' || typeof header !== 'string') return false;
  return safeEqual(header, secret);
}

/** `sha256=` + lowercase hex HMAC-SHA256(secret, rawBody). */
export function whatsappSignature(rawBody: Uint8Array, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

/** CHAT-R5.2 and R5.3: the header must be well-formed and equal the computed signature in constant time. */
export function verifyWhatsappSignature(rawBody: Uint8Array, header: string | null | undefined, secret: string): boolean {
  if (secret === '' || typeof header !== 'string' || !SIGNATURE_FORMAT.test(header)) return false;
  return safeEqual(header, whatsappSignature(rawBody, secret));
}
