# Restyle spec — candidate A "Stitched Lab" (chosen 30 Nov 2026)

Blend: brag-styles `ops-desk` structure + Apple HIG as the quality bar + one Frankenstein signature (the suture).
A restyle, not a library swap: keep the Tailwind `@theme` token names in `apps/web/app/globals.css`, change values.
Mock-ups (the visual target): `mocks/` (HTML) and `shots/a-hero-dark.png`, `shots/a-work-dark.png`,
`shots/a-hero-light.png`, `shots/a-work-light.png` in this folder.

## Colour tokens (same names as globals.css)
| Token | Haunted (dark) | Lights On | Contrast measured |
|---|---|---|---|
| `--bg` | `#0F1513` | `#F7F8F5` | |
| `--surface` | `#161E1B` | `#FFFFFF` | |
| `--surface-2` | `#1D2723` | `#EEF1EC` | |
| `--hairline` (dividers only) | `#2B3833` | `#D5DBD5` | |
| `--control` (borders, "not reached" lines) | `#6F8279` | `#7B867F` | dark 3.76–4.53, light 3.32–3.78 |
| `--text` | `#E8EEE9` | `#17201C` | dark 13.1–15.7, light 14.6–15.6 |
| `--text-muted` | `#A3B3AB` | `#4C5953` | dark 7.0–8.4, light 6.4–7.3 |
| `--uncertain` | `#93A39B` | `#5F6B65` | dark 5.82–6.99, light 4.88–5.56 |
| `--danger` (affected only) | `#FF5A4F` | `#B42318` | dark 5.0–6.0, light 5.77–6.57 |
| `--ok` | `#7CFFB2` | `#0B7A4B` | dark 13.6, light 4.73–5.39 |
| `--accent` (main button, focus ring) | `#C9BBFF` | `#5A3FD6` | dark 9.7–10.6, light 6.3–6.7 |
| `--on-accent` | `#17102E` | `#FFFFFF` | dark 10.47, light 6.74 |
| `--paper` | `#ECE9E0` | `#FFFFFF` | |
| `--ink` | `#1B1D1A` | `#17201C` | 13.98 on paper |
Lights On "affected" underline on records: `#B42318` (5.42 on paper). Retire `--brass-*` (keep class names, restyle).

## Type
`next/font/google`: `Atkinson_Hyperlegible_Next` (400/700/800) and `Atkinson_Hyperlegible_Mono` (400/600); drop Bodoni
Moda and IBM Plex. Scale (px): landing headline 64/1.03 w800 tracking −0.015em; page title 30/1.1 w800; panel title 17
w700; answer sentence 19 (numbers 21, mono 600); body 16/1.5; secondary 13–14; clock 50 mono 600; scope % 36 mono 600;
table 14; map node name 14/700, node detail 13. Numbers and lot codes always mono with tabular figures (the mono face
keeps `0` and `O` apart: `TLC-ROM-0412`, `BOL-CH-22O417`).

## Spacing, corners, borders
4 px grid; page gutter 32; panel padding 14/20; panel gaps 14–20. Corners: 6 controls, 10 panels, 4 records/chips.
1 px hairline borders; no shadows, no glass. Lights On toe-tag gets a 1 px control-colour outline.

## Components
- Buttons: at most one filled primary per panel; two-line label — plain words on top, themed word below in 13 px
  (e.g. "Generate FDA export" / "Exorcise"; "Start the demo" / "Start the Séance"); Lights On hides the themed line.
  Secondary buttons outlined in `--control`. Min height 44 px.
- Page header: plain title first, themed word as a quiet subtitle ("Lot trace" · Possession; "FDA 24-hour deadline" ·
  Doom Clock). One answer sentence above the map: "Reached 30 locations and 25 of 40 stores through 2 DCs. 7 affected
  lots. 2,544 lb at stores in lot-level scope." Keep the existing `data-testid`s (`count-lots` etc.) on the numbers.
- Workspace layout at 1440×900: header + answer sentence, then map (left, ~2/3) and right column (clock with the export
  button, then the scope meter), the table head visible above the fold; guide cards move below the table.
- Table: sticky `surface-2` header 44 px; sort buttons ≥ 44×44; numbers right-aligned mono.
- Map nodes: `surface-2` fill; affected = 1.5 px red border + ring-and-dot mark + the word; Patient Zero 2.5 px border;
  not reached = "Not reached" in muted text. Edges: affected = 2 px red + stitch overlay (same path,
  `stroke-width:10; stroke-dasharray:2 11`); not reached = 1.5 px `--control`. Store groups "13 affected / 24".
- Clock: mono 50 px in `--text`; idle state muted, never red.
- Scope meter: SKU bar `--control`, lot bar `--danger`, each labelled with pounds above.
- Status / data-gap chips: mono 12 px, hairline border; "Check" and low-confidence chips dashed `--uncertain`, never
  red.
- Focus: 2 px `--accent` outline, 2 px offset. Targets ≥ 44 px.
- Landing hero: headline left; right side three record cards (X12 856 text, the fax fields, the chat batch card) whose
  lot codes are underlined red, with sutures (stitched paths) running into a lot toe-tag "TLC-ROM-0412 · Romaine,
  whole head · ◉ Patient Zero". Caption: synthetic sample records.
- Lights On toggle: a clear two-state control (e.g. "Lights On" with `aria-pressed`, and a visible state that reads
  unambiguously — the current "Lights On: off" was called ambiguous by a judge).

## Motion
The spread draws the stitches tier by tier (~400 ms per tier), lines first, then nodes, driven by one shared step
counter (React Flow mounts edges after nodes; per-element CSS delays desync). Appearances are cuts ≤ 100 ms. Reduced
motion: final state at once.

## How "haunted" shows up
The suture and toe-tag (the only signature), the night-lab palette, themed subtitles. Remove plate labels, double
rules and the brass gradient — keep those class names but restyle so test selectors don't break. Lights On keeps the
stitch marks (they carry meaning) and removes themed copy and the fax scan-line texture.

## Steering (`.kiro/steering/haunted-ux.md`) changes
Replace the tokens table and the type rule. Rule 3 → "plain term first, themed term as subtitle". Rule 2 adds
"affected links carry suture ticks". Add "one filled primary per panel" and "a one-sentence answer above the map".
Signature moments: the spread stitches in; the landing sutures close on the tag. Rule 9: the demo button stays,
plain-first.

## Risks
React Flow overrides must stay outside CSS layers. Before flipping label order, search tests for `Possess`,
`Exorcise`, `Doom Clock`, `plate-label`, `brass` — accessible names change. Keep Lights On (a plain-wording switch for
buyers) although HIG discourages app-only theme switches.

## Film
Keep Opuscar `visual-investigation`; its signature (sources → one moment on one clock) becomes three sutures drawing
from the X12, fax and chat records into the `TLC-ROM-0412` toe-tag while the Doom Clock runs. Screen-recorded middle:
brag-styles `ops-desk` demo mode skinned with A's colours (cursor presses Generate FDA export, a ring spreads, export
tiles flip one by one).
