import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Ack997Download, MAX_SESSION_EVENTS } from '@lotzero/core';
import { POST } from './route';

const SAMPLE = readFileSync(fileURLToPath(new URL('../../../../../../samples/asn_856_synthetic.edi', import.meta.url)), 'utf8');
const SESSION_ID = 'sess_123e4567-e89b-12d3-a456-426614174000';

let n = 0;
function post(content: string | Uint8Array, session?: unknown, name = 'asn.edi'): Promise<Response> {
  const form = new FormData();
  form.set('file', new File([content as BlobPart], name));
  if (session !== undefined) form.set('session', JSON.stringify(session));
  // a distinct client per call keeps the shared rate limiter out of the way
  return POST(new Request('http://localhost/api/ingest/x12', { method: 'POST', body: form, headers: { 'x-forwarded-for': `10.0.0.${++n}` } }));
}

describe('EDI-R6 POST /api/ingest/x12', () => {
  it('EDI-R6.1: sample 856 returns three ship events, orphan lots and no duplicate flag', async () => {
    const res = await post(SAMPLE);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.kind).toBe('856');
    expect(body.jobId).toMatch(/^job_/);
    expect(body.events.map((e: { lots: { tlc: string }[] }) => e.lots[0]?.tlc)).toEqual(['TLC-CSK-0931', 'TLC-GDK-0644', 'TLC-SRM-0277']);
    expect(body.events.every((e: { tenantId: string }) => e.tenantId === 'sess_anonymous')).toBe(true);
    expect(body.warnings).toEqual([]);
    expect(body.duplicate).toBe(false);
  });

  it('EDI-R6.1: corrupt file -> 422 PARSE_ERROR carrying the ParseError', async () => {
    const res = await post(SAMPLE.slice(0, 60));
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: { code: 'PARSE_ERROR', details: { code: 'ISA_TOO_SHORT', segmentIndex: 0 } } });
  });

  it('EDI-R6: empty file -> 400', async () => {
    const res = await post('');
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('EMPTY_FILE');
  });

  it('EDI-R6: missing file field -> 400; bad session JSON -> 400', async () => {
    const noFile = await POST(new Request('http://localhost/x', { method: 'POST', body: new FormData(), headers: { 'x-forwarded-for': '10.9.9.1' } }));
    expect(noFile.status).toBe(400);
    const form = new FormData();
    form.set('file', new File([SAMPLE], 'a.edi'));
    form.set('session', '{nope');
    const bad = await POST(new Request('http://localhost/x', { method: 'POST', body: form, headers: { 'x-forwarded-for': '10.9.9.2' } }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe('BAD_JSON');
  });

  it('EDI-R5.2: re-ingest into a session that already holds the events -> duplicate: true', async () => {
    const first = await (await post(SAMPLE, { id: SESSION_ID, createdAt: '2026-11-28T10:00:00-08:00', locations: [], lots: [], events: [] })).json();
    const events = first.events.map((e: { tenantId: string }) => ({ ...e }));
    expect(events.every((e: { tenantId: string }) => e.tenantId === SESSION_ID)).toBe(true);
    const session = { id: SESSION_ID, createdAt: '2026-11-28T10:00:00-08:00', locations: first.locations, lots: first.lots, events };
    const again = await (await post(SAMPLE, session)).json();
    expect(again.duplicate).toBe(true);
    expect(again.lots).toEqual([]); // already in the session
    expect(again.locations).toEqual([]);
    expect(again.events.map((e: { id: string }) => e.id)).toEqual(first.events.map((e: { id: string }) => e.id));
  });

  it('EDI-R4.1: 850 returns reference documents and no events', async () => {
    const po = SAMPLE.split('\n').slice(0, 2).join('\n') + '\nST*850*0001~\nBEG*00*SA*PO-NG-551207**20261120~\nPO1*1*120*CA*10.5*PE*UP*099990004120~\nCTT*1~\nSE*5*0001~\nGE*1*412~\nIEA*1*000000412~\n';
    const body = await (await post(po)).json();
    expect(body).toMatchObject({ kind: '850', events: [], lots: [], locations: [], duplicate: false, referenceDocuments: [{ type: 'PO', number: 'PO-NG-551207' }] });
    expect(body.warnings).toEqual([]);
  });

  // review 2026-11-30 M1: unbounded warnings and item count
  const wrap856 = (body: string[]) => {
    const head = SAMPLE.trim().split('\n').slice(0, 14); // ISA .. N4 of the ship-to
    return [...head, ...body, `SE*${head.length - 2 + body.length + 1}*0001~`, 'GE*1*412~', 'IEA*1*000000412~'].join('\n');
  };
  const items = (n: number) => Array.from({ length: n }, (_, i) => [`HL*${i + 2}*1*I~`, 'SN1**1*LB~', `REF*LT*TLC-RT-${i}~`]).flat();

  it('EDI-R6: at most 100 warnings are returned, with warningCount holding the total', async () => {
    const body = await (await post(wrap856([...Array.from({ length: 150 }, (_, i) => `ZZZ*${i}~`), ...items(1)]))).json();
    expect(body.events).toHaveLength(1);
    expect(body.warnings).toHaveLength(100);
    expect(body.warnings[0]).toMatchObject({ code: 'UNKNOWN_SEGMENT' });
    expect(body.warningCount).toBe(150);
    expect((await (await post(SAMPLE)).json()).warningCount).toBe(0);
  });

  it(`EDI-R6: ${MAX_SESSION_EVENTS} items map in under a second; one more is a 422 TOO_LARGE`, async () => {
    const t0 = performance.now();
    const res = await post(wrap856(items(MAX_SESSION_EVENTS)));
    const ms = performance.now() - t0;
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.events).toHaveLength(MAX_SESSION_EVENTS);
    expect(body.lots).toHaveLength(MAX_SESSION_EVENTS);
    expect(ms).toBeLessThan(1000);
    const over = await post(wrap856(items(MAX_SESSION_EVENTS + 1)));
    expect(over.status).toBe(422);
    expect(await over.json()).toMatchObject({ error: { code: 'PARSE_ERROR', details: { code: 'TOO_LARGE', segmentId: 'HL' } } });
  });

  it('EDI-R1.1: latin1 bytes are accepted', async () => {
    const latin = Buffer.from(SAMPLE.replace('ASHFORD', 'ASHFÖRD'), 'latin1');
    const res = await post(latin);
    expect(res.status).toBe(200);
  });

  // ACK-R2.4, ACK-R5.3: draft 997 next to the existing fields; nothing is sent
  describe('ack997 draft', () => {
    it('ACK-R3.1: sample 856 -> accepted draft, control numbers from the received ISA13, date/time from the clock', async () => {
      const before = new Date();
      const body = await (await post(SAMPLE)).json();
      expect(Ack997Download.parse(body.ack997)).toMatchObject({ fileName: 'ack_997_000000412.edi', status: 'A' });
      const lines: string[] = body.ack997.text.split('\n');
      expect(lines[0]).toMatch(/^ISA\*00\*.{10}\*00\*.{10}\*ZZ\*NORTHGATEDC    \*ZZ\*HOLLOWCREEK    \*\d{6}\*\d{4}\*U\*00401\*000000412\*0\*T\*>~$/);
      expect(lines[1]).toMatch(/^GS\*FA\*NORTHGATEDC\*HOLLOWCREEK\*\d{8}\*\d{4}\*412\*X\*004010~$/);
      expect(body.ack997.text).toContain('AK1*SH*412~\nAK2*856*0001~\nAK5*A~\nAK9*A*1*1*1~');
      const day = lines[1]?.split('*')[4] ?? '';
      const utc = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
      expect([utc(before), utc(new Date())]).toContain(day);
      // existing fields unchanged
      expect(body).toMatchObject({ kind: '856', warnings: [], warningCount: 0, duplicate: false });
    });

    it('ACK-R3.2: an unknown segment inside the set -> accepted with errors (E)', async () => {
      const noisy = SAMPLE.replace('CTT*5~', 'ZZZ*mystery*1~\nCTT*5~').replace('SE*31*', 'SE*32*');
      const res = await post(noisy);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.warnings).toMatchObject([{ code: 'UNKNOWN_SEGMENT' }]);
      expect(body.ack997.status).toBe('E');
      expect(body.ack997.text).toContain('AK5*E~');
    });

    it('ACK-R3.2: asnToEvents warnings make the set E', async () => {
      const body = await (await post(wrap856(['HL*2*1*I~', 'SN1**1*LB~']))).json(); // item without REF*LT
      expect(body.warnings).toMatchObject([{ code: 'MISSING_LOT' }]);
      expect(body.ack997.status).toBe('E');
    });

    it('ACK-R3.4, R4.1: corrupt 856 -> 422 PARSE_ERROR with a rejecting draft carrying AK3/AK4', async () => {
      const res = await post(SAMPLE.replace('HL*4*2*I', 'HL*4*9*I'));
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.error).toMatchObject({ code: 'PARSE_ERROR', details: { code: 'HL_PARENT_MISSING' } });
      expect(Ack997Download.parse(body.ack997).status).toBe('R');
      expect(body.ack997.text).toContain('AK3*HL*20**8~\nAK4*2*734*7~\nAK5*R*5~\nAK9*R*1*1*0~');
    });

    it('ACK-R1.5: an unreadable ISA has no draft (nobody to address it to)', async () => {
      const body = await (await post(SAMPLE.slice(0, 60))).json();
      expect(body.error.code).toBe('PARSE_ERROR');
      expect(body).not.toHaveProperty('ack997');
    });

    it('ACK-R2.1: an 850 is acknowledged under its own functional id', async () => {
      const po = SAMPLE.split('\n').slice(0, 2).join('\n') + '\nST*850*0001~\nBEG*00*SA*PO-NG-551207**20261120~\nPO1*1*120*CA*10.5*PE*UP*099990004120~\nCTT*1~\nSE*5*0001~\nGE*1*412~\nIEA*1*000000412~\n';
      const body = await (await post(po)).json();
      expect(body.ack997).toMatchObject({ status: 'A' });
      expect(body.ack997.text).toContain('AK2*850*0001~');
    });
  });
});
