# Design — Haunted Map UI

Follows `.kiro/steering/haunted-ux.md`. Agent: `costume-designer`.

## Routes

| Route | Purpose |
|-------|---------|
| `/` | landing: one line, one button, disclaimer, three small "dead format" cards |
| `/seance` | main workspace: map + sidebar + clock |
| `/seance/intake` | upload and confirm (specs edi-ingest, fax-ingest) |
| `/seance/radar` | Recall Radar |
| `/about` | how it works, Kiro usage summary, sources for the statistics |

## Components

| Component | Notes |
|-----------|-------|
| `ThemeProvider`, `LightsToggle` | `data-theme` on `<html>`; tokens as CSS variables; choice in localStorage (try/catch) and a cookie to avoid flash |
| `SupplyMap` | `@xyflow/react`; custom `tieredLayout(nodes)` assigns x by tier, y by index; custom `LocationNode`, `StoreGroupNode`, `FlowEdge` |
| `usePossession(trace)` | drives the spread: computes per-tier reveal order from edge topology; exposes `step`, `play`, `skip`; honours reduced motion |
| `LotPicker` | search by TLC or product; preselects the scenario lot |
| `AffectedTable` | table twin; sortable columns; CSV copy |
| `DoomClock` | monospace; states idle / running / frozen; shows measured ms on freeze |
| `ExorciseButton` | calls export endpoints in parallel; reads `X-Row-Count`, `X-Generation-Ms` |
| `ScopeMeter` | two bars + percentage; text summary for screen readers |
| `ProvenanceBadge` | X12 / CSV / fax / chat, with confidence for extracted events |
| `Disclaimer`, `ResetDemo` | |

## Data

Server components fetch initial graph; client uses SWR-style fetch for trace, scope, export. No client-side computation of scope or counts.

## Layout

Desktop: map 2/3, sidebar 1/3, clock top-right. Under 768 px: table first, map behind a tab.

## Performance

Stores collapsed by default keeps the node count under about 15. Map code-split from landing. Fonts self-hosted, `display: swap`.

## Testing

Playwright: flow A end to end (asserts a download and that the displayed counts equal the API response); theme toggle persists; keyboard-only run of flow A; reduced-motion run; 375 px viewport. axe scan on each route in both themes.
