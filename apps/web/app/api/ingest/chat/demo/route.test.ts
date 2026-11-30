import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_BATCH_CARD } from '@lotzero/ingest';
import { listInbox, resetInboxForTests } from '@/lib/server/chat-inbox';
import { POST, runtime } from './route';

const call = (body: unknown) => POST(new Request('http://x/api/ingest/chat/demo', { method: 'POST', body: JSON.stringify(body) }));
const CHAT_ENV = ['TELEGRAM_WEBHOOK_SECRET', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'CHAT_INBOX_TOKEN', 'CHAT_SENDER_SALT'];

const saved = { ...process.env };
beforeEach(() => {
  resetInboxForTests();
  for (const k of CHAT_ENV) delete process.env[k];
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  process.env = { ...saved };
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe('POST /api/ingest/chat/demo', () => {
  it('declares the nodejs runtime', () => expect(runtime).toBe('nodejs'));
  it('CHAT-R8.1: the sample card is a simulated pending extraction, with no env set and nothing stored', async () => {
    const res = await call({ text: SAMPLE_BATCH_CARD });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j).toMatchObject({ status: 'needs_confirmation', simulated: true, label: 'Simulated chat message', channel: 'telegram', provider: 'batch-card-parser', documentType: 'batch_card' });
    expect(j.jobId).toMatch(/^job_/);
    expect(j.outputLots.map((l: { tlc: { value: string } }) => l.tlc.value)).toEqual(['TLC-CSK-1129', 'TLC-SRM-1129']);
    expect(listInbox(Date.now())).toEqual([]);
  });
  it('BFR-R4 / CHAT-R8.1, product rule 2: the demo response never carries records (no events, lots or locations)', async () => {
    const j = await (await call({ text: SAMPLE_BATCH_CARD })).json();
    for (const k of ['events', 'lots', 'locations', 'delta']) expect(j).not.toHaveProperty(k);
    expect(j.status).toBe('needs_confirmation');
    expect(listInbox(Date.now())).toEqual([]);
  });
  it('CHAT-R8.3: 400 for empty and for 2,001-character text', async () => {
    for (const text of ['', 'x'.repeat(2001)]) {
      const res = await call({ text });
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe('VALIDATION_FAILED');
    }
    expect((await call({})).status).toBe(400);
  });
  it('CHAT-R8.4: 422 NOT_A_BATCH_CARD for text that is not a card, naming the missing part', async () => {
    const res = await call({ text: 'hello' });
    expect(res.status).toBe(422);
    const e = (await res.json()).error;
    expect(e.code).toBe('NOT_A_BATCH_CARD');
    expect(e.details.field).toBe('BATCH header');
    expect(listInbox(Date.now())).toEqual([]);
  });
});
