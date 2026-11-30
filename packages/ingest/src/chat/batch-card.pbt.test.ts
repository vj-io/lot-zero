import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BATCH_CARD_CONFIDENCE, BATCH_CARD_LOOSE_CONFIDENCE, parseBatchCard, printBatchCard, readBatchCard, type BatchCard } from './batch-card';
import { FaxExtraction, LOW_CONFIDENCE } from '../fax';
import { lowConfidenceFields } from './pending';
import { arbBatchCard, arbCardishString, arbSurfaceVariant, printVariant, variantLines } from './testing/arbitraries';

function mustParse(text: string): FaxExtraction {
  const r = parseBatchCard(text);
  if (!r.ok) throw new Error(`${r.error.code}: ${text}`);
  return r.value;
}

describe('batch-card properties', () => {
  // Feature: chat-intake, Property 7: Batch-card parser is total
  it('CHAT-R3.6/R3.9/R4.5: batch-card parser is total', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 10_000 }), fc.string({ unit: 'binary', maxLength: 400 }), arbCardishString), (text) => {
        const r = parseBatchCard(text);
        if (!r.ok) return;
        const parsed = FaxExtraction.safeParse(r.value);
        expect(parsed.success).toBe(true);
        expect(r.value.documentType).toBe('batch_card');
        expect((r.value.inputLots ?? []).length).toBeLessThanOrEqual(20);
        expect((r.value.outputLots ?? []).length).toBeLessThanOrEqual(20);
        expect((r.value.notes ?? '').length).toBeLessThanOrEqual(500);
      }),
    );
  });

  // Feature: chat-intake, Property 8: Print, parse, read back is the identity
  it('CHAT-R3.1/R3.2/R3.3/R3.7/R3.8: print, parse, read back is the identity', () => {
    fc.assert(
      fc.property(arbBatchCard({ maxInputs: 20, maxOutputs: 20 }), arbSurfaceVariant, (card, variant) => {
        const x = mustParse(printVariant(card, variant));
        expect(readBatchCard(x)).toEqual(card);

        const all = [x.eventDate, x.atLocation, x.refDocNumber, x.lineName, ...(x.inputLots ?? []).flatMap((l) => [l.tlc, l.productName, l.quantity, l.uom]), ...(x.outputLots ?? []).flatMap((l) => [l.tlc, l.productName, l.quantity, l.uom])];
        for (const f of all) if (f) expect(f.confidence).toBe(BATCH_CARD_CONFIDENCE);

        const first = x.outputLots?.[0];
        expect(x.tlc).toEqual(first?.tlc);
        expect(x.productName).toEqual(first?.productName);
        expect(x.quantity).toEqual(first?.quantity);
        expect(x.uom).toEqual(first?.uom);
        expect(x.refDocType !== undefined).toBe(card.ref !== undefined);
        if (card.ref !== undefined) expect(x.refDocType?.value).toBe('Batch Record');

        const printed = printBatchCard(card);
        const again = readBatchCard(mustParse(printed));
        expect(again && printBatchCard(again)).toBe(printed);
      }),
    );
  });

  // Feature: chat-intake, Property 9: Loose values are kept verbatim and flagged
  it('CHAT-R3.4/R8.5: loose values are kept verbatim and flagged', () => {
    const arbTarget = fc.constantFrom('tlc', 'quantity', 'uom', 'date');
    fc.assert(
      fc.property(arbBatchCard({ maxInputs: 3, maxOutputs: 3 }), arbTarget, fc.boolean(), fc.nat(), fc.constantFrom('x!y', 'lot-9', '12x', 'stone', 'nope'), (card, target, inInputs, at, junk) => {
        const lots = inInputs && card.inputs.length > 0 ? card.inputs : card.outputs;
        const role = lots === card.inputs ? 'inputLots' : 'outputLots';
        const i = at % lots.length;
        const lines = variantLines(card, { keywordCase: 'upper', headerSep: '·', dateForm: 'named', monthCase: 'title', joiner: '\n' });
        let expectedPath: string;
        if (target === 'date') {
          lines[0] = `BATCH ${card.lineName} · ${junk}`;
          expectedPath = 'eventDate';
        } else {
          const kw = role === 'inputLots' ? 'IN' : 'OUT';
          const nth = lines.map((l, idx) => [l, idx] as const).filter(([l]) => l.startsWith(`${kw} `))[i];
          const lot = lots[i];
          if (!nth || !lot) throw new Error('lot line not found');
          const tokens = nth[0].split(' ');
          const pos = target === 'tlc' ? 1 : target === 'quantity' ? tokens.length - 2 : tokens.length - 1;
          tokens[pos] = junk;
          lines[nth[1]] = tokens.join(' ');
          expectedPath = `${role}.${i}.${target === 'quantity' ? 'quantity' : target}`;
        }
        const x = mustParse(lines.join('\n'));
        const flagged = lowConfidenceFields(x);
        expect(flagged).toEqual([expectedPath]);
        // the corrupted token is kept verbatim at 0.6, everything else stays at 0.95
        const everything: Record<string, number | undefined> = {
          eventDate: x.eventDate?.confidence,
          ...Object.fromEntries((x.inputLots ?? []).flatMap((l, k) => [[`inputLots.${k}.tlc`, l.tlc.confidence], [`inputLots.${k}.quantity`, l.quantity?.confidence], [`inputLots.${k}.uom`, l.uom?.confidence]])),
          ...Object.fromEntries((x.outputLots ?? []).flatMap((l, k) => [[`outputLots.${k}.tlc`, l.tlc.confidence], [`outputLots.${k}.quantity`, l.quantity?.confidence], [`outputLots.${k}.uom`, l.uom?.confidence]])),
        };
        for (const [path, c] of Object.entries(everything)) expect(c).toBe(path === expectedPath ? BATCH_CARD_LOOSE_CONFIDENCE : BATCH_CARD_CONFIDENCE);
        if (target === 'date') expect(x.eventDate?.value).toBe(junk);
        expect(BATCH_CARD_LOOSE_CONFIDENCE).toBeLessThan(LOW_CONFIDENCE);
      }),
    );
  });

  // Feature: chat-intake, Property 10: Missing header or outputs is reported by name
  it('CHAT-R3.5/R8.4: missing header or outputs is reported by name', () => {
    fc.assert(
      fc.property(arbBatchCard(), arbSurfaceVariant, (card, variant) => {
        const lines = variantLines(card, variant);
        const noHeader = parseBatchCard(lines.slice(1).join(variant.joiner));
        expect(noHeader).toMatchObject({ ok: false, error: { code: 'NO_HEADER', missing: 'BATCH header' } });
        const noOut = parseBatchCard(lines.filter((l) => !/^out\s/i.test(l)).join(variant.joiner));
        expect(noOut).toMatchObject({ ok: false, error: { code: 'NO_OUTPUT', missing: 'OUT line' } });
      }),
    );
  });

  // Feature: chat-intake, Property 11: Lot lines beyond 20 are dropped with a note
  it('CHAT-R3.9: lot lines beyond 20 are dropped with a note', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.integer({ min: 21, max: 40 }), arbBatchCard({ minInputs: 1, maxInputs: 1, maxOutputs: 1 }), fc.array(fc.stringMatching(/^TLC-[A-Z]{3}-[0-9]{4}$/), { minLength: 40, maxLength: 40 }), (inputs, n, base, tlcs) => {
        const lot = (t: string) => ({ tlc: t, quantity: 1, uom: 'LB' as const });
        const many = tlcs.slice(0, n).map(lot);
        const card: BatchCard = inputs ? { ...base, inputs: many } : { ...base, outputs: many };
        const x = mustParse(printBatchCard(card));
        const kept = (inputs ? x.inputLots : x.outputLots) ?? [];
        expect(kept.map((l) => l.tlc.value)).toEqual(tlcs.slice(0, 20));
        expect(x.notes).toContain(`${n - 20} ${inputs ? 'input' : 'output'} lines beyond 20 were dropped`);
      }),
    );
  });
});
