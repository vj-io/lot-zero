import { CrewEvent, type AgentName } from '@lotzero/core';

// Client-side state of a Ghost Crew run (GC-6): SSE frame parsing and the event reducer the panel renders from.

export type Audit = Extract<CrewEvent, { type: 'audit' }>;
export type Step = { kind: 'tool'; tool: string; args: unknown; durationMs: number; ok: boolean; summary?: string } | { kind: 'error'; message: string };
export interface AgentView {
  status: 'waiting' | 'running' | 'ok' | 'failed';
  steps: Step[];
  text?: string;
  summary?: Record<string, unknown>;
}
export interface CrewRun {
  phase: 'idle' | 'running' | 'done' | 'failed';
  agents: Record<AgentName, AgentView>;
  audit?: Audit;
  model?: string;
  problem?: string;
}

export const freshRun = (phase: CrewRun['phase']): CrewRun => ({
  phase,
  agents: { Tracer: { status: 'waiting', steps: [] }, Scribe: { status: 'waiting', steps: [] }, Herald: { status: 'waiting', steps: [] }, Auditor: { status: 'waiting', steps: [] } },
});

export function reduceRun(run: CrewRun, e: CrewEvent): CrewRun {
  const patch = (agent: AgentName, f: (a: AgentView) => AgentView): CrewRun => ({ ...run, agents: { ...run.agents, [agent]: f(run.agents[agent]) } });
  switch (e.type) {
    case 'agent_start':
      return patch(e.agent, (a) => ({ ...a, status: 'running' }));
    case 'tool_call':
      return patch(e.agent, (a) => ({ ...a, steps: [...a.steps, { kind: 'tool', tool: e.tool, args: e.args, durationMs: e.durationMs, ok: e.ok, ...(e.summary ? { summary: e.summary } : {}) }] }));
    case 'text':
      return patch(e.agent, (a) => ({ ...a, text: (a.text ?? '') + e.delta }));
    case 'error':
      return patch(e.agent, (a) => ({ ...a, steps: [...a.steps, { kind: 'error', message: e.message }] }));
    case 'agent_end':
      return patch(e.agent, (a) => ({ ...a, status: e.summary.status === 'failed' ? 'failed' : 'ok', summary: e.summary }));
    case 'audit':
      return { ...run, audit: e };
    case 'done':
      return { ...run, phase: 'done', model: e.model };
  }
}

/** Splits complete `data: <json>\n\n` frames off the buffer; malformed frames are skipped, a partial tail is kept. */
export function takeFrames(buf: string): { events: CrewEvent[]; rest: string } {
  const events: CrewEvent[] = [];
  let rest = buf;
  for (let i = rest.indexOf('\n\n'); i >= 0; i = rest.indexOf('\n\n')) {
    const frame = rest.slice(0, i);
    rest = rest.slice(i + 2);
    if (!frame.startsWith('data: ')) continue;
    try {
      const ev = CrewEvent.safeParse(JSON.parse(frame.slice(6)));
      if (ev.success) events.push(ev.data);
    } catch {
      // not JSON: skip the frame
    }
  }
  return { events, rest };
}
