import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_SEGMENTS, parseEnvelope, parseX12, tokenize } from './index';
import { as850, as856, BASE_850, base856, D, doc, group, interchange, isa, IN, parse, text, tx, withCtt } from './testing/mut-doc';

// Properties added by the 2026-11-30 mutation sweep of the X12 parser (docs/PBT_FINDINGS.md).
// Each one kills the survivors named in its comment and counts the branch it exercises.

const alnum = fc.stringMatching(/^[A-Z0-9]{1,8}$/);
/** a base 856 with 1-4 items, so the segment count varies */
const arbInner = fc.integer({ min: 0, max: 3 }).map((extra) =>
  withCtt([
    ...base856().filter((s) => !s.startsWith('CTT')),
    ...Array.from({ length: extra }, (_, i) => [`HL*${4 + i}*2*I`, 'LIN*1*UP*099990004120', 'SN1*1*5*CA', `REF*LT*TLC-X${i}`]).flat(),
  ]),
);
/** positions of the 16 element separators of a 106-character ISA (X12 fixed widths 2,10,2,10,2,15,2,15,6,4,1,5,9,1,1,1) */
const ISA_SEPARATORS = [3, 6, 17, 20, 31, 34, 50, 53, 69, 76, 81, 83, 89, 99, 101, 103];

describe('EDI-R3.1: the ISA is read by fixed position', () => {
  it('EDI-R3.1: a wrong character at any of the 16 ISA separator positions is BAD_DELIMITERS', () => {
    const hit = new Set<number>();
    fc.assert(
      fc.property(fc.constantFrom(...ISA_SEPARATORS), fc.constantFrom('|', '^', '+', ':', '!', '#', ' ', 'A', '7'), (pos, c) => {
        const t = text(interchange([group([tx(base856())])]));
        const bad = t.slice(0, pos) + c + t.slice(pos + 1);
        const r = parseX12(bad);
        hit.add(pos);
        expect(r).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS', segmentIndex: 0, segmentId: 'ISA' } });
      }),
    );
    expect(hit.size).toBe(ISA_SEPARATORS.length); // positive control: every position was damaged at least once
  });

  it('EDI-R3.1: a letter, digit, space or tab as component separator or segment terminator is BAD_DELIMITERS', () => {
    let atComponent = 0;
    let atTerminator = 0;
    fc.assert(
      fc.property(fc.constantFrom(104, 105), fc.constantFrom('A', 'z', '0', '9', ' ', '\t'), (pos, c) => {
        const t = text(interchange([group([tx(base856())])]));
        if (pos === 104) atComponent++;
        else atTerminator++;
        expect(parseX12(t.slice(0, pos) + c + t.slice(pos + 1))).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS' } });
      }),
    );
    expect(atComponent).toBeGreaterThan(0);
    expect(atTerminator).toBeGreaterThan(0);
  });

  it('EDI-R3.1: 106 characters is long enough (then a missing IEA), 105 is ISA_TOO_SHORT, a non-ISA start is BAD_DELIMITERS', () => {
    const arbSender = fc.stringMatching(/^[A-Z0-9]{1,15}$/);
    const arbCtl = fc.stringMatching(/^[0-9]{9}$/);
    let notIsa = 0;
    fc.assert(
      fc.property(arbSender, arbCtl, fc.stringMatching(/^[A-Z]{3}$/), (sender, ctl, three) => {
        const full = `${isa(sender, ctl)}~`;
        expect(full).toHaveLength(106);
        expect(parseX12(full)).toMatchObject({ ok: false, error: { code: 'UNBALANCED_ENVELOPE', segmentIndex: 0 } });
        expect(parseX12(full.slice(0, 105))).toMatchObject({ ok: false, error: { code: 'ISA_TOO_SHORT' } });
        if (three !== 'ISA') {
          notIsa++;
          expect(parseX12(`${three}${full.slice(3)}`)).toMatchObject({ ok: false, error: { code: 'BAD_DELIMITERS', segmentIndex: 0 } });
        }
      }),
    );
    expect(notIsa).toBeGreaterThan(0);
  });

  it('EDI-R3.1: parseEnvelope refuses a first segment that is not ISA, and an empty list', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Z]{2,3}$/).filter((s) => s !== 'ISA'), (id) => {
        const segs = tokenize(text(interchange([group([tx(base856())])])), D);
        const first = segs[0];
        if (!first) throw new Error('no ISA');
        expect(parseEnvelope([{ ...first, id }, ...segs.slice(1)])).toMatchObject({ ok: false, error: { code: 'ISA_TOO_SHORT', segmentIndex: 0 } });
        expect(parseEnvelope([])).toMatchObject({ ok: false, error: { code: 'ISA_TOO_SHORT', segmentIndex: 0 } });
      }),
    );
  });
});

