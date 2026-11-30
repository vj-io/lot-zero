import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { acknowledgeX12, build997, parse997, parseX12, readReceived, serialize997, type Ack997, type Ack997Options } from './index';
import { SAMPLE_ACK_OPTIONS as OPTS } from './testing/ack-sample';

const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const SAMPLE = read('../../../samples/asn_856_synthetic.edi');
const SAMPLE_997 = read('../../../samples/ack_997_synthetic.edi');
const HEAD = SAMPLE.split('\n').slice(0, 2).join('\n') + '\n';
const TAIL_GE = 'GE*1*412~\nIEA*1*000000412~\n';
const PO_850 = `${HEAD}ST*850*0001~\nBEG*00*SA*PO-NG-551207**20261120~\nPO1*1*120*CA*10.5*PE*UP*099990004120~\nCTT*1~\nSE*5*0001~\n${TAIL_GE}`;

function ack(text: string, opts: Ack997Options = OPTS, extra: Parameters<typeof acknowledgeX12>[2] = []) {
  const r = acknowledgeX12(text, opts, extra);
  if (!r.ok) throw new Error(`acknowledgeX12 failed: ${JSON.stringify(r.error)}`);
  return r.value;
}
const only = (a: Ack997) => {
  const [g] = a.acks;
  if (!g || a.acks.length !== 1) throw new Error('expected one 997 set');
  return g;
};

describe('ACK-R2/R5 accepted 856 sample', () => {
  const r = ack(SAMPLE);

  it('ACK-R8.1: samples/ack_997_synthetic.edi is exactly what the code produces', () => {
    expect(r.text).toBe(SAMPLE_997);
  });

  it('ACK-R2.1-R2.3, ACK-R3.1: AK1 from GS, AK2 from ST, A/A with consistent AK9', () => {
    expect(r.parse.ok).toBe(true);
    expect(only(r.ack)).toEqual({
      controlNumber: '0901',
      functionalId: 'SH',
      groupControlNumber: '412',
      sets: [{ setId: '856', controlNumber: '0001', notes: [], status: 'A', codes: [] }],
      status: 'A',
      included: 1,
      received: 1,
      accepted: 1,
      codes: [],
    });
  });

  it('ACK-R5.1-R5.3: same delimiters, sender and receiver swapped, caller control numbers', () => {
    expect(r.ack.delimiters).toEqual({ element: '*', component: '>', segment: '~' });
    expect(r.ack.interchange).toEqual({
      senderQualifier: 'ZZ',
      senderId: 'NORTHGATEDC',
      receiverQualifier: 'ZZ',
      receiverId: 'HOLLOWCREEK',
      date: '261126',
      time: '0716',
      standardsId: 'U',
      version: '00401',
      controlNumber: '000000901',
      usage: 'T',
    });
    expect(r.ack.group).toEqual({ senderId: 'NORTHGATEDC', receiverId: 'HOLLOWCREEK', date: '20261126', time: '0716', controlNumber: '901', version: '004010' });
    const lines = r.text.split('\n');
    expect(lines[0]).toHaveLength(106);
    expect(lines).toContain('SE*6*0901~');
    expect(lines).toContain('GE*1*901~');
    expect(lines).toContain('IEA*1*000000901~');
  });

  it('ACK-R7.1: parse997 reads the sample back to the same acknowledgment', () => {
    expect(parse997(SAMPLE_997)).toEqual({ ok: true, value: { ack: r.ack, warnings: [] } });
  });

  it('ACK-R2.4: the same input and options give the same bytes', () => {
    expect(ack(SAMPLE).text).toBe(r.text);
  });

  it('ACK-R5.1: alternate delimiters are kept', () => {
    const alt = SAMPLE.replaceAll('*', '|').replaceAll('~', '^').replace('|>^', '|:^');
    const a = ack(alt);
    expect(a.ack.delimiters).toEqual({ element: '|', component: ':', segment: '^' });
    expect(a.text.split('\n')[0]).toMatch(/^ISA\|00\|.*\|:\^$/);
    expect(a.text).toContain('AK2|856|0001^');
    expect(parse997(a.text)).toMatchObject({ ok: true, value: { ack: a.ack, warnings: [] } });
  });

  it('ACK-R2.1: an 850 is acknowledged under its own functional id', () => {
    const a = ack(PO_850.replace('GS*SH*', 'GS*PO*'));
    expect(only(a.ack)).toMatchObject({ functionalId: 'PO', status: 'A', sets: [{ setId: '850', status: 'A' }] });
  });
});

