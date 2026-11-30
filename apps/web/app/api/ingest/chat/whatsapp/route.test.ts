import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { whatsappSignature } from '@lotzero/ingest';
import { resetInboxForTests } from '@/lib/server/chat-inbox';
import { GET as inboxGET } from '../inbox/route';
import { GET, POST, runtime } from './route';

const SECRET = 'wa-app-secret-for-tests';
const TOKEN = 'wa-verify-token';
const fixture = (name: string): string => readFileSync(new URL(`../../../../../../../packages/ingest/src/chat/fixtures/${name}.json`, import.meta.url), 'utf8');
const get = (qs: string) => GET(new Request(`http://x/api/ingest/chat/whatsapp?${qs}`));
const challengeQs = (o: Record<string, string>) => new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': TOKEN, 'hub.challenge': 'abc_123-XYZ', ...o }).toString();
const post = (body: string, signature?: string) =>
  POST(new Request('http://x/api/ingest/chat/whatsapp', { method: 'POST', headers: signature ? { 'x-hub-signature-256': signature } : {}, body }));
const signed = (body: string) => post(body, whatsappSignature(new TextEncoder().encode(body), SECRET));
const inbox = async () => (await (await inboxGET(new Request('http://x/api/ingest/chat/inbox', { headers: { authorization: 'Bearer inbox-token' } }))).json()) as { entries: { kind: string; extraction: { status: string } }[] };

const saved = { ...process.env };
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetInboxForTests();
  delete process.env.WHATSAPP_VERIFY_TOKEN;
  delete process.env.WHATSAPP_APP_SECRET;
  process.env.CHAT_INBOX_TOKEN = 'inbox-token';
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  process.env = { ...saved };
  vi.unstubAllGlobals();
  expect(fetchSpy).not.toHaveBeenCalled();
});

describe('GET /api/ingest/chat/whatsapp (handshake)', () => {
  it('declares the nodejs runtime', () => expect(runtime).toBe('nodejs'));
  it('CHAT-R6.2: 404 when the verify token is unset', async () => {
    expect((await get(challengeQs({}))).status).toBe(404);
  });
  it('CHAT-R6.3: 200 text/plain with the challenge', async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = TOKEN;
    const res = await get(challengeQs({}));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toBe('abc_123-XYZ');
  });
  it('CHAT-R6.3: 403 for a wrong mode, wrong token, a 65-character challenge and a challenge with "<"', async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = TOKEN;
    const bad: Record<string, string>[] = [{ 'hub.mode': 'unsubscribe' }, { 'hub.verify_token': 'nope' }, { 'hub.challenge': 'a'.repeat(65) }, { 'hub.challenge': '<script>' }];
    for (const o of bad) {
      const res = await get(challengeQs(o));
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe('FORBIDDEN');
    }
    expect((await get(challengeQs({ 'hub.challenge': 'a'.repeat(64) }))).status).toBe(200);
  });
});

describe('POST /api/ingest/chat/whatsapp', () => {
  it('CHAT-R6.4: 404 NOT_CONFIGURED when the app secret is unset', async () => {
    const res = await post(fixture('whatsapp-text'), 'sha256=' + '0'.repeat(64));
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('NOT_CONFIGURED');
  });
  it('CHAT-R6.5: 401 BAD_SIGNATURE with the inbox unchanged', async () => {
    process.env.WHATSAPP_APP_SECRET = SECRET;
    const body = fixture('whatsapp-text');
    for (const sig of [undefined, 'sha256=' + '0'.repeat(64), 'garbage']) {
      const res = await post(body, sig);
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('BAD_SIGNATURE');
    }
    // a signature over different bytes (one trailing space) is refused: the exact raw bytes are signed
    expect((await post(body, whatsappSignature(new TextEncoder().encode(body + ' '), SECRET))).status).toBe(401);
    expect((await inbox()).entries).toEqual([]);
  });
  it('CHAT-R6.6: a verified text is queued and parsed; the sender id is not in the inbox', async () => {
    process.env.WHATSAPP_APP_SECRET = SECRET;
    expect(await (await signed(fixture('whatsapp-text'))).json()).toEqual({ accepted: 1 });
    const { entries } = await inbox();
    expect(entries[0]?.extraction.status).toBe('needs_confirmation');
    expect(JSON.stringify(entries)).not.toContain('15550100001');
    expect(await (await signed(fixture('whatsapp-text'))).json()).toEqual({ accepted: 0 });
  });
  it('CHAT-R6.6: a verified image is queued as not_configured', async () => {
    process.env.WHATSAPP_APP_SECRET = SECRET;
    expect(await (await signed(fixture('whatsapp-image'))).json()).toEqual({ accepted: 1 });
    expect((await inbox()).entries[0]).toMatchObject({ kind: 'photo', extraction: { status: 'not_configured' } });
  });
  it('CHAT-R6.7: a statuses-only delivery is 200 { accepted: 0 }', async () => {
    process.env.WHATSAPP_APP_SECRET = SECRET;
    const res = await signed(fixture('whatsapp-statuses-only'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ accepted: 0 });
  });
  it('a signed non-JSON body is 400 BAD_JSON', async () => {
    process.env.WHATSAPP_APP_SECRET = SECRET;
    const res = await signed('not json');
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('BAD_JSON');
  });
});
