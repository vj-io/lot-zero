import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asnToEvents, parseX12, serialize856, type Delimiters } from './index';
import { arbAsn856, stripProvenance } from './testing/arbAsn856';

const SAMPLE = readFileSync(fileURLToPath(new URL('../../../samples/asn_856_synthetic.edi', import.meta.url)), 'utf8');
const SAMPLE_D: Delimiters = { element: '*', component: '>', segment: '~' };

/** Independent oracle: does any string in the document (or any object key) contain an active delimiter or line break? */
function collides(v: unknown, d: Delimiters): boolean {
  if (typeof v === 'string') return [d.element, d.component, d.segment].some((c) => v.includes(c)) || /[\r\n]/.test(v);
  if (Array.isArray(v)) return v.some((x) => collides(x, d));
  if (v && typeof v === 'object') return Object.entries(v).some(([k, x]) => collides(k, d) || collides(x, d));
  return false;
}

describe('PBT 1: X12 round-trip (EDI-R2)', () => {
  it('EDI-R2: parse(serialize(asn)) equals asn, or the serializer refuses a colliding value', () => {
    let roundTripped = 0;
    let refused = 0;
    fc.assert(
      fc.property(arbAsn856, ({ asn, d }) => {
        const out = serialize856(asn, d);
        if (collides(asn, d)) {
          refused++;
          expect(out).toMatchObject({ ok: false, error: { code: 'DELIMITER_COLLISION' } });
          return;
        }
        expect(out.ok).toBe(true);
        if (!out.ok) return;
        roundTripped++;
        expect(out.value.split('\n')[0]).toHaveLength(106);
        const back = parseX12(out.value);
        expect(back.ok).toBe(true);
        if (!back.ok || back.value.kind !== '856') throw new Error('not an 856');
        expect(back.value.warnings).toEqual([]); // SE01, CTT01, GE, IEA recomputed correctly
        expect(stripProvenance(back.value.asn)).toEqual(asn);
      }),
    );
    // positive control: the round-trip branch dominates. The refusal branch gets its own
    // property below, so its count no longer depends on how many random documents collide.
    expect(roundTripped).toBeGreaterThan(20);
    expect(roundTripped + refused).toBeGreaterThan(0);
  });

  it('EDI-R2.2: a value containing an active delimiter is refused, never emitted', () => {
    fc.assert(
      fc.property(
        arbAsn856,
        fc.constantFrom<'element' | 'component' | 'segment'>('element', 'component', 'segment'),
        fc.nat(),
        ({ asn, d }, which, pick) => {
          const items = asn.orders.flatMap((o) => o.items);
          fc.pre(items.length > 0);
          const target = items[pick % items.length];
          if (!target) return;
          const poisoned = structuredClone(asn);
          const victim = poisoned.orders.flatMap((o) => o.items)[pick % items.length];
          if (!victim) return;
          victim.lot = `${target.lot ?? 'TLC'}${d[which]}X`;
          expect(serialize856(poisoned, d)).toMatchObject({ ok: false, error: { code: 'DELIMITER_COLLISION' } });
        },
      ),
    );
  });
});

describe('PBT 2: parser totality (EDI-R3.1)', () => {
  const outcome = (text: string) => {
    const r = parseX12(text);
    if (r.ok) {
      if (r.value.kind === '856') asnToEvents(r.value.asn, { tenantId: 't', fileName: 'f', locations: [], products: [] });
      return;
    }
    expect(typeof r.error.segmentIndex).toBe('number');
    expect(Number.isInteger(r.error.segmentIndex) && r.error.segmentIndex >= 0).toBe(true);
    expect(typeof r.error.code).toBe('string');
  };

  it('EDI-R3.1: arbitrary strings', () => {
    fc.assert(fc.property(fc.string({ maxLength: 600 }), outcome));
    fc.assert(fc.property(fc.string({ unit: 'binary', maxLength: 600 }), outcome));
  });

  it('EDI-R3.1: arbitrary bytes decoded as latin1', () => {
    fc.assert(fc.property(fc.uint8Array({ maxLength: 600 }), (b) => outcome(Buffer.from(b).toString('latin1'))));
  });

  it('EDI-R3.1: a valid ISA followed by arbitrary text', () => {
    const isa = SAMPLE.split('\n')[0] as string;
    fc.assert(fc.property(fc.string({ unit: fc.constantFrom(...'ISAGSTEHLBN1*~>0123 \r\n-xZ'.split('')), maxLength: 400 }), (tail) => outcome(isa + tail)));
  });

  const mutate = (text: string, d: Delimiters) =>
    fc.oneof(
      fc.nat(text.length).map((n) => text.slice(0, n)), // truncation
      fc.nat().map((n) => {
        const segs = text.split(d.segment);
        segs.splice(n % segs.length, 1);
        return segs.join(d.segment);
      }), // deleted segment
      fc.nat().map((n) => {
        const segs = text.split(d.segment);
        const i = n % segs.length;
        segs.splice(i, 0, segs[i] as string);
        return segs.join(d.segment);
      }), // duplicated segment
      fc.constantFrom('|', '+', '^', '!', '#').map((c) => text.replaceAll(d.element, c)), // swapped element delimiter
      fc.constantFrom('|', '+', '^', '!', '#').map((c) => text.replaceAll(d.segment, c)), // swapped segment delimiter
      fc.tuple(fc.nat(), fc.string({ maxLength: 8 })).map(([n, s]) => text.slice(0, n % (text.length + 1)) + s + text.slice(n % (text.length + 1))), // splice garbage
    );

  it('EDI-R3.1: mutations of the sample file', () => {
    fc.assert(fc.property(mutate(SAMPLE, SAMPLE_D), outcome));
  });

  it('EDI-R3.1: mutations of generated valid documents', () => {
    fc.assert(
      fc.property(
        arbAsn856.chain(({ asn, d }) => {
          const out = serialize856(asn, d);
          return out.ok ? mutate(out.value, d) : fc.constant('');
        }),
        outcome,
      ),
    );
  });
});
