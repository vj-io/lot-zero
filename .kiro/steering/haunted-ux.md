---
inclusion: fileMatch
fileMatchPattern: "apps/web/**"
---

# Haunted UX

Direction: a plague-doctor's laboratory that is also a control room. Restrained, not cartoon.

## Tokens (CSS variables; both themes define all of them)

| Token | Haunted | Lights On | Meaning |
|-------|---------|-----------|---------|
| `--bg` | `#0B0A10` | `#FFFFFF` | page |
| `--surface` | `#15131C` | `#F5F5F4` | panels |
| `--text` | `#E8E2D0` | `#1C1917` | body |
| `--ok` | `#7CFFB2` | `#047857` | healthy flow |
| `--danger` | `#FF3B3B` | `#B91C1C` | affected flow |
| `--accent` | `#B08D57` | `#1D4ED8` | controls |

Never hardcode colours in components. Check AA contrast for every text/background pair in both themes.

## Type

Serif display for headings; monospace for lot codes, quantities and times; a plain sans for body. Lot codes are always selectable text.

## Rules

1. **Meaning first.** Red means affected. The clock is the regulatory deadline. Motion shows direction of flow. Decoration that encodes nothing is removed.
2. **Never colour alone.** Affected nodes also get an icon and a text label.
3. **Plain term beside themed term.** "Exorcise · Generate FDA export". "Possess · Trace this lot".
4. **Lights On** switches tokens and removes textures, flicker and themed copy. Layout stays identical.
5. **Reduced motion.** With `prefers-reduced-motion`, the spread is shown as an instant state change with a step counter.
6. **Table twin.** Every graph view has a sortable table with the same data, reachable by keyboard.
7. **Graph layout.** Columns by tier, left to right: farm → cooler → processor → DC → store. Stores collapse into a group per DC showing "n affected / total", expandable.
8. **Empty and error states are plain.** No jokes when something has failed.
9. **The demo path is one obvious button** on first load.

## Signature moments (spend polish here)

- Spread animation: about 400 ms per tier, edges first, then nodes.
- Doom Clock: large monospace; freezes on export and shows measured elapsed time beneath.
- Exorcise button: one clear primary action; brief press feedback, then the download.