describe('EDI-R3.1: a broken envelope is reported at the right segment', () => {
  type Kind = 'noIEA' | 'noGEIEA' | 'noSEGEIEA' | 'secondIsa' | 'noGS' | 'dupST' | 'noGE' | 'noSE' | 'noSEGE';
  const kinds: Kind[] = ['noIEA', 'noGEIEA', 'noSEGEIEA', 'secondIsa', 'noGS', 'dupST', 'noGE', 'noSE', 'noSEGE'];

  it('EDI-R3.1: UNBALANCED_ENVELOPE names the segment index, segment id and the missing or misplaced segment', () => {
    const seen = new Map<Kind, number>();
    fc.assert(
      fc.property(arbInner, fc.constantFrom(...kinds), fc.nat(), (inner, kind, pick) => {
        const segs = interchange([group([tx(inner)])]);
        const n = segs.length; // SE = n-3, GE = n-2, IEA = n-1
        let out = segs;
        let want: { index: number; id: string; msg: RegExp };
        switch (kind) {
          case 'noIEA':
            out = segs.slice(0, -1);
            want = { index: n - 2, id: 'GE', msg: /Missing IEA/ };
            break;
          case 'noGEIEA':
            out = segs.slice(0, -2);
            want = { index: n - 3, id: 'SE', msg: /Missing GE/ };
            break;
          case 'noSEGEIEA':
            out = segs.slice(0, -3);
            want = { index: n - 4, id: 'CTT', msg: /Missing SE/ };
            break;
          case 'secondIsa': {
            const k = 1 + (pick % (n - 1));
            out = [...segs.slice(0, k), 'ISA*00', ...segs.slice(k)];
            want = { index: k, id: 'ISA', msg: /Second ISA/ };
            break;
          }
          case 'noGS':
            out = segs.filter((_, i) => i !== 1);
            want = { index: 1, id: 'ST', msg: /ST outside a GS group/ };
            break;
          case 'dupST': {
            const k = IN + (pick % (n - 3 - IN + 1)); // inside the set, before its SE
            out = [...segs.slice(0, k), 'ST*856*0002', ...segs.slice(k)];
            want = { index: k, id: 'ST', msg: /ST inside an open transaction set/ };
            break;
          }
          case 'noGE':
            out = segs.filter((_, i) => i !== n - 2);
            want = { index: n - 2, id: 'IEA', msg: /IEA before GE/ };
            break;
          case 'noSE':
            out = segs.filter((_, i) => i !== n - 3);
            want = { index: n - 3, id: 'GE', msg: /GE before SE/ };
            break;
          case 'noSEGE':
            out = segs.filter((_, i) => i !== n - 3 && i !== n - 2);
            want = { index: n - 3, id: 'IEA', msg: /IEA before SE/ };
            break;
        }
        seen.set(kind, (seen.get(kind) ?? 0) + 1);
        const r = parse(out);
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.code).toBe('UNBALANCED_ENVELOPE');
        expect(r.error.segmentIndex).toBe(want.index);
        expect(r.error.segmentId).toBe(want.id);
        expect(r.error.message).toMatch(want.msg);
      }),
    );
    for (const k of kinds) expect(seen.get(k) ?? 0).toBeGreaterThan(0); // positive control: every damage kind ran
  });
});

