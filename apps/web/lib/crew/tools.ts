import 'server-only';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { AgentName, CrewEvent, Dataset } from '@lotzero/core';
import { createLotzeroServer, type ToolName } from '@lotzero/mcp-server';

// GC-1: the agents reach the engine only through lotzero-mcp — the same server Kiro (stdio) and the Crew app (HTTP)
// use — connected here over the SDK's in-memory linked transport, with the caller's merged dataset (GC-R6).

export interface RawToolResult {
  ok: boolean;
  /** structuredContent of a successful call */
  data: unknown;
  /** the tool's error text when !ok */
  message: string;
  /** error details from the result's _meta, e.g. { code: 'NOT_FOUND' } */
  meta?: Record<string, unknown>;
}
export interface ToolConnection {
  call(name: ToolName, args: Record<string, unknown>, agent: AgentName): Promise<RawToolResult>;
  close(): Promise<void>;
}

export async function connectLotzero(ds: Dataset, exportBaseUrl?: string): Promise<ToolConnection> {
  const server = createLotzeroServer({ getDataset: () => ds, ...(exportBaseUrl ? { exportBaseUrl } : {}) });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'ghost-crew', version: '0.1.0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return {
    async call(name, args) {
      const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; structuredContent?: unknown; content?: { type: string; text?: string }[]; _meta?: Record<string, unknown> };
      const message = (r.content ?? []).map((c) => c.text ?? '').join('\n');
      return r.isError ? { ok: false, data: undefined, message: message || 'Tool failed', ...(r._meta ? { meta: r._meta } : {}) } : { ok: true, data: r.structuredContent, message: '' };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

/** Stops the agent that hit it; the run keeps every engine result already received (GC-R4.2). */
export class AgentFailure extends Error {}

export const MAX_TOOL_CALLS = 12; // GC-R5.1, per investigation

/** Tool allowlists per agent (docs/ARCHITECTURE.md "Agents"); Herald has none. */
export const AGENT_TOOLS: Record<AgentName, readonly ToolName[]> = {
  Tracer: ['trace_lot', 'list_data_gaps'],
  Scribe: ['export_fda_sheet', 'export_epcis'],
  Herald: [],
  Auditor: ['trace_lot', 'scope_shrink'],
};

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Records every call as a `tool_call` event with name, args, duration and ok (GC-R4.1), enforces the allowlists and
 * the call cap, and keeps each successful result for the grounding check.
 */
export function toolRecorder(conn: ToolConnection, emit: (e: CrewEvent) => void, cap = MAX_TOOL_CALLS) {
  let calls = 0;
  const results: unknown[] = [];
  return {
    results,
    async call(agent: AgentName, name: ToolName, args: Record<string, unknown>, summarize?: (data: unknown) => string): Promise<unknown> {
      if (!AGENT_TOOLS[agent].includes(name)) throw new AgentFailure(`${agent} may not call ${name}`);
      if (calls >= cap) throw new AgentFailure(`Tool-call cap reached (${cap} per investigation)`);
      calls += 1;
      const t0 = performance.now();
      let r: RawToolResult;
      try {
        r = await conn.call(name, args, agent);
      } catch (e) {
        r = { ok: false, data: undefined, message: e instanceof Error ? e.message : String(e) };
      }
      const summary = r.ok ? summarize?.(r.data) : r.message;
      emit({ type: 'tool_call', agent, tool: name, args, durationMs: round(performance.now() - t0), ok: r.ok, ...(summary ? { summary } : {}) });
      if (!r.ok) throw new AgentFailure(r.meta?.code === 'NOT_FOUND' ? `Not found: ${r.message}` : `${name} failed: ${r.message}`);
      results.push(r.data);
      return r.data;
    },
  };
}
export type ToolRecorder = ReturnType<typeof toolRecorder>;