describe('ACK-R4 rejected corrupted copies', () => {
  it('ACK-R4.1: a missing HL parent gives AK3 (HL, position, 8) and AK4 (HL02, 734, 7), R/R', () => {
    const r = ack(SAMPLE.replace('HL*4*2*I', 'HL*4*9*I'));
    expect(r.parse).toMatchObject({ ok: false, error: { code: 'HL_PARENT_MISSING', element: { position: 2, reason: 'invalid' } } });
    // HL*4 is the 20th segment of the set, counting ST as 1
    expect(only(r.ack)).toMatchObject({
      status: 'R',
      included: 1,
      received: 1,
      accepted: 0,
      sets: [{ setId: '856', controlNumber: '0001', status: 'R', codes: ['5'], notes: [{ segmentId: 'HL', position: 20, code: '8', elements: [{ position: 2, elementRef: '734', code: '7' }] }] }],
    });
    expect(r.text).toContain('AK3*HL*20**8~\nAK4*2*734*7~\nAK5*R*5~\nAK9*R*1*1*0~');
    expect(parse997(r.text)).toEqual({ ok: true, value: { ack: r.ack, warnings: [] } });
  });

  it('ACK-R4.2: a missing SN1 is reported as a missing required segment', () => {
    const r = ack(SAMPLE.replace('SN1*2*80*CA~\n', '').replace('SE*31*0001', 'SE*30*0001'));
    expect(only(r.ack).sets[0]?.notes).toEqual([{ segmentId: 'SN1', position: 20, code: '3', elements: [] }]);
  });

  it('ACK-R4.1: a bad SN102 quantity names element 2 (382) as invalid', () => {
    const r = ack(SAMPLE.replace('SN1*2*80*CA', 'SN1*2*8O*CA'));
    expect(only(r.ack).sets[0]?.notes).toEqual([{ segmentId: 'SN1', position: 22, code: '8', elements: [{ position: 2, elementRef: '382', code: '7' }] }]);
  });

  it('ACK-R4.2: an 850 without BEG names BEG as missing', () => {
    const r = ack(PO_850.replace('BEG*00*SA*PO-NG-551207**20261120~\n', '').replace('SE*5*', 'SE*4*'));
    expect(only(r.ack).sets[0]).toMatchObject({ status: 'R', notes: [{ segmentId: 'BEG', position: 1, code: '3' }] });
  });

  it('ACK-R3.5: a missing SE rejects the set with AK502 = 2 and still addresses the sender', () => {
    const r = ack(SAMPLE.replace('SE*31*0001~\n', ''));
    expect(r.parse).toMatchObject({ ok: false, error: { code: 'UNBALANCED_ENVELOPE' } });
    expect(only(r.ack)).toMatchObject({ status: 'R', accepted: 0, sets: [{ status: 'R', codes: ['2'], notes: [] }] });
    expect(r.ack.interchange.receiverId).toBe('HOLLOWCREEK');
  });

  it('ACK-R3.7: a missing GE adds AK905 = 3', () => {
    const r = ack(SAMPLE.replace('GE*1*412~\n', ''));
    expect(only(r.ack)).toMatchObject({ status: 'R', included: 1, codes: ['3'] });
  });

  it('ACK-R3.5: an unsupported transaction set is rejected with AK502 = 1', () => {
    const r = ack(SAMPLE.replace('ST*856*0001', 'ST*810*0001'));
    expect(only(r.ack).sets[0]).toEqual({ setId: '810', controlNumber: '0001', notes: [], status: 'R', codes: ['1'] });
  });

  it('ACK-R4.4: an error outside every set adds no AK3 and rejects everything', () => {
    const r = ack(SAMPLE.replace('GS*SH*HOLLOWCREEK*NORTHGATEDC*20261126*0715*412*X*004010~\n', 'GS*SH*HOLLOWCREEK*NORTHGATEDC*20261126*0715*412*X*004010~\nGS*SH*X*Y*20261126*0715*413*X*004010~\n'));
    expect(r.parse).toMatchObject({ ok: false, error: { code: 'UNBALANCED_ENVELOPE' } });
    for (const g of r.ack.acks) expect(g).toMatchObject({ status: 'R', accepted: 0 });
    expect(r.ack.acks.flatMap((g) => g.sets.flatMap((s) => s.notes))).toEqual([]);
  });
});

