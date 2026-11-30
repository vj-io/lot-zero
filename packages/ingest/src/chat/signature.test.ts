import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { safeEqual, verifyTelegramSecret, verifyWhatsappSignature, whatsappSignature } from './signature';

const body = new TextEncoder().encode('{"object":"whatsapp_business_account"}');
const secret = 'sample-app-secret';
const good = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('verifyWhatsappSignature', () => {
  it('CHAT-R5.2: accepts the true HMAC and matches an independent computation', () => {
    expect(whatsappSignature(body, secret)).toBe(good);
    expect(verifyWhatsappSignature(body, good, secret)).toBe(true);
  });
  it('CHAT-R5.2: rejects a missing, null, uppercase, truncated, over-long or unprefixed header', () => {
    expect(verifyWhatsappSignature(body, undefined, secret)).toBe(false);
    expect(verifyWhatsappSignature(body, null, secret)).toBe(false);
    expect(verifyWhatsappSignature(body, '', secret)).toBe(false);
    expect(verifyWhatsappSignature(body, `sha256=${good.slice(7).toUpperCase()}`, secret)).toBe(false);
    expect(verifyWhatsappSignature(body, good.slice(0, -1), secret)).toBe(false);
    expect(verifyWhatsappSignature(body, `${good}0`, secret)).toBe(false);
    expect(verifyWhatsappSignature(body, good.slice(7), secret)).toBe(false);
  });
  it('CHAT-R5.3: a changed body or secret is rejected, and an empty secret always is', () => {
    expect(verifyWhatsappSignature(new TextEncoder().encode('{}'), good, secret)).toBe(false);
    expect(verifyWhatsappSignature(body, good, 'other')).toBe(false);
    expect(verifyWhatsappSignature(body, whatsappSignature(body, ''), '')).toBe(false);
  });
});

describe('verifyTelegramSecret', () => {
  it('CHAT-R5.1: exact equality only', () => {
    expect(verifyTelegramSecret('abc_DEF-123', 'abc_DEF-123')).toBe(true);
    expect(verifyTelegramSecret('abc_DEF-12', 'abc_DEF-123')).toBe(false);
    expect(verifyTelegramSecret('abc_DEF-1234', 'abc_DEF-123')).toBe(false);
    expect(verifyTelegramSecret(null, 'abc')).toBe(false);
    expect(verifyTelegramSecret(undefined, 'abc')).toBe(false);
  });
  it('CHAT-R5.3: an empty secret never matches, even an empty header', () => {
    expect(verifyTelegramSecret('', '')).toBe(false);
  });
});

describe('safeEqual', () => {
  it('CHAT-R5.3: false, not a throw, on a length mismatch (including multi-byte text)', () => {
    expect(safeEqual('a', 'ab')).toBe(false);
    expect(safeEqual('é', 'e')).toBe(false);
    expect(safeEqual('é', 'é')).toBe(true);
  });
});
