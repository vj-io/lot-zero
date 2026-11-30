import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { verifyTelegramSecret, verifyWhatsappSignature, whatsappSignature } from './signature';

const arbSecret = fc.string({ minLength: 1, maxLength: 40 });

describe('signature properties', () => {
  // Feature: chat-intake, Property 5: WhatsApp signature accepts the true HMAC and rejects any single-byte change
  it('CHAT-R5.2/R5.3/R5.4: WhatsApp signature accepts the true HMAC and rejects any single-byte change', () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 200 }), arbSecret, fc.nat(), fc.integer({ min: 1, max: 255 }), fc.nat(), fc.string({ maxLength: 90 }), (body, secret, at, delta, hexAt, anyHeader) => {
        const sig = whatsappSignature(body, secret);
        expect(verifyWhatsappSignature(body, sig, secret)).toBe(true);

        const changed = body.slice();
        const i = at % body.length;
        changed[i] = ((changed[i] ?? 0) + delta) % 256;
        expect(verifyWhatsappSignature(changed, sig, secret)).toBe(false);

        const j = 7 + (hexAt % 64);
        const other = sig[j] === 'a' ? 'b' : 'a';
        expect(verifyWhatsappSignature(body, sig.slice(0, j) + other + sig.slice(j + 1), secret)).toBe(false);

        const r = verifyWhatsappSignature(body, anyHeader, secret);
        expect(typeof r).toBe('boolean');
        expect(r).toBe(anyHeader === sig);
      }),
    );
  });

  // Feature: chat-intake, Property 6: Telegram secret check is exact equality without throwing
  it('CHAT-R5.1/R5.3/R5.4: Telegram secret check is exact equality without throwing', () => {
    fc.assert(
      fc.property(arbSecret, fc.oneof(fc.string({ maxLength: 60 }), fc.constant(null), fc.constant(undefined)), fc.nat(), fc.string({ minLength: 1, maxLength: 1 }), (secret, header, at, ch) => {
        const r = verifyTelegramSecret(header, secret);
        expect(typeof r).toBe('boolean');
        expect(r).toBe(header === secret);
        expect(verifyTelegramSecret(secret, secret)).toBe(true);
        const chars = [...secret];
        const i = at % chars.length;
        const changed = [...chars.slice(0, i), ...(chars[i] === ch ? [] : [ch]), ...chars.slice(i + 1)].join('');
        if (changed !== secret) expect(verifyTelegramSecret(changed, secret)).toBe(false);
        expect(verifyTelegramSecret([...chars.slice(0, i), ...chars.slice(i + 1)].join(''), secret)).toBe(false);
        expect(verifyTelegramSecret(secret + ch, secret)).toBe(false);
      }),
    );
  });
});
