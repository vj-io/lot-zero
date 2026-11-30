// Properties ack-1..ack-5 (.kiro/specs/edi-997-ack/requirements.md). Runs at the global numRuns (vitest.setup.ts).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { build997, parse997, parseX12, readReceived, serialize856, serialize997, type Ack997, type Ack997Options, type Delimiters, type GroupAck } from './index';
import { arbAsn856 } from './testing/arbAsn856';
import { SAMPLE_ACK_OPTIONS } from './testing/ack-sample';

const SAMPLE = readFileSync(fileURLToPath(new URL('../../../samples/asn_856_synthetic.edi', import.meta.url)), 'utf8');
const SAMPLE_997 = readFileSync(fileURLToPath(new URL('../../../samples/ack_997_synthetic.edi', import.meta.url)), 'utf8');
const SAMPLE_D: Delimiters = { element: '*', component: '>', segment: '~' };

const digits = (min: number, max = min) => fc.stringMatching(new RegExp(`^[0-9]{${min},${max}}$`));
const arbOpts: fc.Arbitrary<Ack997Options> = fc.record({
  interchangeControlNumber: digits(9),
  groupControlNumber: digits(1, 9),
  setControlNumber: digits(4, 8),
  date: digits(8),
  time: digits(4),
});

/** Independent oracle: split the text with the delimiters and pick out header elements. */
function headers(text: string, d: Delimiters, id: string): string[][] {
  return text
    .split(d.segment)
    .map((s) => s.replace(/^\s+/, ''))
    .filter((s) => s.split(d.element)[0] === id)
    .map((s) => s.split(d.element).slice(1));
}

/** Rewrite ST02/SE02 of every set, so AK202 is checked against values other than the serializer's fixed 0001. */
function withSetControl(text: string, d: Delimiters, st02: string): string {
  return text
    .split(d.segment)
    .map((s) => {
      const [id, ...el] = s.split(d.element);
      const tid = (id ?? '').replace(/^\s+/, '');
      if (tid === 'ST') el[1] = st02;
      else if (tid === 'SE') el[1] = st02;
      else return s;
      return [id, ...el].join(d.element);
    })
    .join(d.segment);
}

/** ack-3 and ACK-R3.6 */
function expectConsistentAk9(g: GroupAck) {
  expect(g.received).toBe(g.sets.length);
  expect(g.accepted).toBe(g.sets.filter((s) => s.status === 'A' || s.status === 'E').length);
  expect(g.accepted).toBeLessThanOrEqual(g.received);
  if (g.accepted === 0) expect(g.status).toBe('R');
  else if (g.accepted < g.received) expect(g.status).toBe('P');
  else expect(['A', 'E']).toContain(g.status);
  if (g.status === 'A') expect(g.sets.every((s) => s.status === 'A') && g.codes.length === 0).toBe(true);
  for (const s of g.sets) {
    expect(s.codes.length).toBeLessThanOrEqual(5);
    if (s.notes.length) expect(s.codes).toContain('5');
  }
}

/** ack-1: serialize, parse back, compare. */
function expectRoundTrip(ack: Ack997): string {
  const text = serialize997(ack);
  if (!text.ok) throw new Error(`serialize997 refused a built acknowledgment: ${JSON.stringify(text.error)}`);
  expect(text.value.split('\n')[0]).toHaveLength(106);
  const back = parse997(text.value);
  expect(back).toEqual({ ok: true, value: { ack, warnings: [] } });
  return text.value;
}

/** One generated, serializable 856 as text, with a chosen ST02. */
const arbAsnText = fc
  .tuple(arbAsn856, digits(4, 9))
  .map(([{ asn, d }, st02]) => {
    const out = serialize856(asn, d);
    return out.ok ? { asn, d, st02, text: withSetControl(out.value, d, st02) } : undefined;
  });

