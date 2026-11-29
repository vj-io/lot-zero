---
inclusion: always
---

# Product

**LOT ZERO** — open-source food recall and traceability engine. Reads legacy formats (EDI X12, fax, CSV, chat photos), builds one EPCIS 2.0 / FSMA 204 event graph, traces a lot backward and forward, exports the FDA sortable spreadsheet.

Built for Kiroween 2026, **Frankenstein** category. Full detail: `GOAL.md`, `PRD.md`.

## Primary user

A QA / food-safety manager at a small or mid-size food manufacturer. Not a developer. Under time pressure. Needs a correct file, fast.

## Product rules

1. **The engine is the truth.** Affected lots and locations come only from the deterministic trace engine. Agents and models explain and orchestrate; they never decide scope.
2. **Nothing unconfirmed becomes a record.** Model-extracted data is pending until a human confirms it.
3. **The costume is not a wall.** Spooky styling encodes meaning and is removable with Lights On.
4. **Measured, not staged.** Durations, counts and pounds shown in the UI are computed at runtime. Never hardcode a demo outcome.
5. **Synthetic only.** No real companies, people or supplier data.
6. **Not legal advice.** The disclaimer stays visible on export screens.

## Non-goals

Accounts and billing, native apps, full X12 coverage, certified compliance.

## Priorities

P0 before P1 before P2 (see PRD §5). When in doubt, protect: the no-login demo flow, export correctness, accessibility.
