import { describe, expect, it } from 'vitest';
import type { CrewEvent } from '@lotzero/core';
import { SCENARIO_TLC } from '@lotzero/seed';
import { runInvestigation } from './run';
import { freshRun, reduceRun, takeFrames, type CrewRun } from './view';

const frame = (e: unknown) => `data: ${JSON.stringify(e)}\n\n`;

describe('Ghost Crew panel state', () => {
  it('GC-6: SSE chunks split anywhere rebuild every event; a partial tail waits for the next chunk', () => {
    const evs: CrewEvent[] = [{ type: 'agent_start', agent: 'Tracer' }, { type: 'text', agent: 'Tracer', delta: 'a\n\nb' }, { type: 'done', model: 'm' }];
    const wire = evs.map(frame).join('');
    for (const cut of [1, 7, 30, wire.length - 3]) {
      const first = takeFrames(wire.slice(0, cut));
      const second = takeFrames(first.rest + wire.slice(cut));
      expect([...first.events, ...second.events]).toEqual(evs);
      expect(second.rest).toBe('');
    }
  });

  it('GC-6: malformed or unknown frames are skipped', () => {
    const { events } = takeFrames(`data: {not json\n\n: comment\n\n${frame({ type: 'nope' })}${frame({ type: 'done', model: 'm' })}`);
    expect(events).toEqual([{ type: 'done', model: 'm' }]);
  });

  it('GC-6: a full template run reduces to four finished agents, the audit and the label verbatim', async () => {
    let wire = '';
    for await (const e of runInvestigation(SCENARIO_TLC, undefined, {})) wire += frame(e);
    const run = takeFrames(wire).events.reduce(reduceRun, freshRun('running'));
    expect(run.phase).toBe('done');
    expect(run.model).toBe('template (no model key configured)');
    expect(Object.values(run.agents).map((a) => a.status)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(run.agents.Tracer.steps.map((s) => (s.kind === 'tool' ? s.tool : s.kind))).toEqual(['trace_lot', 'list_data_gaps']);
    expect(run.agents.Herald.text).toMatch(/Draft — review before sending\.$/);
    expect(run.audit).toMatchObject({ agree: true, ungrounded: [] });
  });

  it('GC-R4.2: an error event becomes a failed step and agent_end status failed marks the card failed', () => {
    const events: CrewEvent[] = [
      { type: 'agent_start', agent: 'Scribe' },
      { type: 'tool_call', agent: 'Scribe', tool: 'export_epcis', args: { tlc: 'T' }, durationMs: 3, ok: false, summary: 'boom' },
      { type: 'error', agent: 'Scribe', message: 'export_epcis failed: boom' },
      { type: 'agent_end', agent: 'Scribe', summary: { status: 'failed', files: [] } },
    ];
    const run: CrewRun = events.reduce(reduceRun, freshRun('running'));
    expect(run.agents.Scribe.status).toBe('failed');
    expect(run.agents.Scribe.steps).toEqual([
      { kind: 'tool', tool: 'export_epcis', args: { tlc: 'T' }, durationMs: 3, ok: false, summary: 'boom' },
      { kind: 'error', message: 'export_epcis failed: boom' },
    ]);
    expect(run.agents.Tracer.status).toBe('waiting');
  });
});
