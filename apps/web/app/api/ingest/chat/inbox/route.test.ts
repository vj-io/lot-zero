import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addInboxEntries, resetInboxForTests, type InboxEntryInput } from '@/lib/server/chat-inbox';
import { GET, runtime } from './route';

const call = (authorization?: string) => GET(new Request('http://x/api/ingest/chat/inbox', { headers: authorization ? { authorization } : {} }));
const entry = (messageId: string): InboxEntryInput => ({
  channel: 'telegram', kind: 'text', messageId, senderRef: '0123456789abcdef', receivedAt: '2026-11-29T00:00:00+00:00', text: 'hi',
  extraction: { status: 'parse_error', code: 'NO_HEADER', message: 'm' },
});

const saved = { ...process.env };
beforeEach(() => {
  resetInboxForTests();
  delete process.env.CHAT_INBOX_TOKEN;
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  process.env = { ...saved };
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe('GET /api/ingest/chat/inbox', () => {
  it('declares the nodejs runtime', () => expect(runtime).toBe('nodejs'));
  it('CHAT-R7.6: 404 NOT_CONFIGURED when the token is unset', async () => {
    const res = await call('Bearer anything');
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('NOT_CONFIGURED');
  });
  it('CHAT-R7.7: 401 UNAUTHORIZED for a missing or wrong bearer', async () => {
    process.env.CHAT_INBOX_TOKEN = 'secret-token';
    for (const h of [undefined, 'Bearer wrong', 'secret-token']) {
      const res = await call(h);
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('UNAUTHORIZED');
    }
  });
  it('CHAT-R7.8: 200 newest first, hashed sender refs only', async () => {
    process.env.CHAT_INBOX_TOKEN = 'secret-token';
    const now = Date.now();
    addInboxEntries([entry('old')], now - 5000);
    addInboxEntries([entry('new')], now - 1000);
    const res = await call('Bearer secret-token');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { entries: { messageId: string; senderRef: string }[] };
    expect(body.entries.map((e) => e.messageId)).toEqual(['new', 'old']);
    expect(body.entries.every((e) => /^[0-9a-f]{16}$/.test(e.senderRef))).toBe(true);
    // BFR-R4 / CHAT-R7.5: the inbox lists pending entries only; no event or lot is returned
    expect(Object.keys(body)).toEqual(['entries']);
    for (const e of body.entries) for (const k of ['events', 'lots', 'delta']) expect(e).not.toHaveProperty(k);
  });
});
