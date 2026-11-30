import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asnToEvents } from './index';
import { ctx } from './testing/bfc-edi';
import { as850, as856, BASE_850, BASE_856, base856, core856, doc, interchange, group, IN, parse, tx, withCtt } from './testing/mut-doc';

// Properties added by the 2026-11-30 mutation sweep of the X12 parser (docs/PBT_FINDINGS.md).

const word = fc.stringMatching(/^[A-Z0-9]{1,8}$/);
const insertAt = <T>(a: readonly T[], k: number, ...xs: T[]): T[] => [...a.slice(0, k), ...xs, ...a.slice(k)];
const replaceAt = <T>(a: readonly T[], k: number, x: T): T[] => a.map((v, i) => (i === k ? x : v));

describe('EDI-R1.1: the first segment of a kind wins and a later one is reported, never silently taken', () => {
  const cases: [string, number, (w: string) => string][] = [
    ['BSN', 0, (w) => `BSN*00*ZQ${w}*20200101*0000`],
    ['TD5', 2, (w) => `TD5*B*2**M*ZQ${w}`],
    ['REF*BM', 3, (w) => `REF*BM*ZQ${w}`],
    ['DTM*011', 4, () => 'DTM*011*20200101*0101'],
    ['N3', 6, (w) => `N3*ZQ${w}`],
    ['N4', 7, () => 'N4*ZQA*ZQB*ZQC'],
    ['N1*SF', 7, (w) => `N1*SF*ZQ${w}*UL*0999900000099`],
    ['N1*ST', 8, (w) => `N1*ST*ZQ${w}*UL*0999900000099`],
    ['PRF', 10, (w) => `PRF*ZQ${w}`],
    ['LIN', 12, () => 'LIN*2*UP*099990004137'],
    ['SN1', 13, () => 'SN1*2*9*LB'],
    ['PID', 14, (w) => `PID*F****ZQ${w}`],
    ['CTT', 16, () => 'CTT*99'],
  ];

  it('EDI-R1.1: a duplicate BSN, TD5, REF*BM, DTM*011, N1, N3, N4, PRF, LIN, SN1, PID or CTT changes nothing but adds one warning', () => {
    const seen = new Map<string, number>();
    const base = as856(parse(doc(base856())));
    expect(base.warnings).toEqual([]);
    fc.assert(
      fc.property(fc.constantFrom(...cases), word, ([name, after, make], w) => {
        const dup = make(w);
        const inner = insertAt(base856(), after + 1, dup);
        const r = as856(parse(doc(inner)));
        seen.set(name, (seen.get(name) ?? 0) + 1);
        expect(core856(r.asn)).toEqual(core856(base.asn));
        expect(r.warnings).toEqual([expect.objectContaining({ code: 'UNKNOWN_SEGMENT', segmentIndex: IN + after + 1 })]);
        expect(r.warnings).toHaveLength(1);
        expect(r.asn.unknownSegments).toEqual([{ index: IN + after + 1, raw: dup }]);
      }),
    );
    for (const [name] of cases) expect(seen.get(name) ?? 0).toBeGreaterThan(0);
  });

  it('EDI-R4.1: a duplicate BEG or PID in an 850 is reported and the first one wins', () => {
    const base = as850(parse(doc([...BASE_850], '850')));
    const seen = { beg: 0, pid: 0 };
    fc.assert(
      fc.property(fc.constantFrom('beg', 'pid'), word, (which, w) => {
        const dup = which === 'beg' ? `BEG*00*SA*ZQ${w}**20200101` : `PID*F****ZQ${w}`;
        const after = which === 'beg' ? 0 : 2;
        seen[which]++;
        const r = as850(parse(doc(insertAt(BASE_850, after + 1, dup), '850')));
        const { unknownSegments: _a, ...got } = r.po;
        const { unknownSegments: _b, ...want } = base.po;
        expect(got).toEqual(want);
        expect(r.warnings).toEqual([expect.objectContaining({ code: 'UNKNOWN_SEGMENT', segmentIndex: IN + after + 1 })]);
        expect(r.po.unknownSegments).toEqual([{ index: IN + after + 1, raw: dup }]);
      }),
    );
    expect(seen.beg).toBeGreaterThan(0);
    expect(seen.pid).toBeGreaterThan(0);
  });

  it('EDI-R4.1: a PID before the first PO1 is reported, never attached and never throws; the later PID is the description', () => {
    fc.assert(
      fc.property(word, (w) => {
        const r = as850(parse(doc(['BEG*00*SA*PO-9**20261126', `PID*F****ZQ${w}`, 'PO1*1*10*CA', 'PID*F****DESC1', 'CTT*1'], '850')));
        expect(r.po.lines.map((l) => l.description)).toEqual(['DESC1']);
        expect(r.warnings).toEqual([expect.objectContaining({ code: 'UNKNOWN_SEGMENT', segmentIndex: IN + 1 })]);
      }),
    );
  });
});

