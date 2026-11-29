# Requirements — Ghost Crew Agents

## Introduction

Four agents that run an investigation on top of the deterministic engine and explain it. They orchestrate tools; they never decide scope themselves.

## Requirements

### GC-R1 Investigation
**User story:** As a QA manager, I want the investigation run and explained for me, so that I can act and brief others quickly.
1. WHEN an investigation is started for TLC *t*, THE system SHALL run Tracer, Scribe, Herald and Auditor and stream their steps to the UI.
2. THE Tracer SHALL call `trace_lot` and `list_data_gaps` and summarise source, spread and data gaps.
3. THE Scribe SHALL call `export_fda_sheet` and `export_epcis` and return file links with row counts.
4. THE Herald SHALL draft a customer/retailer notice using only facts in the trace result.
5. THE Auditor SHALL make its own `trace_lot` and `scope_shrink` calls and compare lot and location sets with the Tracer's summary.

### GC-R2 Engine is the truth
1. THE system SHALL take every lot, location, quantity and count shown in agent output from tool results.
2. IF the Auditor's sets differ from the Tracer's stated sets, THEN THE system SHALL display a visible disagreement warning listing the differences.
3. THE system SHALL validate that every TLC and location named in agent text exists in the tool results, and SHALL flag any that do not.

### GC-R3 Drafts only
1. THE system SHALL label the Herald's output as a draft for human review and SHALL NOT send it anywhere.

### GC-R4 Transparency and failure
1. THE system SHALL show each tool call with its name, arguments and duration.
2. IF a tool call or model call fails, THEN THE system SHALL show the failure, stop that agent, and keep the engine's results available.

### GC-R5 Limits
1. THE system SHALL cap an investigation at a fixed number of model turns and tool calls, and rate-limit starts per IP.

### GC-R6 Shared tools
1. THE agents SHALL use the same `lotzero-mcp` tools that Kiro and the Crew app use.
