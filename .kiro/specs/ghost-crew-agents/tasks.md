# Tasks — Ghost Crew Agents

- [x] GC-1 MCP HTTP client to `lotzero-mcp`; tool-call wrapper recording name, args, duration, ok. _(GC-R4.1, GC-R6)_
- [x] GC-2 Agent definitions: prompts, tool allowlists, Zod output schemas. _(GC-R1)_
- [x] GC-3 `runInvestigation` pipeline emitting `CrewEvent`s; caps on turns and tool calls. _(GC-R1.1, GC-R5)_
- [x] GC-4 Set comparison and grounding check in code; unit tests incl. the dropped-lot fault. _(GC-R2)_
- [x] GC-5 SSE route `/api/crew/investigate` with rate limit and failure handling. _(GC-R4.2, GC-R5)_
- [x] GC-6 `GhostCrewPanel` with step list, tool chips, audit banner, draft box. _(GC-R1.1, GC-R3, GC-R4.1)_
- [x] GC-7 Recorded-run integration test on scenario 0412. _(GC-R1)_
- [x] GC-8 `list_data_gaps` MCP tool (orphans, missing KDEs, partners with no upstream events). _(GC-R1.2)_
