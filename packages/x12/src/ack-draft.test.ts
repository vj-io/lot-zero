import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ack997ControlNumbers, ack997DateTime, ack997Status, draftAck997, parse997, parseX12 } from './index';

const SAMPLE = readFileSync(fileURLToPath(new URL('../../../samples/asn_856_synthetic.edi', import.meta.url)), 'utf8');
const NOW = new Date('2026-11-30T07:16:59Z');
const draft = (text: string, extra: Parameters<typeof draftAck997>[2] = [], now = NOW) => draftAck997(text, parseX12(text), extra, now);

describe('ACK-R5.3 ack997ControlNumbers: derived from the received ISA13', () => {
  it('echoes ISA13, strips leading zeros for GS06, ST02 0001', () => {
    expect(ack997ControlNumbers({ controlNumber: '000000412' })).toEqual({ interchangeControlNumber: '000000412', groupControlNumber: '412', setControlNumber: '0001' });
    expect(ack997ControlNumbers({ controlNumber: '000000000' }).groupControlNumber).toBe('0');
  });
  it('falls back to 000000001 when ISA13 is not nine digits', () => {
    expect(ack997ControlNumbers({ controlNumber: '41A' })).toEqual({ interchangeControlNumber: '000000001', groupControlNumber: '1', setControlNumber: '0001' });
  });
});

describe('ACK-R2.4 ack997DateTime: the caller clock in UTC', () => {
  it('formats CCYYMMDD and HHMM', () => {
    expect(ack997DateTime(new Date('2026-11-30T23:05:00-08:00'))).toEqual({ date: '20261201', time: '0705' });
  });
  it('an invalid date gives empty strings instead of throwing', () => {
    expect(ack997DateTime(new Date('nope'))).toEqual({ date: '', time: '' });
  });
});

describe('ACK-R3 draftAck997 and ack997Status', () => {
  it('accepted sample 856: A, ISA first, AK2*856, file named after ISA13, same bytes each time', () => {
    const r = draft(SAMPLE);
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    expect(r.value.status).toBe('A');
    expect(r.value.fileName).toBe('ack_997_000000412.edi');
    expect(r.value.text.startsWith('ISA*')).toBe(true);
    expect(r.value.text).toContain('AK2*856*0001~');
    expect(r.value.text).toContain('*261130*0716*');
    expect(r.value.ack.group).toMatchObject({ controlNumber: '412', date: '20261130', time: '0716' });
    expect(parse997(r.value.text)).toMatchObject({ ok: true });
    expect(draft(SAMPLE)).toEqual(r);
  });

  it('extra warnings make it E', () => {
    const r = draft(SAMPLE, [{ code: 'MISSING_LOT', message: 'no lot' }]);
    expect(r).toMatchObject({ ok: true, value: { status: 'E' } });
  });

  it('BFC-R4: NO_GLN and BAD_DATE (no event could be made) make it R, not E (EDI-R1.1)', () => {
    const r = draft(SAMPLE, [{ code: 'NO_GLN', message: 'no GLN' }]);
    expect(r).toMatchObject({ ok: true, value: { status: 'R' } });
    expect(draft(SAMPLE, [{ code: 'BAD_DATE', message: 'bad date' }])).toMatchObject({ ok: true, value: { status: 'R' } });
    if (r.ok) expect(parse997(r.value.text)).toMatchObject({ ok: true });
  });

  it('a parse error inside the set makes it R', () => {
    expect(draft(SAMPLE.replace('HL*4*2*I', 'HL*4*9*I'))).toMatchObject({ ok: true, value: { status: 'R' } });
  });

  it('a second, unmapped set makes it P', () => {
    const lines = SAMPLE.split('\n');
    const head = lines.slice(0, 2).join('\n') + '\n';
    const set = lines.slice(2, 33).join('\n') + '\n';
    const two = head + set + set.replace('ST*856*0001', 'ST*856*0002').replace('SE*31*0001', 'SE*31*0002') + 'GE*2*412~\nIEA*1*000000412~\n';
    const r = draft(two);
    expect(r).toMatchObject({ ok: true, value: { status: 'P' } });
    if (r.ok) expect(ack997Status(r.value.ack)).toBe('P');
  });

  it('an unreadable ISA cannot be acknowledged; an invalid clock is a build error', () => {
    expect(draft(SAMPLE.slice(0, 60))).toMatchObject({ ok: false, error: { stage: 'read', error: { code: 'ISA_TOO_SHORT' } } });
    expect(draft(SAMPLE, [], new Date('nope'))).toMatchObject({ ok: false, error: { stage: 'build' } });
  });
});