describe('EDI-R3.2: a required element that is absent or unreadable is named', () => {
  it('EDI-R3.2: HL01, HL03, SN102 and SN103 errors carry the segment, the element position and the reason', () => {
    type Case = { at: number; seg: string; id: string; pos: number; reason: 'missing' | 'invalid' };
    const bad = fc.constantFrom('abc', '-5', '5e3', '1.', '.5', '5,0', '+5', '0x10');
    const cases = fc.oneof(
      fc.constantFrom<Case>(
        { at: 11, seg: 'HL*3*2*', id: 'HL', pos: 3, reason: 'missing' },
        { at: 11, seg: 'HL**2*I', id: 'HL', pos: 1, reason: 'missing' },
        { at: 13, seg: 'SN1*1*5*', id: 'SN1', pos: 3, reason: 'missing' },
        { at: 13, seg: 'SN1*1*5', id: 'SN1', pos: 3, reason: 'missing' },
        { at: 13, seg: 'SN1*1**CA', id: 'SN1', pos: 2, reason: 'missing' },
      ),
      bad.map((q): Case => ({ at: 13, seg: `SN1*1*${q}*CA`, id: 'SN1', pos: 2, reason: 'invalid' })),
    );
    const seen = new Set<string>();
    fc.assert(
      fc.property(cases, (c) => {
        seen.add(`${c.id}${c.pos}${c.reason}`);
        const r = parse(doc(withCtt(replaceAt([...BASE_856], c.at, c.seg))));
        expect(r).toMatchObject({
          ok: false,
          error: { code: 'MISSING_REQUIRED_SEGMENT', segmentIndex: IN + c.at, segmentId: c.id, element: { position: c.pos, reason: c.reason } },
        });
      }),
    );
    expect(seen.size).toBe(5); // HL03 missing, HL01 missing, SN103 missing, SN102 missing, SN102 invalid: every kind ran
  });

  it('EDI-R4.1: PO1 and BEG errors carry the segment, the element position and the reason; a missing BEG is named', () => {
    type Case = { at: number; seg: string | undefined; id: string; pos?: number; reason?: 'missing' | 'invalid'; missing?: string };
    const cases = fc.constantFrom<Case>(
      { at: 1, seg: 'PO1*1**CA', id: 'PO1', pos: 2, reason: 'missing' },
      { at: 1, seg: 'PO1*1*abc*CA', id: 'PO1', pos: 2, reason: 'invalid' },
      { at: 1, seg: 'PO1*1*10*', id: 'PO1', pos: 3, reason: 'missing' },
      { at: 1, seg: 'PO1*1*10', id: 'PO1', pos: 3, reason: 'missing' },
      { at: 0, seg: 'BEG*00*SA**', id: 'BEG', pos: 3, reason: 'missing' },
      { at: 0, seg: undefined, id: 'ST', missing: 'BEG' },
    );
    const seen = new Set<number>();
    fc.assert(
      fc.property(cases, (c, ) => {
        seen.add(c.at * 10 + (c.pos ?? 0) + (c.reason === 'invalid' ? 5 : 0) + (c.seg === undefined ? 100 : 0));
        const inner = c.seg === undefined ? BASE_850.filter((_, i) => i !== c.at) : replaceAt([...BASE_850], c.at, c.seg);
        const r = parse(doc(inner, '850'));
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.code).toBe('MISSING_REQUIRED_SEGMENT');
        expect(r.error.segmentId).toBe(c.id);
        expect(r.error.segmentIndex).toBe(c.seg === undefined ? 2 : IN + c.at);
        if (c.missing) expect(r.error.missingSegmentId).toBe(c.missing);
        else expect(r.error.element).toEqual({ position: c.pos, reason: c.reason });
      }),
    );
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });
});