describe('ack-1..ack-3 on generated 856s (ACK-R2, R3, R5, R6, R7)', () => {
  it('ACK-R2, R5, R6, R7.1: parse997(serialize997(build997(...))) is the same 997, acknowledging the 856 that was sent', () => {
    let checked = 0;
    fc.assert(
      fc.property(arbAsnText, arbOpts, (gen, opts) => {
        if (!gen) return; // the 856 serializer refused a colliding value; EDI-R2.2 is covered in x12.pbt.test.ts
        const { asn, d, st02, text } = gen;
        const received = readReceived(text);
        if (!received.ok) throw new Error(JSON.stringify(received.error));
        const parsed = parseX12(text);
        expect(parsed.ok).toBe(true);
        const built = build997(received.value, parsed, opts);
        if (!built.ok) throw new Error(JSON.stringify(built.error));
        const ack = built.value;
        checked++;

        // ack-1
        const out = expectRoundTrip(ack);
        expect(out.split('\n').filter(Boolean).every((l) => l.endsWith(d.segment))).toBe(true);

        // ack-2, from the text with an independent split
        const g = only(ack);
        const [gs] = headers(text, d, 'GS');
        expect([g.functionalId, g.groupControlNumber]).toEqual([gs?.[0], gs?.[5]]);
        expect(g.sets.map((s) => [s.setId, s.controlNumber])).toEqual(headers(text, d, 'ST').map((e) => [e[0], e[1]]));
        expect(g.sets.map((s) => s.controlNumber)).toEqual([st02]);
        expect(ack.delimiters).toEqual(d);
        expect([ack.interchange.senderId, ack.interchange.receiverId]).toEqual([asn.interchange.receiverId, asn.interchange.senderId]);
        expect([ack.group.senderId, ack.group.receiverId]).toEqual([gs?.[2], gs?.[1]]);
        expect([ack.interchange.controlNumber, ack.group.controlNumber, g.controlNumber]).toEqual([opts.interchangeControlNumber, opts.groupControlNumber, opts.setControlNumber]);
        expect(headers(out, d, 'AK2')).toEqual([['856', st02]]);
        // a clean generated 856 parses without warnings, so it is accepted
        expect(g.sets.map((s) => s.status)).toEqual(['A']);
        expect(g.status).toBe('A');
        expect([g.included, g.received, g.accepted]).toEqual([1, 1, 1]);

        // ack-3
        expectConsistentAk9(g);
      }),
    );
    expect(checked).toBeGreaterThan(20); // positive control: the main branch ran
  });

  it('ACK-R2.2, R3.3, R3.6: several sets in one group: AK2s follow the STs in order, only the first is mapped, the group is P', () => {
    let multi = 0;
    fc.assert(
      fc.property(arbAsnText, fc.uniqueArray(digits(4, 9), { minLength: 1, maxLength: 4 }), arbOpts, (gen, st02s, opts) => {
        if (!gen) return;
        const { d, text } = gen;
        // the text is ISA, GS, ST..SE, GE, IEA, one segment per line; repeat ST..SE with fresh control numbers
        const lines = text.split('\n').filter(Boolean);
        const set = lines.slice(2, -2);
        const sets = st02s.flatMap((n) => withSetControl(set.join('\n'), d, n).split('\n'));
        const ge = `GE${d.element}${st02s.length}${d.element}${headers(text, d, 'GE')[0]?.[1] ?? ''}${d.segment}`;
        const many = [...lines.slice(0, 2), ...sets, ge, lines[lines.length - 1]].join('\n') + '\n';
        const received = readReceived(many);
        if (!received.ok) throw new Error(JSON.stringify(received.error));
        const parsed = parseX12(many);
        const built = build997(received.value, parsed, opts);
        if (!built.ok) throw new Error(JSON.stringify(built.error));
        const g = only(built.value);
        if (st02s.length > 1) multi++;
        expect(g.sets.map((s) => s.controlNumber)).toEqual(st02s);
        expect(g.sets.map((s) => s.status)).toEqual(st02s.map((_, i) => (i === 0 ? 'A' : 'R')));
        expect(g.status).toBe(st02s.length > 1 ? 'P' : 'A');
        expect([g.included, g.received, g.accepted]).toEqual([st02s.length, st02s.length, 1]);
        expectConsistentAk9(g);
        expectRoundTrip(built.value);
      }),
    );
    expect(multi).toBeGreaterThan(20);
  });

  it('ACK-R6.2: a 997 value containing an active delimiter is refused, never emitted', () => {
    const doc = readReceived(SAMPLE);
    const parsed = parseX12(SAMPLE.replace('HL*4*2*I', 'HL*4*9*I')); // rejected, so the ack has AK3/AK4 values too
    if (!doc.ok) throw new Error('sample');
    const base = build997(doc.value, parsed, SAMPLE_ACK_OPTIONS);
    if (!base.ok) throw new Error('sample ack');
    const targets: ((a: Ack997, x: string) => void)[] = [
      (a, x) => (a.group.senderId += x),
      (a, x) => (a.interchange.receiverId = `A${x}`),
      (a, x) => (a.acks[0]!.functionalId += x),
      (a, x) => (a.acks[0]!.groupControlNumber += x),
      (a, x) => (a.acks[0]!.sets[0]!.setId += x),
      (a, x) => (a.acks[0]!.sets[0]!.controlNumber += x),
      (a, x) => (a.acks[0]!.sets[0]!.codes[0] += x),
      (a, x) => (a.acks[0]!.sets[0]!.notes[0]!.segmentId += x),
      (a, x) => (a.acks[0]!.sets[0]!.notes[0]!.elements[0]!.code += x),
      (a, x) => (a.acks[0]!.sets[0]!.notes[0]!.elements[0]!.badValue = `v${x}`),
    ];
    fc.assert(
      fc.property(
        fc.constantFrom<'element' | 'component' | 'segment'>('element', 'component', 'segment'),
        fc.nat(targets.length - 1),
        (which, t) => {
          const poisoned = structuredClone(base.value);
          targets[t]!(poisoned, poisoned.delimiters[which]);
          expect(serialize997(poisoned)).toMatchObject({ ok: false, error: { code: 'DELIMITER_COLLISION' } });
        },
      ),
    );
  });
});

