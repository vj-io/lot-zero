import fc from 'fast-check';
import { beforeEach, describe, it } from 'vitest';
import { addInboxEntries, INBOX_MAX, INBOX_TTL_MS, listInbox, resetInboxForTests, type InboxEntryInput } from './chat-inbox';

// Feature: chat-intake, Property 12: Pending inbox matches a reference model
// Validates: Requirements 7.2, 7.3, 7.4

const mk = (channel: 'telegram' | 'whatsapp', messageId: string): InboxEntryInput => ({
  channel, kind: 'text', messageId, senderRef: '0123456789abcdef', receivedAt: '2026-11-29T00:00:00+00:00', text: 'x',
  extraction: { status: 'parse_error', code: 'NO_HEADER', message: 'm' },
});
const arbKey = fc.record({ channel: fc.constantFrom('telegram' as const, 'whatsapp' as const), id: fc.integer({ min: 0, max: 150 }) });
type Op = { kind: 'add'; keys: { channel: 'telegram' | 'whatsapp'; id: number }[]; dt: number } | { kind: 'list'; dt: number };
const arbDt = fc.oneof(fc.integer({ min: 0, max: 60_000 }), fc.integer({ min: 0, max: 3 * INBOX_TTL_MS }));
const arbOp: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('add' as const), keys: fc.array(arbKey, { maxLength: 130 }), dt: arbDt }),
  fc.record({ kind: fc.constant('list' as const), dt: arbDt }),
);

beforeEach(resetInboxForTests);

describe('Property 12: Pending inbox matches a reference model', () => {
  it('matches the model over arbitrary operation sequences', () => {
    fc.assert(
      fc.property(fc.array(arbOp, { maxLength: 25 }), (ops) => {
        resetInboxForTests();
        const model: { key: string; id: string; queued: number }[] = [];
        let now = Date.UTC(2026, 10, 1);
        for (const op of ops) {
          now += op.dt;
          if (op.kind === 'add') {
            for (let i = model.length - 1; i >= 0; i--) if (now - (model[i]?.queued ?? 0) >= INBOX_TTL_MS) model.splice(i, 1);
            let inserted = 0;
            for (const k of op.keys) {
              const key = `${k.channel}:m${k.id}`;
              if (model.some((m) => m.key === key)) continue;
              model.push({ key, id: `m${k.id}`, queued: now });
              inserted += 1;
            }
            while (model.length > INBOX_MAX) model.shift();
            const got = addInboxEntries(op.keys.map((k) => mk(k.channel, `m${k.id}`)), now);
            if (got !== inserted) throw new Error(`add returned ${got}, model ${inserted}`);
          } else {
            // newest first by queuedAt; equal queuedAt keep reverse insertion order, which the reversed model also gives
            const sorted = [...model].filter((m) => now - m.queued < INBOX_TTL_MS).reverse().sort((a, b) => b.queued - a.queued).map((m) => m.key);
            const got = listInbox(now).map((e) => `${e.channel}:${e.messageId}`);
            if (JSON.stringify(got) !== JSON.stringify(sorted)) throw new Error(`list ${JSON.stringify(got)} != model ${JSON.stringify(sorted)}`);
            if (got.length > INBOX_MAX) throw new Error('over capacity');
          }
        }
      }),
    );
  });
});
