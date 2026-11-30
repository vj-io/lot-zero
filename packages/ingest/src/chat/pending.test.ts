import { describe, expect, it } from 'vitest';
import { parseBatchCard, SAMPLE_BATCH_CARD } from './batch-card';
import { MEDIA_DOWNLOAD_DISABLED_MESSAGE } from './photo';
import { BATCH_CARD_PROVIDER, chatEntryExtraction, lowConfidenceFields, PendingExtraction, toPendingExtraction } from './pending';
import type { ChatMessage } from './types';

const base = { channel: 'telegram', messageId: 'abc:1', receivedAt: '2026-11-29T00:00:00-08:00', senderRef: '0123456789abcdef' } as const;
const text = (t: string): ChatMessage => ({ ...base, kind: 'text', text: t });
const photo = (caption?: string): ChatMessage => ({ ...base, kind: 'photo', mediaRef: 'file-1', ...(caption ? { text: caption } : {}) });

describe('chatEntryExtraction', () => {
  it('CHAT-R7.1: a text message becomes a pending extraction', () => {
    const e = chatEntryExtraction(text(SAMPLE_BATCH_CARD), 'job_1');
    expect(e).toMatchObject({ status: 'needs_confirmation', jobId: 'job_1', provider: BATCH_CARD_PROVIDER, documentType: 'batch_card', lowConfidence: [] });
    expect(PendingExtraction.safeParse(e).success).toBe(true);
  });

  it('CHAT-R4.3: a photo with a parseable caption is parsed and the message keeps its mediaRef', () => {
    const m = photo(SAMPLE_BATCH_CARD);
    expect(chatEntryExtraction(m, 'job_2').status).toBe('needs_confirmation');
    expect(m.mediaRef).toBe('file-1');
  });

  it('CHAT-R4.4: a photo without a readable caption is not_configured', () => {
    expect(chatEntryExtraction(photo(), 'j')).toEqual({ status: 'not_configured', message: MEDIA_DOWNLOAD_DISABLED_MESSAGE });
    expect(chatEntryExtraction(photo('hello there'), 'j')).toEqual({ status: 'not_configured', message: MEDIA_DOWNLOAD_DISABLED_MESSAGE });
  });

  it('CHAT-R3.5: text that is not a batch card is a parse_error', () => {
    expect(chatEntryExtraction(text('hello'), 'j')).toMatchObject({ status: 'parse_error', code: 'NO_HEADER' });
    expect(chatEntryExtraction(text('BATCH L · 29 Nov 2026'), 'j')).toMatchObject({ status: 'parse_error', code: 'NO_OUTPUT' });
  });
});

describe('toPendingExtraction and lowConfidenceFields', () => {
  it('CHAT-R8.5: mirrored single-lot fields are omitted from `fields`', () => {
    const r = parseBatchCard(SAMPLE_BATCH_CARD);
    if (!r.ok) throw new Error('parse');
    const p = toPendingExtraction(r.value, { jobId: 'j', provider: 'p' });
    expect(Object.keys(p.fields).sort()).toEqual(['atLocation', 'eventDate']);
    expect(p.outputLots).toHaveLength(2);
    expect(p.notes).toContain('Line: Line 1');
  });

  it('CHAT-R8.5: a loose unit is listed by path', () => {
    const r = parseBatchCard('BATCH L · 29 Nov 2026\nIN TLC-ROM-8031 5 LB\nOUT TLC-AAA-0001 x 2 stone\nOUT TLC-AAA-0002 3 CA');
    if (!r.ok) throw new Error('parse');
    expect(lowConfidenceFields(r.value)).toEqual(['outputLots.0.uom']);
    expect(toPendingExtraction(r.value, { jobId: 'j', provider: 'p' }).lowConfidence).toEqual(['outputLots.0.uom']);
  });
});