describe('ACK-R3 accepted with errors, partial and multiple', () => {
  it('ACK-R3.2: an unknown segment inside the set makes it E/E', () => {
    const r = ack(SAMPLE.replace('CTT*5~', 'ZZZ*mystery*1~\nCTT*5~').replace('SE*31*', 'SE*32*'));
    expect(only(r.ack)).toMatchObject({ status: 'E', accepted: 1, sets: [{ status: 'E', codes: [] }] });
  });

  it('ACK-R3.5: a wrong SE01 is E with AK502 = 4', () => {
    const r = ack(SAMPLE.replace('SE*31*', 'SE*30*'));
    expect(only(r.ack)).toMatchObject({ status: 'E', sets: [{ status: 'E', codes: ['4'] }] });
  });

  it('ACK-R3.5, R3.7: control-number mismatches in SE and GE', () => {
    const r = ack(SAMPLE.replace('SE*31*0001', 'SE*31*0002').replace('GE*1*412', 'GE*1*411'));
    expect(only(r.ack)).toMatchObject({ status: 'E', codes: ['4'], sets: [{ status: 'E', codes: ['3'] }] });
  });

  it('ACK-R3.2: caller warnings (e.g. from asnToEvents) make the set E; unindexed ones count against the mapped set', () => {
    // BFC-R4: NO_GLN means asnToEvents produced no event, so the set is R (was E)
    expect(only(ack(SAMPLE, OPTS, [{ code: 'NO_GLN', message: 'no GLN' }]).ack)).toMatchObject({ status: 'R', sets: [{ status: 'R' }] });
    expect(only(ack(SAMPLE, OPTS, [{ code: 'MISSING_LOT', segmentIndex: 20, message: 'x' }]).ack).sets[0]?.status).toBe('E');
  });

  it('ACK-R3.3, R3.6: a second set in the group is not mapped, so it is R and the group is P', () => {
    const set = SAMPLE.split('\n').slice(2, 33).join('\n') + '\n';
    const two = HEAD + set + set.replace('ST*856*0001', 'ST*856*0002').replace('SE*31*0001', 'SE*31*0002') + 'GE*2*412~\nIEA*1*000000412~\n';
    const r = ack(two);
    expect(only(r.ack)).toMatchObject({
      status: 'P',
      included: 2,
      received: 2,
      accepted: 1,
      sets: [
        { controlNumber: '0001', status: 'A' },
        { controlNumber: '0002', status: 'R' },
      ],
    });
  });

  it('ACK-R2.1, R5.3: one 997 set per received group, ST02 incrementing at the same width', () => {
    const set = SAMPLE.split('\n').slice(1, 34).join('\n') + '\n';
    const two = SAMPLE.split('\n')[0] + '\n' + set + set.replaceAll('*412', '*413') + 'IEA*2*000000412~\n';
    const r = ack(two, { ...OPTS, setControlNumber: '0099' });
    expect(r.ack.acks.map((g) => [g.controlNumber, g.groupControlNumber])).toEqual([
      ['0099', '412'],
      ['0100', '413'],
    ]);
    expect(r.text).toContain('GE*2*901~');
    expect(parse997(r.text)).toMatchObject({ ok: true, value: { ack: r.ack, warnings: [] } });
  });
});