describe('EDI-R3.3: a quantity must be a plain finite decimal', () => {
  it('EDI-R3.3: a digit string of any length is accepted exactly when its value is finite (no Infinity in SN102 or PO102)', () => {
    const seen = { finite: 0, infinite: 0 };
    fc.assert(
      fc.property(fc.integer({ min: 300, max: 400 }), fc.constantFrom('SN1', 'PO1'), (len, kind) => {
        const digits = '9'.repeat(len);
        const finite = Number.isFinite(Number(digits));
        seen[finite ? 'finite' : 'infinite']++;
        const r =
          kind === 'SN1'
            ? parse(doc(withCtt(replaceAt([...BASE_856], 13, `SN1*1*${digits}*CA`))))
            : parse(doc(['BEG*00*SA*PO-9**20261126', `PO1*1*${digits}*CA`, 'CTT*1'], '850'));
        if (finite) expect(r.ok).toBe(true);
        else expect(r).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT', element: { position: 2, reason: 'invalid' } } });
      }),
    );
    expect(seen.finite).toBeGreaterThan(0);
    expect(seen.infinite).toBeGreaterThan(0);
  });

  it('EDI-R1.1: LIN and PO1 qualifier/id pairs keep exactly the pairs with both parts present', () => {
    const q = fc.constantFrom('', 'UP', 'UK', 'VN', 'ZZ', '__proto__');
    const v = fc.constantFrom('', '0123', '99', 'AB');
    const pairsArb = fc.array(fc.tuple(q, v), { maxLength: 4 });
    let droppedEmptyId = 0;
    let oddTail = 0;
    fc.assert(
      fc.property(pairsArb, fc.boolean(), fc.constantFrom('LIN', 'PO1'), (ps, tail, kind) => {
        const flat = ps.flat();
        if (tail) flat.push('UP'); // a qualifier with no id element at all
        if (tail) oddTail++;
        if (ps.some(([a, b]) => a !== '' && b === '')) droppedEmptyId++;
        const want: Record<string, string> = Object.fromEntries(ps.filter(([a, b]) => a !== '' && b !== ''));
        if (kind === 'LIN') {
          const lin = ['LIN', '1', ...flat].join('*');
          const r = as856(parse(doc(withCtt(replaceAt([...BASE_856], 12, lin)))));
          expect(r.asn.orders[0]?.items[0]?.productIds).toEqual(want);
        } else {
          const po1 = ['PO1', '1', '10', 'CA', '', '', ...flat].join('*');
          const r = as850(parse(doc(['BEG*00*SA*PO-9**20261126', po1, 'CTT*1'], '850')));
          expect(r.po.lines[0]?.productIds).toEqual(want);
        }
      }),
    );
    expect(droppedEmptyId).toBeGreaterThan(0);
    expect(oddTail).toBeGreaterThan(0);
  });
});