describe('EDI-R3.2: count and control-number checks are warnings with their own segment index', () => {
  type Target = 'none' | 'SE01' | 'SE02' | 'GE01' | 'GE02' | 'IEA01' | 'IEA02';
  const targets: Target[] = ['none', 'SE01', 'SE02', 'GE01', 'GE02', 'IEA01', 'IEA02'];

  it('EDI-R3.2: g groups of 1-2 sets: correct counts give no warning, one wrong element gives exactly one, at its segment', () => {
    const counts = new Map<Target, number>();
    let multiGroup = 0;
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 2 }), { minLength: 1, maxLength: 3 }),
        fc.constantFrom(...targets),
        fc.nat(),
        fc.nat(),
        fc.constantFrom('9', '', 'X'),
        (txPerGroup, target, gPick, tPick, junk) => {
          const tg = gPick % txPerGroup.length;
          const tt = tPick % (txPerGroup[tg] as number);
          const segs: string[] = [isa()];
          const at: Record<string, number> = {};
          const wrong = (correct: string) => (junk === '9' ? `${correct}9` : junk);
          txPerGroup.forEach((nTx, g) => {
            const gs06 = String(100 + g);
            segs.push(`GS*SH*A*B*20261126*0715*${gs06}*X*004010`);
            for (let t = 0; t < nTx; t++) {
              const st02 = String(1000 + t);
              const inner = base856();
              const hit = g === tg && t === tt;
              const se01 = hit && target === 'SE01' ? wrong(String(inner.length + 2)) : String(inner.length + 2);
              const se02 = hit && target === 'SE02' ? wrong(st02) : st02;
              segs.push(`ST*856*${st02}`, ...inner);
              if (hit) at.SE = segs.length;
              segs.push(`SE*${se01}*${se02}`);
            }
            const ge01 = g === tg && target === 'GE01' ? wrong(String(nTx)) : String(nTx);
            const ge02 = g === tg && target === 'GE02' ? wrong(gs06) : gs06;
            if (g === tg) at.GE = segs.length;
            segs.push(`GE*${ge01}*${ge02}`);
          });
          at.IEA = segs.length;
          segs.push(`IEA*${target === 'IEA01' ? wrong(String(txPerGroup.length)) : txPerGroup.length}*${target === 'IEA02' ? wrong('000000412') : '000000412'}`);
          const r = as856(parse(segs));
          const got = r.warnings.filter((w) => w.code !== 'EXTRA_TRANSACTION_SET').map((w) => ({ code: w.code, segmentIndex: w.segmentIndex }));
          counts.set(target, (counts.get(target) ?? 0) + 1);
          if (txPerGroup.length > 1) multiGroup++;
          if (target === 'none') {
            expect(got).toEqual([]);
            return;
          }
          const seg = target.startsWith('SE') ? at.SE : target.startsWith('GE') ? at.GE : at.IEA;
          expect(got).toEqual([{ code: target === 'SE01' ? 'SE_COUNT_MISMATCH' : 'CONTROL_NUMBER_MISMATCH', segmentIndex: seg }]);
        },
      ),
    );
    for (const t of targets) expect(counts.get(t) ?? 0).toBeGreaterThan(0);
    expect(multiGroup).toBeGreaterThan(0);
  });

  it('EDI-R3.2: an empty group warns unless its GE01 is 0 (an empty GE01 is not a zero)', () => {
    const seen = { empty: 0, zero: 0, one: 0 };
    fc.assert(
      fc.property(fc.constantFrom('', '0', '1'), (v) => {
        const segs = [
          isa(),
          'GS*SH*A*B*20261126*0715*77*X*004010',
          `GE*${v}*77`,
          ...group([tx(base856())]),
          'IEA*2*000000412',
        ];
        seen[v === '' ? 'empty' : v === '0' ? 'zero' : 'one']++;
        const r = as856(parse(segs));
        expect(r.warnings.map((w) => w.code)).toEqual(v === '0' ? [] : ['CONTROL_NUMBER_MISMATCH']);
        if (v !== '0') expect(r.warnings[0]?.segmentIndex).toBe(2);
      }),
    );
    expect(seen.empty).toBeGreaterThan(0);
    expect(seen.zero).toBeGreaterThan(0);
    expect(seen.one).toBeGreaterThan(0);
  });
});