describe('ACK-R1/R2/R5 errors instead of an acknowledgment', () => {
  it('ACK-R1.5: an unreadable ISA cannot be acknowledged', () => {
    expect(acknowledgeX12('ISA*00*short', OPTS)).toMatchObject({ ok: false, error: { stage: 'read', error: { code: 'ISA_TOO_SHORT' } } });
  });

  it('ACK-R2.5: no GS group, nothing to acknowledge', () => {
    const text = SAMPLE.split('\n')[0] + '\nIEA*0*000000412~\n';
    expect(acknowledgeX12(text, OPTS)).toMatchObject({ ok: false, error: { stage: 'build', error: { code: 'NOTHING_TO_ACKNOWLEDGE' } } });
  });

  it('ACK-R5.4: malformed options are refused', () => {
    const doc = readReceived(SAMPLE);
    if (!doc.ok) throw new Error('sample');
    const out = parseX12(SAMPLE);
    for (const bad of [{ interchangeControlNumber: '901' }, { groupControlNumber: '' }, { setControlNumber: '01' }, { date: '261126' }, { time: '7:16' }, { setControlNumber: '999999999' }])
      expect(build997({ ...doc.value, groups: [...doc.value.groups, ...doc.value.groups] }, out, { ...OPTS, ...bad })).toMatchObject({ ok: false, error: { code: 'INVALID_OPTION' } });
  });

  it('ACK-R6.2: a colliding value is refused, never emitted', () => {
    const a = ack(SAMPLE).ack;
    const g = only(a);
    expect(serialize997({ ...a, acks: [{ ...g, functionalId: 'S*H' }] })).toMatchObject({ ok: false, error: { code: 'DELIMITER_COLLISION', field: 'acks[0].functionalId' } });
    expect(serialize997({ ...a, group: { ...a.group, senderId: 'A\nB' } })).toMatchObject({ ok: false, error: { code: 'DELIMITER_COLLISION' } });
    expect(serialize997({ ...a, acks: [] })).toMatchObject({ ok: false, error: { code: 'INVALID_FIELD' } });
  });
});

describe('ACK-R7 parse997', () => {
  it('ACK-R7.3: unknown segments are preserved and warned about', () => {
    const r = parse997(SAMPLE_997.replace('AK9*', 'NTE*hello~\nAK9*').replace('SE*6*', 'SE*7*'));
    expect(r).toMatchObject({ ok: true, value: { ack: { unknownSegments: [{ raw: 'NTE*hello' }] }, warnings: [{ code: 'UNKNOWN_SEGMENT' }] } });
  });

  it('ACK-R7.2: wrong set, missing AK9, missing AK5 are ParseErrors with an index', () => {
    expect(parse997(SAMPLE)).toMatchObject({ ok: false, error: { code: 'UNKNOWN_TRANSACTION_SET' } });
    expect(parse997(SAMPLE_997.replace('AK9*A*1*1*1~\n', '').replace('SE*6*', 'SE*5*'))).toMatchObject({ ok: false, error: { code: 'MISSING_REQUIRED_SEGMENT', missingSegmentId: 'AK9' } });
    expect(parse997(SAMPLE_997.replace('AK5*A~\n', '').replace('SE*6*', 'SE*5*'))).toMatchObject({ ok: false, error: { missingSegmentId: 'AK5' } });
    expect(parse997(SAMPLE_997.replace('AK9*A*1*1*1', 'AK9*A*1*x*1'))).toMatchObject({ ok: false, error: { segmentId: 'AK9', element: { position: 3 } } });
  });
});