describe('EDI-R3.2: HL structure', () => {
  it('EDI-R3.2: BSN after the first HL is not a BSN, and a segment after CTT never joins the last loop', () => {
    fc.assert(
      fc.property(word, (w) => {
        const moved = [...BASE_856.slice(1, 2), BASE_856[0], ...BASE_856.slice(2)];
        expect(parse(doc(withCtt(moved)))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT', missingSegmentId: 'BSN' } });
        const base = as856(parse(doc(base856())));
        const after = [...base856(), `REF*LT*ZQ${w}`];
        const r = as856(parse(doc(after)));
        expect(core856(r.asn)).toEqual(core856(base.asn));
        expect(r.warnings).toEqual([expect.objectContaining({ code: 'UNKNOWN_SEGMENT', segmentIndex: IN + after.length - 1 })]);
      }),
    );
  });

  it('EDI-R1.1: an item belongs to its nearest order loop, however deeply orders nest', () => {
    let nested = 0;
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3 }), (k) => {
        const inner: string[] = [...BASE_856.slice(0, 9)];
        let id = 2;
        let prev = 1;
        for (let i = 1; i <= k; i++) {
          const o = id++;
          inner.push(`HL*${o}*${prev}*O`, `PRF*PO-${i}`, `HL*${id++}*${o}*I`, 'LIN*1*UP*099990004120', 'SN1*1*5*CA', `REF*LT*L${i}`);
          prev = o;
        }
        if (k > 1) nested++;
        const r = as856(parse(doc(withCtt(inner))));
        expect(r.warnings).toEqual([]);
        expect(r.asn.orders.map((o) => [o.poNumber, o.items.map((it) => it.lot)])).toEqual(Array.from({ length: k }, (_, i) => [`PO-${i + 1}`, [`L${i + 1}`]]));
      }),
    );
    expect(nested).toBeGreaterThan(0);
  });

  it('EDI-R1.1: a third N1 ends the party, so its N3 never attaches to the ship-from or ship-to', () => {
    const seen = { SF: 0, ST: 0 };
    fc.assert(
      fc.property(fc.constantFrom('SF', 'ST'), fc.constantFrom('BY', 'BT', 'SU', 'SH'), word, (after, q, w) => {
        const third = [`N1*${q}*THIRD*UL*0999900000099`, `N3*ZQ${w}`];
        // BSN, HL1, TD5, REF, DTM, N1*SF (index 5), N1*ST (index 6), without the N3/N4 lines
        const head = BASE_856.slice(0, 9).filter((s) => !s.startsWith('N3') && !s.startsWith('N4'));
        const inner = after === 'SF' ? insertAt(head, 6, ...third) : insertAt(head, head.length, ...third);
        const full = [...inner, ...BASE_856.slice(9)];
        seen[after]++;
        const r = as856(parse(doc(withCtt(full))));
        expect(r.asn.shipment.shipFrom.address).toBeUndefined();
        expect(r.asn.shipment.shipTo.address).toBeUndefined();
        const thirdAt = full.indexOf(third[0] as string);
        expect(r.warnings.map((x) => x.segmentIndex)).toEqual([IN + thirdAt, IN + thirdAt + 1]);
      }),
    );
    expect(seen.SF).toBeGreaterThan(0);
    expect(seen.ST).toBeGreaterThan(0);
  });

  it('EDI-R3.4: extra shipment loops are preserved and reported, and CTT01 counts every HL including theirs', () => {
    const seen = { total: 0, mapped: 0, kids: 0 };
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 2 }),
        fc.constantFrom('total', 'mappedOnly'),
        (kids, ctt) => {
          const inner: string[] = [...BASE_856];
          let id = 4;
          for (const c of kids) {
            const s = id++;
            inner.push(`HL*${s}**S`, 'N1*SF*ZQ*UL*0999900000099', 'TD5*B*2**M*ZQ');
            for (let i = 0; i < c; i++) {
              inner.push(`HL*${id++}*${s}*I`, 'LIN*1*UP*099990004120', 'SN1*1*5*CA', 'REF*LT*ZQL');
              seen.kids++;
            }
          }
          const hls = inner.filter((x) => x.startsWith('HL*')).length;
          const mapped = 3;
          const cttAt = IN + inner.length;
          const full = [...inner, `CTT*${ctt === 'total' ? hls : mapped}`];
          seen[ctt === 'total' ? 'total' : 'mapped']++;
          const r = as856(parse(doc(full)));
          const regionStart = IN + BASE_856.length;
          const region = Array.from({ length: cttAt - regionStart }, (_, i) => regionStart + i);
          const warned = r.warnings.filter((w) => w.code === 'UNKNOWN_SEGMENT' && w.segmentIndex !== undefined).map((w) => w.segmentIndex);
          expect(warned).toEqual(region); // every segment of every extra loop, HL included
          expect(r.asn.unknownSegments.map((u) => u.index)).toEqual(region);
          expect(r.warnings.filter((w) => w.code === 'UNKNOWN_SEGMENT' && w.segmentIndex === undefined)).toHaveLength(1);
          const cttWarn = r.warnings.filter((w) => w.code === 'CTT_COUNT_MISMATCH');
          if (ctt === 'total') expect(cttWarn).toEqual([]);
          else expect(cttWarn.map((w) => w.segmentIndex)).toEqual([cttAt]);
          expect(r.asn.orders[0]?.items).toHaveLength(1); // only the first shipment's item is mapped
        },
      ),
    );
    expect(seen.total).toBeGreaterThan(0);
    expect(seen.mapped).toBeGreaterThan(0);
    expect(seen.kids).toBeGreaterThan(0);
  });

  it('EDI-R3.4: an item under an extra shipment loop does not use up its order ancestor\'s lot', () => {
    fc.assert(
      fc.property(word, (w) => {
        const inner = [
          ...BASE_856.slice(0, 9),
          'HL*2*1*O',
          'PRF*PO-1',
          `REF*LT*ZQ${w}`, // 11
          'HL*3*2*S',
          'N1*SF*X*UL*0999900000099',
          'HL*4*3*I',
          'LIN*1*UP*099990004120',
          'SN1*1*5*CA',
        ];
        const r = as856(parse(doc(withCtt(inner))));
        expect(r.asn.orders[0]?.items).toEqual([]);
        expect(r.warnings.map((x) => x.segmentIndex).filter((i) => i !== undefined)).toEqual([11, 12, 13, 14, 15, 16].map((i) => IN + i));
      }),
    );
  });
});