function only(a: Ack997): GroupAck {
  const [g] = a.acks;
  if (!g || a.acks.length !== 1) throw new Error(`expected one 997 set, got ${a.acks.length}`);
  return g;
}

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
    fc.tuple(fc.nat(), fc.string({ maxLength: 8 })).map(([n, s]) => text.slice(0, n % (text.length + 1)) + s + text.slice(n % (text.length + 1))), // spliced garbage
  );

/** ack-4 body: whatever the input, no throw; a built acknowledgment is consistent and round-trips when it serializes. */
function acknowledgeAnything(text: string, opts: Ack997Options) {
  const received = readReceived(text);
  if (!received.ok) {
    expect(Number.isInteger(received.error.segmentIndex)).toBe(true);
    return;
  }
  const parsed = parseX12(text);
  const built = build997(received.value, parsed, opts);
  if (!built.ok) {
    expect(['NOTHING_TO_ACKNOWLEDGE', 'MISSING_ENVELOPE_FIELD']).toContain(built.error.code);
    return;
  }
  const ack = built.value;
  expect(ack.acks).toHaveLength(received.value.groups.length);
  ack.acks.forEach((g, i) => {
    expectConsistentAk9(g);
    expect(g.sets.map((s) => s.controlNumber)).toEqual(received.value.groups[i]?.sets.map((s) => s.controlNumber));
    if (!parsed.ok) expect(g.sets.every((s) => s.status === 'R')).toBe(true);
  });
  const out = serialize997(ack);
  if (!out.ok) {
    // a value copied from a corrupted file can collide with a delimiter or contain a line break
    expect(out.error.code).toBe('DELIMITER_COLLISION');
    return;
  }
  expect(parse997(out.value)).toEqual({ ok: true, value: { ack, warnings: [] } });
}