describe('EDI-R3.4: segments outside a transaction set are reported and never mapped', () => {
  it('EDI-R3.4: a stray segment before ST, between SE and GE, or after IEA warns at its index and leaves the set alone', () => {
    const seen = { beforeST: 0, afterSE: 0, afterIEA: 0 };
    fc.assert(
      fc.property(fc.constantFrom('beforeST', 'afterSE', 'afterIEA'), fc.stringMatching(/^XQ[0-9]$/), (where, stray) => {
        const segs = interchange([group([tx(base856())])]);
        const n = segs.length;
        const k = where === 'beforeST' ? 2 : where === 'afterSE' ? n - 2 : n;
        const out = [...segs.slice(0, k), `${stray}*1`, ...segs.slice(k)];
        seen[where]++;
        const r = as856(parse(out));
        expect(r.warnings).toEqual([expect.objectContaining({ code: 'UNKNOWN_SEGMENT', segmentIndex: k, message: expect.stringMatching(/outside a transaction set/) })]);
        expect(r.warnings).toHaveLength(1);
        expect(r.asn.unknownSegments).toEqual([]); // not appended to the body of the set
      }),
    );
    expect(seen.beforeST).toBeGreaterThan(0);
    expect(seen.afterSE).toBeGreaterThan(0);
    expect(seen.afterIEA).toBeGreaterThan(0);
  });

  it('EDI-R3.4: warnings from the envelope come before warnings from the 856 or 850 body', () => {
    fc.assert(
      fc.property(fc.constantFrom('856', '850'), (set) => {
        const inner =
          set === '856'
            ? [...base856().slice(0, 5), 'XX*1', ...base856().slice(5)]
            : ['BEG*00*SA*PO-9**20261126', 'XX*1', 'PO1*1*10*CA', 'CTT*1'];
        const segs = interchange([group([tx(inner, set)])]);
        const n = segs.length;
        const out = [...segs.slice(0, n - 2), 'XQ*1', ...segs.slice(n - 2)]; // stray after SE: index n-2
        const r = parse(out);
        const v = set === '856' ? as856(r) : as850(r);
        const idx = v.warnings.map((w) => w.segmentIndex);
        expect(idx).toEqual([n - 2, set === '856' ? IN + 5 : IN + 1]);
      }),
    );
  });

  it('EDI-R3.4: a transaction set other than 856 or 850 is UNKNOWN_TRANSACTION_SET at the ST segment', () => {
    let shifted = 0;
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9]{3}$/).filter((s) => s !== '856' && s !== '850'), fc.integer({ min: 0, max: 3 }), (set, strays) => {
        const segs = interchange([group([tx(['XX*1'], set)])]);
        const out = [...segs.slice(0, 2), ...Array.from({ length: strays }, () => 'XQ*1'), ...segs.slice(2)];
        if (strays > 0) shifted++;
        expect(parse(out)).toMatchObject({ ok: false, error: { code: 'UNKNOWN_TRANSACTION_SET', segmentIndex: 2 + strays, segmentId: 'ST' } });
      }),
    );
    expect(shifted).toBeGreaterThan(0);
  });

  it('EDI-R3.4: a group with no transaction set is MISSING_REQUIRED_SEGMENT ST', () => {
    expect(parse(interchange([group([])]))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT', segmentId: 'ST', segmentIndex: 0 } });
  });
});

describe('EDI-R3.3: the segment cap', () => {
  it('EDI-R3.3: exactly MAX_SEGMENTS segments parse, one more is TOO_LARGE with segmentIndex MAX_SEGMENTS', () => {
    const seen = { under: 0, at: 0, over: 0 };
    fc.assert(
      fc.property(fc.constantFrom(-1, 0, 1), (delta) => {
        const segs = interchange([group([tx(base856())])]);
        const total = MAX_SEGMENTS + delta;
        const out = [...segs, ...Array.from({ length: total - segs.length }, () => 'XQ*1')];
        const r = parse(out);
        if (delta === 1) {
          seen.over++;
          expect(r).toMatchObject({ ok: false, error: { code: 'TOO_LARGE', segmentIndex: MAX_SEGMENTS } });
        } else {
          seen[delta === 0 ? 'at' : 'under']++;
          expect(r.ok).toBe(true);
        }
      }),
      // Each delta is pinned as an example so the three coverage counts below can never be zero by chance
      // (15 random draws from three values missed one in about 0.7 % of runs; CI hit it on dc2b020).
      { numRuns: 15, examples: [[-1], [0], [1]] },
    );
    expect(seen.under).toBeGreaterThan(0);
    expect(seen.at).toBeGreaterThan(0);
    expect(seen.over).toBeGreaterThan(0);
  });
});

describe('EDI-R3.1: whitespace is tolerated around segments', () => {
  it('EDI-R3.1: spaces after a segment id and any mix of CR/LF/space between segments do not change the result', () => {
    let spaced = 0;
    fc.assert(
      fc.property(arbInner, fc.integer({ min: 0, max: 3 }), fc.constantFrom('', '\n', '\r\n', ' \n', '\n\n'), (inner, spaces, sep) => {
        const segs = interchange([group([tx(inner)])]);
        const noisy = segs.map((s, i) => (i === 0 || spaces === 0 ? s : s.replace('*', `${' '.repeat(spaces)}*`)));
        if (spaces > 0) spaced++;
        const plain = parseX12(text(segs));
        const r = parseX12(text(noisy, sep));
        expect(plain.ok).toBe(true);
        expect(r).toEqual(plain);
      }),
    );
    expect(spaced).toBeGreaterThan(0);
  });
});

// keep the unused-import check honest: alnum is used by the 850 helper below
describe('EDI-R4.1: an 850 body keeps its own warnings after the envelope warnings', () => {
  it('EDI-R4.1: the 850 sample body parses with no warnings of its own', () => {
    fc.assert(
      fc.property(alnum, (po) => {
        const v = as850(parse(doc([`BEG*00*SA*${po}**20261126`, ...BASE_850.slice(1)], '850')));
        expect(v.po.poNumber).toBe(po);
        expect(v.warnings).toEqual([]);
      }),
    );
  });
});
