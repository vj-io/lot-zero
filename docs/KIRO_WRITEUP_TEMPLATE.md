# How we used Kiro — write-up template

Save the finished version as `docs/KIRO_WRITEUP.md`. One heading per topic the rules list, in this order. Use numbers from `docs/KIRO_LEDGER.md` and `docs/PBT_FINDINGS.md`. If something was not used, say "not used" and why — do not pad.

## Summary

| Feature | Count | One-line evidence |
|---------|------:|-------------------|
| Specs | ⟨n⟩ | `.kiro/specs/*` |
| EARS requirements | ⟨n⟩ | |
| Property-based tests | ⟨n⟩ | ⟨n⟩ real counterexamples |
| Hooks | ⟨n⟩ | fired ⟨n⟩ times; blocked ⟨n⟩ writes |
| Steering files | ⟨n⟩ | |
| Custom agents | ⟨n⟩ | |
| MCP servers | ⟨n⟩ | |
| Powers | ⟨n⟩ | |

## 1. Kiro IDE, CLI, Web, Crew — how they differed

| Surface | What we used it for | What it was best at | Where it fell short |
|---------|--------------------|---------------------|---------------------|
| IDE | | | |
| CLI | | | |
| Web | | | |
| Crew | | | |

## 2. Custom agents

For each of `edi-necromancer`, `fda-auditor`, `costume-designer`: what it is scoped to, which surface it ran in, and **one concrete incident** where it changed the outcome.

## 3. Agent hooks

| Hook | Trigger | What it automated | Times fired | A moment it mattered |
|------|---------|-------------------|------------:|----------------------|

## 4. Spec-driven development

- How the specs were structured (7 feature specs; requirement ID scheme; bugfix specs from PBT failures).
- One requirement followed end to end: EARS text → design decision → task → test.
- A mid-build change the spec absorbed.
- Compared with vibe coding: ⟨a real comparison, e.g. a prototype attempt⟩.

## 5. Steering

- Always-on vs file-matched strategy, and why the FSMA 204 glossary is file-matched.
- Before/after: one response without the glossary and one with it.
- The single rule that made the biggest difference.

## 6. MCP

- `lotzero-mcp`: tools, and the three consumers (Kiro, web agents, Crew app).
- What this made possible: Kiro could run a real trace against the seed while writing the trace UI.

## 7. Property-based testing

- The nine properties and which requirement each came from.
- Each real finding from `PBT_FINDINGS.md`: counterexample, root cause, fix.
- Which kinds of requirement suited PBT (round-trips, set relations, conservation) and which did not (UI).

## 8. Kiro powers

Which powers, what each replaced, any third-party integration we would not otherwise have used.

## What we would do differently

Two or three honest points.