describe('BFC-R3: lot inheritance is nearest-first and every REF*LT is either used or reported', () => {
  const lotTag = fc.stringMatching(/^[A-Z]{3}$/);
  const arbTree = fc.record({
    tag: lotTag,
    lotS: fc.boolean(),
    lotO: fc.boolean(),
    packs: fc.array(fc.record({ parent: fc.nat(), lot: fc.boolean() }), { maxLength: 3 }),
    items: fc.array(fc.record({ parent: fc.nat(), own: fc.constantFrom('none', 'empty', 'lot') }), { minLength: 1, maxLength: 4 }),
  });

  it('BFC-R3: an item takes its own REF*LT, else the nearest ancestor lot (pack, pack, order, shipment); unused ancestor lots and empty REF*LT are reported (EDI-R1.1)', () => {
    const seen = { viaPack: 0, viaOrder: 0, viaShipment: 0, nearestBeatsFarther: 0, emptyOwnInherits: 0, unusedLot: 0, deepPack: 0 };
    fc.assert(
      fc.property(arbTree, (t) => {
        interface Node { id: number; parent?: number; lot?: string; lotAt?: number; level: string }
        const nodes = new Map<number, Node>();
        const inner: string[] = [];
        const push = (s: string) => {
          inner.push(s);
          return IN + inner.length - 1;
        };
        for (const s of BASE_856.slice(0, 9)) push(s);
        const sNode: Node = { id: 1, level: 'S' };
        if (t.lotS) {
          sNode.lot = `${t.tag}-S`;
          sNode.lotAt = push(`REF*LT*${sNode.lot}`);
        }
        nodes.set(1, sNode);
        push('HL*2*1*O');
        push('PRF*PO-1');
        const oNode: Node = { id: 2, parent: 1, level: 'O' };
        if (t.lotO) {
          oNode.lot = `${t.tag}-O`;
          oNode.lotAt = push(`REF*LT*${oNode.lot}`);
        }
        nodes.set(2, oNode);
        const ids = [2];
        t.packs.forEach((p, i) => {
          const id = 3 + i;
          const parent = ids[p.parent % ids.length] as number;
          push(`HL*${id}*${parent}*P`);
          const n: Node = { id, parent, level: 'P' };
          if (p.lot) {
            n.lot = `${t.tag}-P${i}`;
            n.lotAt = push(`REF*LT*${n.lot}`);
          }
          nodes.set(id, n);
          ids.push(id);
        });
        const used = new Set<number>();
        const warn: number[] = [];
        const wantLots: (string | undefined)[] = [];
        t.items.forEach((it, i) => {
          const id = 3 + t.packs.length + i;
          const parent = ids[it.parent % ids.length] as number;
          push(`HL*${id}*${parent}*I`);
          push('LIN*1*UP*099990004120');
          push('SN1*1*5*CA');
          let own: string | undefined;
          if (it.own === 'lot') {
            own = `${t.tag}-I${i}`;
            push(`REF*LT*${own}`);
          } else if (it.own === 'empty') warn.push(push('REF*LT*'));
          const chain: Node[] = [];
          for (let a: Node | undefined = nodes.get(parent); a; a = a.parent === undefined ? undefined : nodes.get(a.parent)) chain.push(a);
          const withLot = chain.filter((a) => a.lot !== undefined);
          if (own !== undefined) wantLots.push(own);
          else {
            const near = withLot[0];
            wantLots.push(near?.lot);
            if (near?.lotAt !== undefined) used.add(near.lotAt);
            if (near) seen[near.level === 'P' ? 'viaPack' : near.level === 'O' ? 'viaOrder' : 'viaShipment']++;
            if (withLot.length > 1) seen.nearestBeatsFarther++;
            if (it.own === 'empty' && near) seen.emptyOwnInherits++;
            if (chain.filter((a) => a.level === 'P').length > 1) seen.deepPack++;
          }
        });
        for (const n of nodes.values())
          if (n.lotAt !== undefined && !used.has(n.lotAt)) {
            warn.push(n.lotAt);
            seen.unusedLot++;
          }
        const r = as856(parse(doc(withCtt(inner))));
        expect(r.asn.orders[0]?.items.map((x) => x.lot)).toEqual(wantLots);
        expect(r.warnings.every((w) => w.code === 'UNKNOWN_SEGMENT')).toBe(true);
        expect(r.warnings.map((w) => w.segmentIndex).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(warn.sort((a, b) => a - b));
      }),
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });
});

describe('BFC-R2: the event id changes with each part that identifies a shipment line (EDI-R5.2)', () => {
  const part = fc.stringMatching(/^[A-Z0-9:]{1,8}$/);
  interface Parts { sender: string; ctl: string; st02: string; bsn: string; hl: string }
  const arbParts: fc.Arbitrary<Parts> = fc.record({
    sender: fc.stringMatching(/^[A-Z0-9]{1,15}$/),
    ctl: fc.stringMatching(/^[0-9]{9}$/),
    st02: part,
    bsn: part,
    hl: fc.stringMatching(/^[0-9]{1,3}$/).filter((s) => s !== '1' && s !== '2' && !/^0+[12]?$/.test(s) && Number(s) > 2),
  });
  const ids = (p: Parts) => {
    const inner = withCtt(replaceAt(replaceAt([...BASE_856], 0, `BSN*00*${p.bsn}*20261126*0715`), 11, `HL*${p.hl}*2*I`));
    const r = as856(parse(interchange([group([tx(inner, '856', p.st02)])], { sender: p.sender, ctl: p.ctl })));
    return { asn: r.asn, ids: asnToEvents(r.asn, ctx()).events.map((e) => e.id) };
  };
  const fields: (keyof Parts)[] = ['sender', 'ctl', 'st02', 'bsn', 'hl'];

  it('BFC-R2: changing only the sender, ISA13, ST02, BSN02 or the item HL id changes the event id; the same input repeats it; ST02 is read from ST02', () => {
    const seen = new Map<string, number>();
    fc.assert(
      fc.property(arbParts, arbParts, fc.constantFrom(...fields), (a, b, f) => {
        fc.pre(a[f] !== b[f]);
        const changed = { ...a, [f]: b[f] };
        const base = ids(a);
        seen.set(f, (seen.get(f) ?? 0) + 1);
        expect(base.ids).toHaveLength(1);
        expect(base.asn.stControlNumber).toBe(a.st02);
        expect(ids(a).ids).toEqual(base.ids);
        expect(ids(changed).ids[0]).not.toBe(base.ids[0]);
      }),
    );
    for (const f of fields) expect(seen.get(f) ?? 0).toBeGreaterThan(0);
  });

  it('BFC-R2: parts that contain ":" cannot be shifted from one field to the next to collide', () => {
    fc.assert(
      fc.property(word, word, word, (a, b, c) => {
        const base: Parts = { sender: 'HOLLOWCREEK', ctl: '000000412', st02: 'S', bsn: 'B', hl: '3' };
        const x = ids({ ...base, st02: `${a}:${b}`, bsn: c }).ids[0];
        const y = ids({ ...base, st02: a, bsn: `${b}:${c}` }).ids[0];
        expect(x).toBeDefined();
        expect(x).not.toBe(y);
      }),
    );
  });
});
