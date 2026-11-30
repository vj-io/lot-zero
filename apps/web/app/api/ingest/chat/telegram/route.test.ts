import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_BATCH_CARD } from '@lotzero/ingest';
import { resetInboxForTests } from '@/lib/server/chat-inbox';
import { GET as inboxGET } from '../inbox/route';
import { POST, runtime } from './route';

const SECRET = 'tg-secret-for-tests';
const update = (text = SAMPLE_BATCH_CARD, messageId = 41) =>
  JSON.stringify({ update_id: 1, message: { message_id: messageId, date: 1795939200, chat: { id: 100000002 }, from: { id: 100000002 }, text } });
const call = (body: string, secret: string | null = SECRET) =>
  POST(new Request('http://x/api/ingest/chat/telegram', { method: 'POST', headers: secret === null ? {} : { 'x-telegram-bot-api-secret-token': secret }, body }));
const inbox = async () => (await (await inboxGET(new Request('http://x/api/ingest/chat/inbox', { headers: { authorization: 'Bearer inbox-token' } }))).json()) as { entries: { extraction: { status: string } }[] };

const saved = { ...process.env };
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetInboxForTests();
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
  process.env.CHAT_INBOX_TOKEN = 'inbox-token';
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  process.env = { ...saved };
  vi.unstubAllGlobals();
  expect(fetchSpy).not.toHaveBeenCalled(); // CHAT-R11.5: no outbound call
});

describe('POST /api/ingest/chat/telegram', () => {
  it('declares the nodejs runtime', () => expect(runtime).toBe('nodejs'));
  it('CHAT-R6.1: 404 NOT_CONFIGURED when the secret is unset', async () => {
    const res = await call(update());
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('NOT_CONFIGURED');
  });
  it('CHAT-R6.4: 401 BAD_SIGNATURE with the inbox still empty', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    for (const secret of ['wrong', null]) {
      const res = await call(update(), secret);
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('BAD_SIGNATURE');
    }
    expect((await inbox()).entries).toEqual([]);
  });
  it('CHAT-R6.7: verification precedes parsing, so a bad secret with a non-JSON body is 401', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    expect((await call('not json', 'wrong')).status).toBe(401);
    expect((await call('not json')).status).toBe(400);
  });
  it('CHAT-R6.8: 413 at 256 KB + 1, not at 256 KB', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    expect((await call('x'.repeat(256 * 1024 + 1))).status).toBe(413);
    expect((await call(' '.repeat(256 * 1024))).status).toBe(400); // within the limit, so it reaches JSON parsing
  });
  it('CHAT-R6.9, R7.2: a verified text delivery is queued once; a retry is accepted: 0', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    const first = await call(update());
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ accepted: 1 });
    const { entries } = await inbox();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.extraction.status).toBe('needs_confirmation');
    expect(JSON.stringify(entries)).not.toContain('100000002');
    expect(await (await call(update())).json()).toEqual({ accepted: 0 });
  });
  it('a non-card text is queued as a parse error', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    expect(await (await call(update('hello', 7))).json()).toEqual({ accepted: 1 });
    expect((await inbox()).entries[0]?.extraction.status).toBe('parse_error');
  });
  it('an update with no message is acknowledged with accepted: 0', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    expect(await (await call(JSON.stringify({ update_id: 2, edited_message: {} }))).json()).toEqual({ accepted: 0 });
  });
});
