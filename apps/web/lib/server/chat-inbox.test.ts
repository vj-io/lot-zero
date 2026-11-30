import { beforeEach, describe, expect, it } from 'vitest';
import { addInboxEntries, INBOX_MAX, INBOX_TTL_MS, listInbox, processSenderSalt, resetInboxForTests, type InboxEntryInput } from './chat-inbox';

const entry = (messageId: string, channel: 'telegram' | 'whatsapp' = 'telegram'): InboxEntryInput => ({
  channel, kind: 'text', messageId, senderRef: '0123456789abcdef', receivedAt: '2026-11-29T00:00:00+00:00', text: 'x',
  extraction: { status: 'parse_error', code: 'NO_HEADER', message: 'm' },
});
const T0 = Date.UTC(2026, 10, 29);

beforeEach(resetInboxForTests);

describe('chat inbox (CHAT-R7)', () => {
  it('CHAT-R7.2: a duplicate channel:messageId is ignored; the same id on another channel is new', () => {
    expect(addInboxEntries([entry('a'), entry('a')], T0)).toBe(1);
    expect(addInboxEntries([entry('a')], T0 + 1)).toBe(0);
    expect(addInboxEntries([entry('a', 'whatsapp')], T0 + 1)).toBe(1);
    expect(listInbox(T0 + 1)).toHaveLength(2);
  });
  it('CHAT-R7.3: an entry expires exactly at 24 hours', () => {
    addInboxEntries([entry('a')], T0);
    expect(listInbox(T0 + INBOX_TTL_MS - 1)).toHaveLength(1);
    expect(listInbox(T0 + INBOX_TTL_MS)).toHaveLength(0);
  });
  it('CHAT-R7.3: listInbox leaves storage unchanged; add purges expired entries', () => {
    addInboxEntries([entry('a')], T0);
    expect(listInbox(T0 + INBOX_TTL_MS)).toHaveLength(0);
    expect(listInbox(T0)).toHaveLength(1); // still stored: reading did not purge
    addInboxEntries([entry('b')], T0 + INBOX_TTL_MS);
    expect(addInboxEntries([entry('a')], T0 + INBOX_TTL_MS)).toBe(1); // 'a' was purged, so it is new again
  });
  it('CHAT-R7.4: the 101st entry evicts the oldest', () => {
    addInboxEntries(Array.from({ length: INBOX_MAX + 1 }, (_, i) => entry(`m${i}`)), T0);
    const ids = listInbox(T0).map((e) => e.messageId);
    expect(ids).toHaveLength(INBOX_MAX);
    expect(ids).not.toContain('m0');
    expect(ids).toContain('m100');
  });
  it('CHAT-R7.4: newest first', () => {
    addInboxEntries([entry('a')], T0);
    addInboxEntries([entry('b')], T0 + 1000);
    addInboxEntries([entry('c'), entry('d')], T0 + 2000);
    expect(listInbox(T0 + 3000).map((e) => e.messageId)).toEqual(['d', 'c', 'b', 'a']);
  });
  it('queuedAt is ISO with offset; id is chat_<uuid>', () => {
    addInboxEntries([entry('a')], T0);
    const [e] = listInbox(T0);
    expect(e?.queuedAt).toBe(new Date(T0).toISOString());
    expect(e?.id).toMatch(/^chat_[0-9a-f-]{36}$/);
  });
  it('CHAT-R11.2: processSenderSalt is a stable 64-hex string within the process', async () => {
    expect(processSenderSalt).toMatch(/^[0-9a-f]{64}$/);
    expect((await import('./chat-inbox')).processSenderSalt).toBe(processSenderSalt);
  });
});