describe('ack-4 build totality (ACK-R1.3, ACK-R6.3)', () => {
  it('ACK-R1.3: mutations of the sample 856', () => {
    fc.assert(fc.property(mutate(SAMPLE, SAMPLE_D), arbOpts, acknowledgeAnything));
  });

  it('ACK-R1.3: mutations of generated 856s', () => {
    fc.assert(
      fc.property(
        arbAsnText.chain((g) => (g ? mutate(g.text, g.d) : fc.constant(''))),
        arbOpts,
        acknowledgeAnything,
      ),
    );
  });

  it('ACK-R1.3: arbitrary text after a valid ISA', () => {
    const isa = SAMPLE.split('\n')[0] as string;
    const unit = fc.constantFrom(...'ISAGSTEHLBN1*~>0123 \r\n-xZ'.split(''));
    fc.assert(fc.property(fc.string({ unit, maxLength: 400 }), arbOpts, (tail, opts) => acknowledgeAnything(isa + tail, opts)));
  });

  it('ACK-R2.4: build997 never throws on any outcome, including arbitrary ParseErrors', () => {
    const doc = readReceived(SAMPLE);
    if (!doc.ok) throw new Error('sample');
    const arbOutcome = fc.oneof(
      fc.record({ ok: fc.constant(true as const), value: fc.record({ warnings: fc.array(fc.record({ code: fc.constantFrom('UNKNOWN_SEGMENT' as const, 'EXTRA_TRANSACTION_SET' as const, 'MISSING_LOT' as const), message: fc.string(), segmentIndex: fc.option(fc.integer({ min: -5, max: 60 }), { nil: undefined }) })) }) }),
      fc.record({
        ok: fc.constant(false as const),
        error: fc.record({
          code: fc.constantFrom('UNBALANCED_ENVELOPE' as const, 'HL_PARENT_MISSING' as const, 'MISSING_REQUIRED_SEGMENT' as const, 'TOO_LARGE' as const, 'UNKNOWN_TRANSACTION_SET' as const),
          segmentIndex: fc.integer({ min: 0, max: 60 }),
          segmentId: fc.option(fc.string({ maxLength: 4 }), { nil: undefined }),
          message: fc.string(),
          element: fc.option(fc.record({ position: fc.integer({ min: 1, max: 9 }), reason: fc.constantFrom('missing' as const, 'invalid' as const) }), { nil: undefined }),
          missingSegmentId: fc.option(fc.string({ maxLength: 4 }), { nil: undefined }),
        }),
      }),
    );
    fc.assert(
      fc.property(arbOutcome, arbOpts, (outcome, opts) => {
        const r = build997(doc.value, outcome, opts);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        for (const g of r.value.acks) expectConsistentAk9(g);
        expectRoundTrip(r.value);
      }),
    );
  });
});

describe('ack-5 997 parser totality (ACK-R7.2)', () => {
  const outcome = (text: string) => {
    const r = parse997(text);
    if (!r.ok) {
      expect(Number.isInteger(r.error.segmentIndex) && r.error.segmentIndex >= 0).toBe(true);
      expect(typeof r.error.code).toBe('string');
    }
  };

  it('ACK-R7.2: arbitrary strings and bytes', () => {
    fc.assert(fc.property(fc.string({ maxLength: 600 }), outcome));
    fc.assert(fc.property(fc.uint8Array({ maxLength: 600 }), (b) => outcome(Buffer.from(b).toString('latin1'))));
  });

  it('ACK-R7.2: mutations of the sample 997', () => {
    fc.assert(fc.property(mutate(SAMPLE_997, SAMPLE_D), outcome));
  });
});

it('ACK-R8.1: the sample options are the documented ones', () => {
  expect(SAMPLE_ACK_OPTIONS).toEqual({ interchangeControlNumber: '000000901', groupControlNumber: '901', setControlNumber: '0901', date: '20261126', time: '0716' });
});
