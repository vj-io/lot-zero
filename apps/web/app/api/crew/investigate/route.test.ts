import { describe, expect, it } from 'vitest';
import { CrewEvent } from '@lotzero/core';
import { SCENARIO_TLC } from '@lotzero/seed';
import { POST } from './route';

const req = (body: unknown, ip: string) =>
  new Request('http://lotzero.test/api/crew/investigate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });

/** Parses an SSE body into CrewEvents, checking the `data: <json>\n\n` framing. */
async function events(res: Response): Promise<CrewEvent[]> {
  const text = await res.text();
  expect(text.endsWith('\n\n')).toBe(true);
  return text
    .split('\n\n')
    .filter(Boolean)
    .map((frame) => {
      expect(frame.startsWith('data: ')).toBe(true);
      return CrewEvent.parse(JSON.parse(frame.slice(6)));
    });
}

describe('POST /api/crew/investigate (SSE)', () => {
  it('GC-5: streams the investigation as CrewEvents ending with done', async () => {
    const res = await POST(req({ tlc: SCENARIO_TLC }, '10.0.2.1'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/event-stream/);
    const evs = await events(res);
    expect(evs[0]).toEqual({ type: 'agent_start', agent: 'Tracer' });
    expect(evs.at(-1)).toEqual({ type: 'done', model: 'template (no model key configured)' });
    expect(evs.filter((e) => e.type === 'agent_end').map((e) => e.agent).sort()).toEqual(['Auditor', 'Herald', 'Scribe', 'Tracer']);
    expect(evs.find((e) => e.type === 'audit')).toMatchObject({ agree: true });
    const csv = evs.flatMap((e) => (e.type === 'agent_end' && e.agent === 'Scribe' ? (e.summary.files as { url?: string }[]) : []))[0];
    expect(csv?.url).toBe(`http://lotzero.test/api/export/fda?tlc=${SCENARIO_TLC}&format=csv`);
  });

  it('GC-5: an unknown TLC streams a not-found error event, then done', async () => {
    const evs = await events(await POST(req({ tlc: 'TLC-NOPE-0002' }, '10.0.2.2')));
    expect(evs.find((e) => e.type === 'error')).toEqual({ type: 'error', agent: 'Tracer', message: 'Not found: No lot or event references TLC TLC-NOPE-0002' });
    expect(evs.at(-1)?.type).toBe('done');
  });

  it('GC-5: invalid input is a 400 before any stream', async () => {
    const res = await POST(req({ tlc: '' }, '10.0.2.3'));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_FAILED');
    expect((await POST(req({ tlc: SCENARIO_TLC, session: { id: 'not-a-session' } }, '10.0.2.3'))).status).toBe(400);
  });

  it('GC-R5.1: six starts per minute per IP, then 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await POST(req({ tlc: '' }, '10.0.2.4'))).status);
    expect(statuses).toEqual([400, 400, 400, 400, 400, 400, 429]);
  });
});
