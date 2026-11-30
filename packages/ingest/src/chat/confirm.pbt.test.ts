import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CanonicalEvent, toPounds } from '@lotzero/core';
import { getSeedDataset } from '@lotzero/seed';
import type { ConfirmContext } from '../fax';
import { batchCardToEvents } from './confirm';
import { arbConfirmedCard } from './testing/arbitraries';

const ds = getSeedDataset();
const tenantId = 'sess_00000000-0000-0000-0000-000000000000';
const ctxFor = (cteChoice: ConfirmContext['cteChoice'], jobId: string): ConfirmContext => ({ documentType: 'batch_card', cteChoice, dataset: ds, tenantId, jobId });
const skuOf = (tlc: string): string | undefined => /^TLC-([A-Z]+)-\d+$/.exec(tlc)?.[1];

describe('confirm properties', () => {
  // Feature: chat-intake, Property 13: Confirmed batch cards map to one well-formed event
  it('CHAT-R9.4/R9.5/R9.8/R9.10: confirmed batch cards map to one well-formed event', () => {
    fc.assert(
      fc.property(arbConfirmedCard(ds), (c) => {
        const r = batchCardToEvents({ fields: c.fields, lots: c.lots }, ctxFor(c.cteChoice, c.jobId));
        if (!r.ok) throw new Error(`${r.error.code} ${r.error.field}: ${r.error.message}`);
        const { delta, warnings } = r.value;
        expect(delta.events).toHaveLength(1);
        const e = delta.events[0];
        expect(CanonicalEvent.safeParse(e).success).toBe(true);
        const inputs = c.lots.filter((l) => l.role === 'input');
        const outputs = c.lots.filter((l) => l.role === 'output');
        const role = (r: 'input' | 'output') => e?.lots.filter((l) => l.role === r).map((l) => l.tlc);
        if (c.cteChoice === 'transform') {
          expect(role('input')).toEqual(inputs.map((l) => l.tlc.value));
          expect(role('output')).toEqual(outputs.map((l) => l.tlc.value));
        } else {
          expect(e?.lots.map((l) => [l.role, l.tlc])).toEqual(outputs.map((l) => ['subject', l.tlc.value]));
        }
        for (const l of e?.lots ?? []) {
          const line = c.lots.find((x) => x.tlc.value === l.tlc);
          const product = ds.products.find((p) => p.sku === skuOf(l.tlc));
          const lb = toPounds(Number(line?.quantity.value), (line?.uom.value ?? '').toUpperCase(), product);
          if (lb.ok) expect(l.quantityLb).toBe(lb.value);
          else expect(l.quantityLb).toBeUndefined();
        }
        const loc = ds.locations.find((x) => x.name === c.locationName);
        expect(e?.locationId).toBe(loc?.id);
        // BFR-R2 / CHAT-R9.7: the GLN, else the id, so lookup().source resolves it
        expect(e?.kdes.tlc_source).toBe(loc?.gln || loc?.id);
        expect(e?.kdes.tlc_source).not.toBe('');
        expect(e?.sourceFormat).toBe('whatsapp');
        expect(e?.rawRef).toBe(`chat:${c.jobId}`);

        const known = new Set(ds.lots.map((l) => l.tlc));
        const newOut = outputs.filter((l) => !known.has(l.tlc.value)).map((l) => l.tlc.value);
        const newIn = inputs.filter((l) => !known.has(l.tlc.value)).map((l) => l.tlc.value);
        expect(delta.lots.filter((l) => !l.isOrphan).map((l) => l.tlc)).toEqual(newOut);
        for (const l of delta.lots.filter((x) => !x.isOrphan)) expect(l.sourceLocationId).toBe(loc?.id);
        expect(delta.lots.filter((l) => l.isOrphan).map((l) => l.tlc)).toEqual(newIn);
        expect(warnings.filter((w) => w.includes('orphan lot'))).toHaveLength(newIn.length);
      }),
    );
  });

  // Feature: chat-intake, Property 14: Event identity and confidence are content-derived
  it('CHAT-R9.7: event identity and confidence are content-derived', () => {
    fc.assert(
      fc.property(arbConfirmedCard(ds), fc.stringMatching(/^job_[a-z0-9]{6}$/), fc.nat(), (c, otherJob, rot) => {
        const run = (lots: typeof c.lots, jobId: string) => {
          const r = batchCardToEvents({ fields: c.fields, lots }, ctxFor(c.cteChoice, jobId));
          if (!r.ok) throw new Error(r.error.message);
          return r.value.delta.events[0];
        };
        const a = run(c.lots, c.jobId);
        expect(run(c.lots, c.jobId)?.id).toBe(a?.id);
        expect(run(c.lots, otherJob)?.id).toBe(a?.id);
        const rotate = <T,>(xs: T[]): T[] => (xs.length ? [...xs.slice(rot % xs.length), ...xs.slice(0, rot % xs.length)] : xs);
        const shuffled = [...rotate(c.lots.filter((l) => l.role === 'input')), ...rotate(c.lots.filter((l) => l.role === 'output')).reverse()];
        expect(run(shuffled, c.jobId)?.id).toBe(a?.id);

        const values = [...Object.values(c.fields), ...c.lots.flatMap((l) => [l.tlc, l.quantity, l.uom])];
        expect(a?.confidence).toBe(Math.min(...values.map((v) => (v.edited ? 1 : v.confidence))));
      }),
    );
  });

  // Feature: chat-intake, Property 15: The CTE choice must fit the lots
  it('CHAT-R9.6: the CTE choice must fit the lots', () => {
    fc.assert(
      fc.property(arbConfirmedCard(ds), (c) => {
        const wrong = c.cteChoice === 'transform' ? 'initial_pack' : 'transform';
        const r = batchCardToEvents({ fields: c.fields, lots: c.lots }, ctxFor(wrong, c.jobId));
        expect(r).toMatchObject({ ok: false, error: { code: 'BAD_VALUE', field: 'cteChoice' } });
      }),
    );
  });
});
