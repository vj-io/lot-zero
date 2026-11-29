# Design — Ghost Crew Agents

## Orchestration

A fixed pipeline, not free-form delegation — predictable, cheap, easy to demo:

```
Tracer ──► Scribe ─┐
   │               ├─► done
   └─► Herald ─────┤
Auditor (independent, parallel with Scribe/Herald) ─┘ → compare
```

`apps/web/lib/crew/run.ts` exposes `runInvestigation(tlc, session): AsyncIterable<CrewEvent>`; the route `/api/crew/investigate` streams it as SSE.

```ts
type CrewEvent =
  | { type: 'agent_start'; agent: AgentName }
  | { type: 'tool_call'; agent: AgentName; tool: string; args: unknown; durationMs: number; ok: boolean }
  | { type: 'text'; agent: AgentName; delta: string }
  | { type: 'agent_end'; agent: AgentName; summary: AgentSummary }
  | { type: 'audit'; agree: boolean; onlyTracer: string[]; onlyAuditor: string[] }
  | { type: 'error'; agent: AgentName; message: string };
```

## Agents

Each = system prompt + allowed tool list + output schema (Zod). Tools are called through an MCP client connected to `lotzero-mcp` over HTTP.

| Agent | Structured output |
|-------|-------------------|
| Tracer | `{ sourceLot, sourceLocation, affectedLots[], affectedLocations[], dataGaps[], narrative }` |
| Scribe | `{ files: {kind,url,rowCount,generationMs}[] }` |
| Herald | `{ subject, body, factsUsed[] }` |
| Auditor | `{ affectedLots[], affectedLocations[], notes }` |

## Guardrails

- **Set comparison** (GC-R2.2) is done in code on the structured outputs, not by a model.
- **Grounding check** (GC-R2.3): every TLC/location id in any agent's structured output must be present in that run's tool results; extras are flagged.
- Tracer's lists are copied from the tool result by code where possible; the model writes only the narrative.
- Turn and tool-call caps; per-IP rate limit; model key server-side.
- Herald prompt: only use facts in `factsAllowed`; no health claims; ends with "Draft — review before sending."

## UI

`GhostCrewPanel`: four columns or stacked cards; live step list with tool-call chips; audit result banner (agree / disagree with diff); Herald draft in a copyable box labelled Draft.

## Testing

Unit: set comparison, grounding check, event sequencing with a stubbed model. Integration: one recorded run on scenario 0412. A deliberate-fault test: stub the Tracer to drop a lot and assert the disagreement banner appears.
