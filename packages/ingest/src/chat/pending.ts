import { z } from 'zod';
import { FAX_FIELD_KEYS, LOW_CONFIDENCE, LotLineExtraction, type FaxExtraction } from '../fax';
import { parseBatchCard, type BatchCardError } from './batch-card';
import { MEDIA_DOWNLOAD_DISABLED_MESSAGE } from './photo';
import type { ChatMessage } from './types';

const Field = z.object({ value: z.string().max(300), confidence: z.number().min(0).max(1) });

export const BATCH_CARD_PROVIDER = 'batch-card-parser';

/** An extraction a person has not confirmed yet. Nothing here is a record (product rule 2). */
export const PendingExtraction = z.object({
  jobId: z.string().min(1).max(100),
  status: z.literal('needs_confirmation'),
  provider: z.string(),
  providerLabel: z.string().optional(),
  documentType: z.literal('batch_card'),
  fields: z.partialRecord(z.enum(FAX_FIELD_KEYS), Field),
  lineName: Field.optional(),
  inputLots: z.array(LotLineExtraction),
  outputLots: z.array(LotLineExtraction),
  lowConfidence: z.array(z.string()),
  notes: z.string().max(500).nullable(),
});
export type PendingExtraction = z.infer<typeof PendingExtraction>;

export type InboxExtraction =
  | PendingExtraction
  | { status: 'parse_error'; code: BatchCardError['code']; message: string }
  | { status: 'not_configured'; message: string };

// the first output is mirrored into these single-lot fields; the reviewer edits it once, in outputLots.0
const MIRRORED = new Set<string>(['tlc', 'productName', 'quantity', 'uom']);
const LOT_KEYS = ['tlc', 'productName', 'quantity', 'uom'] as const;

/** Field keys below the threshold, then `inputLots.<i>.<k>` and `outputLots.<i>.<k>`. */
export function lowConfidenceFields(x: FaxExtraction, threshold = LOW_CONFIDENCE): string[] {
  const out: string[] = [];
  const hasLots = x.outputLots !== undefined;
  for (const k of FAX_FIELD_KEYS) {
    if (hasLots && MIRRORED.has(k)) continue;
    const f = x[k];
    if (f && f.confidence < threshold) out.push(k);
  }
  for (const [name, lots] of [['inputLots', x.inputLots], ['outputLots', x.outputLots]] as const) {
    (lots ?? []).forEach((lot, i) => {
      for (const k of LOT_KEYS) {
        const f = lot[k];
        if (f && f.confidence < threshold) out.push(`${name}.${i}.${k}`);
      }
    });
  }
  return out;
}

export function toPendingExtraction(x: FaxExtraction, opts: { jobId: string; provider: string; providerLabel?: string }): PendingExtraction {
  const fields: PendingExtraction['fields'] = {};
  const hasLots = x.outputLots !== undefined;
  for (const k of FAX_FIELD_KEYS) {
    const f = x[k];
    if (f && !(hasLots && MIRRORED.has(k))) fields[k] = f;
  }
  return {
    jobId: opts.jobId,
    status: 'needs_confirmation',
    provider: opts.provider,
    ...(opts.providerLabel ? { providerLabel: opts.providerLabel } : {}),
    documentType: 'batch_card',
    fields,
    ...(x.lineName ? { lineName: x.lineName } : {}),
    inputLots: x.inputLots ?? [],
    outputLots: x.outputLots ?? [],
    lowConfidence: lowConfidenceFields(x),
    notes: x.notes ?? null,
  };
}

/**
 * Text, or a photo whose caption reads as a batch card, is parsed (the message keeps its own `mediaRef`).
 * A photo without a readable caption is queued as not configured: media download is disabled (A4).
 */
export function chatEntryExtraction(m: ChatMessage, jobId: string): InboxExtraction {
  const parsed = m.text !== undefined ? parseBatchCard(m.text) : undefined;
  if (parsed?.ok) return toPendingExtraction(parsed.value, { jobId, provider: BATCH_CARD_PROVIDER });
  if (m.kind === 'photo') return { status: 'not_configured', message: MEDIA_DOWNLOAD_DISABLED_MESSAGE };
  if (parsed && !parsed.ok) return { status: 'parse_error', code: parsed.error.code, message: parsed.error.message };
  return { status: 'parse_error', code: 'NO_HEADER', message: 'The message has no BATCH line. Start the card with: BATCH <line> · <date>' };
}
