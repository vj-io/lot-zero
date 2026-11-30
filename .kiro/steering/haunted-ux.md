---
inclusion: fileMatch
fileMatchPattern: "apps/web/**"
---

# Haunted UX

Direction: a plague-doctor's laboratory that is also a control room. Restrained, not cartoon.

## Tokens (CSS variables; both themes define all of them)

| Token | Haunted | Lights On | Meaning |
|-------|---------|-----------|---------|
| `--bg` | `#0F1513` | `#F7F8F5` | page |
| `--surface` | `#161E1B` | `#FFFFFF` | panels |
| `--surface-2` | `#1D2723` | `#EEF1EC` | nested surfaces, table stripes |
| `--hairline` | `#2B3833` | `#D5DBD5` | dividers only |
| `--control` | `#6F8279` | `#7B867F` | control borders, "not reached" lines |
| `--text` | `#E8EEE9` | `#17201C` | body |
| `--text-muted` | `#A3B3AB` | `#4C5953` | secondary text |
| `--uncertain` | `#93A39B` | `#5F6B65` | unconfirmed or unknown state |
| `--danger` | `#FF5A4F` | `#B42318` | affected only |
| `--ok` | `#7CFFB2` | `#0B7A4B` | healthy flow |
| `--accent` | `#C9BBFF` | `#5A3FD6` | main button, focus ring |
| `--on-accent` | `#17102E` | `#FFFFFF` | text on `--accent` |
| `--paper` | `#ECE9E0` | `#FFFFFF` | fax/document surfaces |
| `--ink` | `#1B1D1A` | `#17201C` | text on `--paper` |

`--brass-*` is retired; do not use it.

Never hardcode colours in components. Check AA contrast for every text/background pair in both themes, and 3:1 for control borders.

## Type

Atkinson Hyperlegible Next (400/700/800) for text and Atkinson Hyperlegible Mono (400/600), both loaded via `next/font/google`. No serif display, no Bodoni, no IBM Plex. Numbers and lot codes are always mono with tabular figures. Lot codes are always selectable text.

Scale: landing headline 64/1.03 w800; page title 30/1.1 w800; panel title 17 w700; answer sentence 19 with its numbers at 21 mono 600; body 16/1.5; secondary 13-14; Doom Clock 50 mono 600; scope % 36 mono 600; table 14.

## Shape

1 px hairlines, no shadows or glass. Corners: 6 controls, 10 panels, 4 chips. Minimum target 44 px. Focus: 2 px `--accent` outline with 2 px offset.

## Rules

1. **Meaning first.** Red means affected. The clock is the regulatory deadline. Motion shows direction of flow. Decoration that encodes nothing is removed.
2. **Never colour alone.** Affected nodes also get an icon and a text label; affected links carry suture ticks.
3. **Plain term first, themed term as subtitle.** "Generate FDA export" with "Exorcise" below; "Lot trace" with "Possession".
4. **Lights On** switches tokens and removes textures, flicker and themed copy. Layout stays identical. Lights On keeps stitch marks.
5. **Reduced motion.** With `prefers-reduced-motion`, the spread is shown as an instant state change with a step counter.
6. **Table twin.** Every graph view has a sortable table with the same data, reachable by keyboard.
7. **Graph layout.** Columns by tier, left to right: farm → cooler → processor → DC → store. Stores collapse into a group per DC showing "n affected / total", expandable.
8. **Empty and error states are plain.** No jokes when something has failed.
9. **The demo path is one obvious button** on first load; it stays, plain-first ("Start the demo", themed "Start the Séance" below).
10. **One filled primary per panel.**
11. **A one-sentence answer above the map.** Its numbers always come from the API, never typed.

## Signature moments (spend polish here)

- Spread animation: the spread stitches in, about 400 ms per tier, lines first, then nodes, driven by one shared step counter.
- Landing: the sutures close on the lot toe-tag.
- Doom Clock: monospace; freezes on export and shows measured elapsed time beneath; never red.
- Export: one clear primary "Generate FDA export" with the themed "Exorcise" below it; brief press feedback, then the download.
