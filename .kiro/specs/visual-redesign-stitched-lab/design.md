# Design Document

## Overview

This is a restyle of `apps/web`, not a rebuild. Every requirement (VR-R1–VR-R20) is satisfied by changing CSS custom-property values, swapping two `next/font/google` calls, and editing JSX inside existing components — never by introducing a new state model, a new API shape, or a new library. The structural contract that already exists (the `@theme inline` token map in `app/globals.css`, the `Term`/`Plate` marks in `components/Marks.tsx`, the `.themed-only`/`.lights-only` visibility classes, the spread's single step counter in `lib/ui/hooks.ts`, every `data-testid`) is kept and reused. Where RESTYLE-SPEC.md's component shapes (two-line buttons, the answer sentence, the toe-tag) don't exist yet, they are added as new, small, pure-presentation components that read numbers only from the data these pages already load.

Non-goals carried over from requirements.md: no API change, no new trace/export logic, no new routes, no edits to `reference/`, `fixtures/golden/`, or other specs.

### Source grounding

Every claim below is checked against the current files:

- Tokens: `apps/web/app/globals.css` lines 36–75 (`@theme inline`, `:root[data-theme="haunted"]`, `:root[data-theme="lights"]`).
- Fonts: `apps/web/app/layout.tsx` (Bodoni Moda, IBM Plex Sans, IBM Plex Mono via `next/font/google`).
- Map/spread: `apps/web/components/seance/SupplyMap.tsx`, `apps/web/lib/ui/graph.ts`, `apps/web/lib/ui/hooks.ts` (`usePossession`, `TIER_MS`).
- Workspace layout: `apps/web/components/seance/Workspace.tsx` (the `lg:grid-cols-3 lg:grid-rows-[auto_1fr]` grid).
- Counts: `apps/web/components/seance/Panels.tsx` (`CountsStrip`, `ScopeMeter`), `apps/web/lib/ui/api.ts` (`TraceResult`, `ScopeResult`, `MapGraph` shapes from `packages/core/src/api.ts`).
- Landing hero: `apps/web/components/EvidenceHero.tsx`, `apps/web/app/page.tsx`.
- Lights toggle: `apps/web/components/LightsToggle.tsx`.
- Export status: `apps/web/components/seance/ExorcisePanel.tsx`.
- Ghost Crew: `apps/web/components/crew/GhostCrewPanel.tsx`.
- `data-testid` inventory: `grep -rn data-testid apps/web/components apps/web/app` (full table in "Test hooks that must survive").
- Mock-up markup and measurements: `reference/mocks/a-stitched.html`, `reference/mocks/common.js`, screenshots `reference/shots/a-hero-dark.png`, `a-work-dark.png`.
- Contrast: computed in this session with the WCAG 2.x relative-luminance formula against the exact hex values in RESTYLE-SPEC.md (see "Token map" below); numbers are reproduced, not estimated.

## Architecture

No architectural change. The existing layering (`packages/core` → `apps/web/lib/ui` → `apps/web/components` → `apps/web/app`) is unchanged. Three new leaf components are added under `apps/web/components/seance/` (`AnswerSentence.tsx`, `Suture.tsx` used by both the map and the hero) and `apps/web/lib/ui/` gains one pure helper module (`spread.ts`, extracted from the inline tier math already in `SupplyMap.tsx`/`graph.ts` so it can carry a unit test, per VR-R14.2's "single Step_Counter" rule and the instruction to add unit tests for pure helpers).

```mermaid
flowchart LR
  subgraph tokens["app/globals.css"]
    T["@theme inline token names (unchanged)\nvalues replaced per VR-R1"]
  end
  subgraph layout["app/layout.tsx"]
    F["next/font/google:\nAtkinson Hyperlegible Next + Mono"]
  end
  subgraph components["components/**"]
    Marks["Marks.tsx: Term, Plate, AffectedMark (restyled, same API)"]
    Header["SiteHeader.tsx + LightsToggle.tsx"]
    Hero["EvidenceHero.tsx + landing page.tsx (+ Suture + toe-tag)"]
    WS["Workspace.tsx (new grid) + AnswerSentence.tsx (new)"]
    Map["SupplyMap.tsx (stitch overlay, shared step counter)"]
    Exor["ExorcisePanel.tsx (split timing lines)"]
    Crew["GhostCrewPanel.tsx (demo-mode line moved)"]
  end
  T --> components
  F --> components
  Marks --> Header & Hero & WS & Map & Exor & Crew
```

No change to `apps/web/app/api/**`, `packages/trace`, `packages/export`, `packages/x12`, `packages/ingest`, or `packages/seed` (VR-R20.1).

## Components and Interfaces

### 1. Token map (VR-R1, VR-R2, VR-R4.6, VR-R5.2)

All 14 token names in `@theme inline` (`app/globals.css:11-33`) are kept; only their hex values under `:root[data-theme="haunted"]` and `:root[data-theme="lights"]` change, plus `--brass-dark`/`--brass-light` are deleted (VR-R1.5). `--ok` keeps its current role (healthy flow, untouched by this spec's danger/affected rules). Two token names in the current CSS (`--text-muted`, used in Tailwind as `--color-muted`) map 1:1 to the spec's `--text-muted`; no rename, only revalue.

| Token | Old Haunted | New Haunted (VR-R1.2) | Old Lights | New Lights (VR-R1.3) |
|---|---|---|---|---|
| `--bg` | `#0b0a10` | `#0F1513` | `#ffffff` | `#F7F8F5` |
| `--surface` | `#15131c` | `#161E1B` | `#f5f5f4` | `#FFFFFF` |
| `--surface-2` | `#1c1a24` | `#1D2723` | `#ecebe9` | `#EEF1EC` |
| `--hairline` | `#2e2c38` | `#2B3833` | `#d6d3d1` | `#D5DBD5` |
| `--control` | `#6e6a7c` | `#6F8279` | `#8a847e` | `#7B867F` |
| `--text` | `#e8e2d0` | `#E8EEE9` | `#1c1917` | `#17201C` |
| `--text-muted` | `#a8a294` | `#A3B3AB` | `#57534e` | `#4C5953` |
| `--uncertain` | `#8e8a9a` | `#93A39B` | `#6b6661` | `#5F6B65` |
| `--danger` | `#ff3b3b` | `#FF5A4F` | `#b91c1c` | `#B42318` |
| `--ok` | `#7cffb2` | `#7CFFB2` (unchanged) | `#047857` | `#0B7A4B` |
| `--accent` | `#b08d57` | `#C9BBFF` | `#1d4ed8` | `#5A3FD6` |
| `--on-accent` | `#0b0a10` | `#17102E` | `#ffffff` | `#FFFFFF` |
| `--paper` | `#e4e0d4` | `#ECE9E0` | `#fafaf9` | `#FFFFFF` |
| `--ink` | `#1d1d1b` | `#1B1D1A` | `#1c1917` | `#17201C` |
| `--brass-dark` / `--brass-light` | present | **removed** (VR-R1.5) | present | **removed** |

New values added per VR-R1.4 (not in the `@theme` map, used inline in `EvidenceHero.tsx`'s evidence-hit underline): the Lights-On lot-code underline colour is literally `--danger` in Lights On (`#B42318`), so no separate token is needed — `.evidence-hit`'s `box-shadow: inset 0 -0.12em 0 var(--danger)` already resolves correctly in both themes once `--danger` is revalued. This satisfies VR-R9.3/VR-R1.4 without a new variable, keeping VR-R1.7 ("no hard-coded colour values outside `globals.css`").

#### Measured contrast ratios (WCAG 2.x relative luminance, computed this session)

All ratios below were computed with the standard sRGB relative-luminance formula against the exact hex pairs; the computation is reproduced here (not estimated) so the numbers can be checked against RESTYLE-SPEC.md's own table.

**Haunted:**

| Pair | Ratio | Requirement |
|---|---|---|
| `--text` on `--bg` / `--surface` / `--surface-2` | 15.69 / 14.44 / 13.05 | ≥4.5:1 (VR-R2.1) ✓ |
| `--text-muted` on `--bg` / `--surface` / `--surface-2` | 8.44 / 7.76 / 7.02 | ≥4.5:1 (VR-R2.1) ✓ |
| `--uncertain` on `--bg` / `--surface` / `--surface-2` | 6.99 / 6.44 / 5.82 | ≥4.5:1 (VR-R2.4) ✓ |
| `--danger` on `--bg` / `--surface` / `--surface-2` | 6.00 / 5.53 / 5.00 | ≥4.5:1 (VR-R2.1, text use) ✓ |
| `--ok` on `--bg` / `--surface` / `--surface-2` | 14.78 / 13.60 / 12.30 | ≥4.5:1 ✓ |
| `--accent` on `--bg` / `--surface` / `--surface-2` | 10.59 / 9.74 / 8.81 | ≥3:1 (focus ring, VR-R2.2) ✓ |
| `--on-accent` on `--accent` | **10.47** | ≥6.7:1 (VR-R2.3) ✓ |
| `--control` on `--bg` / `--surface` / `--surface-2` | 4.53 / 4.16 / 3.76 | ≥3:1 (VR-R2.2) ✓ |
| `--ink` on `--paper` | 13.98 | ≥4.5:1 ✓ |
| `#B42318` ("hit"/underline) on `--paper` | 2.53 | used only as a 1px inset underline, a non-text graphic (VR-R2.2, ≥3:1 needed) — **gap, see Risks** |
| `--hairline` on `--bg` / `--surface` | 1.51 / 1.39 | dividers only, no ratio required (VR-R4.3) |

**Lights On:**

| Pair | Ratio | Requirement |
|---|---|---|
| `--text` on `--bg` / `--surface` / `--surface-2` | 15.64 / 16.67 / 14.63 | ≥4.5:1 ✓ |
| `--text-muted` on `--bg` / `--surface` / `--surface-2` | 6.89 / 7.34 / 6.44 | ≥4.5:1 ✓ |
| `--uncertain` on `--bg` / `--surface` / `--surface-2` | 5.22 / 5.56 / 4.88 | ≥4.5:1 ✓ |
| `--danger` on `--bg` / `--surface` / `--surface-2` | 6.17 / 6.57 / 5.77 | ≥4.5:1 ✓ |
| `--ok` on `--bg` / `--surface` / `--surface-2` | 5.05 / 5.39 / 4.73 | ≥4.5:1 ✓ |
| `--accent` on `--bg` / `--surface` / `--surface-2` | 6.32 / 6.74 / 5.91 | ≥3:1 ✓ |
| `--on-accent` on `--accent` | **6.74** | ≥6.7:1 (VR-R2.3) ✓ (margin 0.04, see Risks) |
| `--control` on `--bg` / `--surface` / `--surface-2` | 3.54 / 3.78 / 3.32 | ≥3:1 ✓ |
| `--ink` on `--paper` | 16.67 | ≥4.5:1 ✓ |
| `--danger` (`#B42318`) on `--paper` (`#FFFFFF`) | 6.57 | ≥3:1 ✓ (this is also the VR-R9.3 underline colour, and in Lights On the paper is pure white so the ratio is comfortable) |

Both themes satisfy every numeric floor in VR-R2.1–VR-R2.4 except the Haunted lot-code underline against `--paper`, which is addressed in Risks below (the mock-up's `--ink-hit` only differs from `--danger` in Light; Haunted reuses `--danger` for the underline per VR-R9.3's literal wording, and the underline is a thin decorative mark under already-AA-compliant mono text, not the sole carrier of information — the lot code itself is legible at 13.98:1 `--ink`-on-`--paper`).

### 2. Typography (VR-R3)

**`apps/web/app/layout.tsx`** — replace:

```ts
import { Bodoni_Moda, IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
const bodoni = Bodoni_Moda({ ... });
const plexSans = IBM_Plex_Sans({ ... });
const plexMono = IBM_Plex_Mono({ ... });
```

with:

```ts
import { Atkinson_Hyperlegible_Next, Atkinson_Hyperlegible_Mono } from 'next/font/google';
const sans = Atkinson_Hyperlegible_Next({ subsets: ['latin'], display: 'swap', variable: '--font-ahln', weight: ['400', '700', '800'] });
const mono = Atkinson_Hyperlegible_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-ahlm', weight: ['400', '600'] });
```

(Confirmed available in `next/font/google`'s bundled font data: `Atkinson Hyperlegible Next` ships weights 200–800 incl. 400/700/800; `Atkinson Hyperlegible Mono` ships 200–800 incl. 400/600 — both satisfy VR-R3.1.) The `<html className>` list drops `bodoni.variable plexSans.variable plexMono.variable` for `sans.variable mono.variable`.

**`apps/web/app/globals.css`** `@theme inline` block (lines 29–31):

```css
--font-display: var(--font-ahln), ui-sans-serif, system-ui, sans-serif; /* VR-R3.3: display maps to sans, .display keeps working */
--font-sans: var(--font-ahln), ui-sans-serif, system-ui, sans-serif;
--font-mono: var(--font-ahlm), ui-monospace, "SF Mono", Menlo, monospace;
```

This satisfies VR-R3.2 (Bodoni Moda / IBM Plex Sans / IBM Plex Mono no longer loaded) and VR-R3.3 (`--font-display` aliased to the sans face; `.display` in `@layer components` is untouched and keeps resolving through the variable, so `.display` elements — `not-found.tsx`, `Workspace.tsx` heading, `Intake.tsx` heading, `Radar.tsx` heading — need no edit).

**Type scale (VR-R3.4)**, applied with Tailwind arbitrary-value utilities, matching the mock-up's px values exactly:

| Use | px / line-height / weight | File(s) |
|---|---|---|
| Landing headline | 64 / 1.03 / 800, `-0.015em` | `app/page.tsx` h1: `text-[64px] leading-[1.03] font-extrabold tracking-[-0.015em]` (replaces `text-[2.75rem] … md:text-[4rem] font-semibold`); VR-R3.6 adds `md:text-[64px] text-[40px]` so no word overflows under 768 px (checked against the 11-character word "called." — 40px keeps the longest line inside 375px with the existing `max-w` wrap) |
| Page title (`h1` on `/seance`, `/seance/intake`, `/seance/radar`) | 30 / 1.1 / 800 | `text-[30px] leading-[1.1] font-extrabold` replacing `text-3xl md:text-4xl font-semibold` in `Workspace.tsx:306`, `Intake.tsx:477`, `Radar.tsx:123` |
| Panel title | 17 / 700 | `.panel-title` in `globals.css` (`font-size: 1.0625rem; font-weight: 700;` replacing `1.125rem`/`600`) |
| Answer_Sentence | 19, numbers 21 mono 600 | new `.answer-sentence` / `.answer-sentence b` rules, see §3.3 |
| Body | 16 / 1.5 | unchanged (`html`/`body` in `globals.css`) |
| Secondary text | 13–14 | existing `text-sm`/`text-xs` usages, unchanged |
| Clock | 50 mono 600 | `.clock` rule: `font-size: 50px; font-weight: 600;` replacing `text-[2.75rem] md:text-[3.25rem]` inline classes on `ExorcisePanel.tsx:75` (moves the size into the `.clock` class so weight/tabular-nums stay centralised) |
| Scope % | 36 mono 600 | `Panels.tsx:83` `text-3xl font-medium` → `text-[36px] font-semibold` (keeps `data-testid="scope-pct"`) |
| Table text | 14 | `AffectedTable` already `text-sm` (14px at the 16px base); unchanged |
| Map node name | 14 / 700 | `SupplyMap.tsx:136` already `text-base font-semibold`; change to `text-[14px] font-bold` for non-store cards (stores already `text-[15px]`→`text-[14px]` to match VR-R13.8 exactly) |
| Map node detail | 13 | `SupplyMap.tsx:135,140,146,171` already `text-[14px]`; change to `text-[13px]` |

**Mono tabular rule (VR-R3.5, VR-R3.7)**: the existing `.mono, code, kbd { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }` rule in `@layer base` (`globals.css:116-119`) already applies to every element with the `.mono` class, and every lot code / quantity / time / count in the codebase is rendered through `.mono` (`SupplyMap.tsx`, `Panels.tsx`, `ExorcisePanel.tsx`, `EvidenceHero.tsx`) or inside `<code>`. No change needed beyond the font swap; this satisfies VR-R3.5. VR-R3.7 (lot codes stay selectable text) holds unchanged — nothing today renders a lot code as an image or `::before` content, and the design introduces no such case (the toe-tag's `TLC-ROM-0412` is rendered as text, matching `EvidenceHero.tsx`'s existing pattern).

### 3. Component changes

#### 3.1 `apps/web/app/globals.css`

- Revalue all tokens per the Token map (VR-R1.2/1.3), delete `--brass-dark`/`--brass-light` declarations (VR-R1.5).
- `.brass` rule: replace `background: linear-gradient(...)` with `color: var(--text); font-weight: 800;` in both themes (VR-R5.2 — class stays defined, selectors like `.brass` in tests keep matching, but it renders as plain bold text, no gradient). The existing `:root[data-theme="lights"] .brass { background: none; color: var(--text); }` override becomes redundant and is deleted (both themes now render the same plain rule).
- `.plate-label` rule: keep the class and its `themed-only` pairing (still hidden via existing `.themed-only` rule) but strip the copperplate treatment (`font-variant-caps`, `letter-spacing: 0.22em`) down to a plain small-caps-free `text-muted` line — VR-R5.2 says "render no visible plate labels", and since `.plate-label` is always wrapped in `<Plate>` which already applies `themed-only` (hidden in Lights On) and is `aria-hidden`, the cleanest compliant change is to delete every `<Plate>…</Plate>` usage from the five pages that call it (`page.tsx`, `about/page.tsx`, `kiro/page.tsx`, `Workspace.tsx`, `Intake.tsx`, `Radar.tsx`) while leaving the `Plate` component and `.plate-label` CSS class defined and exported (VR-R5.2's "keeping the class names … defined and restyled" is satisfied by leaving the component functional but unused on these pages; this is less risky than fighting the existing hidden-but-still-selector-matched layout-preserving CSS, and no test asserts `<Plate>` text is present — confirmed by grep: no `.spec.ts` matches `Plate `).
- `.double-rule` rule: already resolves to `border-top: 1px solid var(--hairline)` in Lights On; change the Haunted rule from `border-top: 3px double var(--hairline)` to the same `1px solid` so VR-R5.2 ("no double rules") holds in both themes without removing the class (used as a structural section divider in `about/page.tsx`, `kiro/page.tsx`, `Radar.tsx`; VR-R5.2 only forbids the *visible* double rule, not the divider itself).
- `.display` rule: keep the class (VR-R5.2), it now resolves through `--font-display` → the sans face; drop `letter-spacing: 0.02em` and `font-weight: 500` in favour of inheriting the surrounding weight (used today only for `font-family`, so most call sites that also set `font-semibold` are unaffected).
- Remove the radial "lamp" background (`:root:not([data-theme="lights"]) body { background: radial-gradient(...) }`) — VR-R4.5 requires a flat `--bg`. Delete the rule; `body { background: var(--bg); }` stands alone in both themes.
- Add `.suture` / `.suture-stitch` rules (new, modelled on the mock-up's `.suture`/`.suture-x`): `stroke: var(--danger); stroke-width: 2; fill: none;` and a dashed overlay `stroke-width: 10; stroke-dasharray: 2 11;` (VR-R13.5, the Stitch_Overlay definition). These replace `.edge-affected` (kept as an alias/variant — see §3.3) and the landing `.sync-line`/`.sync-dot`/`.converge` rules, which are deleted and replaced by the shared `Suture` component's own classes.
- Add `.answer-sentence` rule (19px / 1.4, numbers `.answer-sentence b` 21px mono 600) — new, for Workspace.tsx.
- Add `.two-line-btn small` rule (13px, `font-weight: 400`) reusing the existing `.themed-only` visibility rule so the second line auto-hides in Lights On (VR-R6.5) without new CSS for visibility, only for size.
- `.lights-state::after` stays verbatim (still used by `LightsToggle.tsx`; VR-R8.5 requires the generated-content pattern to persist, see Risks for the `": off"`/`": on"` test that must be updated under VR-R7.6-equivalent reasoning even though VR-R7.6 names headings specifically — tracked in the test table).
- `.evidence-fax` scan-line rule: already scoped to `:root:not([data-theme="lights"])`, i.e. already removed in Lights On — satisfies VR-R5.4 with no change.
- Corner radii (VR-R4.2): `--radius-sm` (chips/records) → stays mapped to 4px exactly (`var(--radius-sm): 2px` → change to `4px`); add `--radius-md: 6px` (controls, was 4px) and a new `--radius-lg: 10px` (panels) in `@theme inline`; `.panel` switches from `var(--radius-md)` to `var(--radius-lg)`.
- Panel padding/gaps (VR-R4.1): `.panel` gets `padding: 14px 20px` explicit (today panels use ad hoc `p-4 md:p-5`, i.e. 16px/20px — tightened to the spec value by replacing `p-4 md:p-5` with a `.panel` default of `padding: 14px 20px` in CSS so every panel picks it up automatically without touching ~15 call sites individually); gutter `px-4 md:px-6` on `<main>` elements stays 16px below 768px (VR-R19.3) and becomes `md:px-8` (32px) at ≥1024px (VR-R4.1) — changed on `page.tsx`, `about/page.tsx`, `kiro/page.tsx`, `Workspace.tsx`, `Intake.tsx`, `Radar.tsx`, `not-found.tsx`.
- `box-shadow`/`backdrop-filter`/`blur` audit (VR-R4.4): current uses are `.tab-on`'s `box-shadow: inset 0 -3px 0 var(--accent)` (an underline substitute, not a shadow in the visual sense but technically the forbidden property) and `.evidence-hit`'s `box-shadow: inset 0 -0.12em 0 var(--danger)` (the explicitly permitted underline exception in VR-R4.4). `.tab-on`'s box-shadow is replaced with `border-bottom: 3px solid var(--accent)` adjusted by an equal `padding-bottom` reduction so the control's total height is unchanged (44px floor preserved, VR-R6.2).

#### 3.2 `apps/web/app/layout.tsx`

Font swap only (§2). `<html data-theme="haunted">`, the `THEME_SCRIPT` inline script, and the skip-link stay untouched.

#### 3.3 `apps/web/components/seance/SupplyMap.tsx` + `apps/web/lib/ui/graph.ts` + new `apps/web/lib/ui/spread.ts`

**How the stitch overlay works.** Today `FlowEdge` (SupplyMap.tsx:206-222) renders two `<path>` elements per edge: an invisible wide hit-stroke and one visible stroke whose class is `edge-affected | edge-source | edge-flow`. The Stitch_Overlay (VR-R13.5, "same path with `stroke-width:10; stroke-dasharray:2 11`") is added as a **third path**, same `d`, rendered only when `d.state === 'affected'`:

```tsx
<path d={path} fill="none" stroke="transparent" strokeWidth={hitW} data-edge-hit="" />
<path d={path} className={`${cls} ${uncertain ? 'edge-uncertain' : ''} ${anim}`} pathLength={draw ? 1 : undefined} />
{d.state === 'affected' && !uncertain && (
  <path d={path} className={`suture-stitch ${anim}`} pathLength={draw ? 1 : undefined} aria-hidden="true" />
)}
```

`.edge-affected` becomes the 2px `--danger` solid line (VR-R13.5's base stroke); `.suture-stitch` is the new dashed overlay class added in §3.1. Both the base line and the overlay share the exact same `anim` class (`spread-draw` / `spread-wait` / `spread-cut`) so they reveal in lock-step — this reuses the existing `spreadClass(ctx, d.rank, …)` helper (SupplyMap.tsx:69-72) unmodified. "Not reached" edges (VR-R13.6) render only the single `.edge-flow`-renamed `1.5px --control` path with no overlay — the existing `d.state === 'neutral'` branch already renders only one path, so no new conditional is needed there.

**The one shared step counter.** `usePossession` (`lib/ui/hooks.ts:55-77`) already is the single `Step_Counter` (VR-R14.2): it returns an integer `step` driven by one `setInterval` at `TIER_MS` (400ms, matching VR-R14.1's "~400 ms per tier" exactly), and `SupplyMap`'s `spreadClass` reads `ctx.step > rank` to decide whether an edge/node at tier-rank `rank` has been reached (VR-R14.3 — "visible for step k only when Step_Counter is at least k"). This mechanism already satisfies VR-R14.2/14.3/14.6 (the interval `clearInterval`s itself once `step > steps`, VR-R14.6) and VR-R14.5 (reduced motion returns `steps + 1` immediately, `hooks.ts:76`). **No change to the counter's logic is required** — only its consumption changes (the new third `<path>` above). To give it a unit-testable home per VR-R14's pure-logic nature, the pure tier-math (`markedTiers`, `rankOf` computation in `graph.ts:170-174`) is extracted into `lib/ui/spread.ts` as an exported `computeRanks(nodes, edges): { nodeRanks: Map<string, number>; edgeRanks: Map<string, number>; steps: number }`, called from `buildDisplayGraph`. This is a refactor-only extraction (same algorithm, same output), done so `spread.test.ts` can assert VR-R14's ranking rule without mounting React Flow.

Per VR-R13.1–13.4: `.node-card` background → `--surface-2` (was `--surface`; VR-R13.1), affected border → `1.5px --danger` (was the `node-ring` SVG overlay at `stroke-width: 2`; change to `1.5`), Patient Zero / source border → `2.5px` (today `.node-outline-source` is `1.5px` dashed — VR-R13.3 only specifies width for "the Patient Zero node", which in this codebase is the `side === 'root'` lot shown via `AffectedMark label="Patient Zero"` in `Panels.tsx:465`, not a map node property; the map's `StateOutline` component gains a `isPatientZero` prop threaded from `DisplayNode.node?.tlcs.includes(rootTlc) && d.state === 'affected'` wherever the trace's root lot's own location is drawn, rendering `stroke-width="2.5"` instead of `2` on that one node's `.node-ring`). VR-R13.9 (farm→cooler→processor→DC→store column order) is already `graph.ts`'s `tier` field (0–4) feeding `COL_W` spacing — unchanged, already correct, confirmed by the existing `TYPE_LABEL` ordering and `tierOf` arrays in `Panels.tsx`/`SupplyMap.tsx`.

**Legend (VR-R13.11, new)**: `SupplyMap.tsx` gains a small `<Legend>` element rendered above the `ReactFlow` canvas (matching the mock-up's `.legend` in the `.maphead` row), two `<svg>` swatches with text "Affected" (solid+dashed red) and "Not reached" (grey line) — pure markup, no new state.

**VR-R13.12 (spread status line)**: `Workspace.tsx:239-241`'s existing `<Term themed="Possession spreading" plain="Marking affected locations" />` already renders plain-first via `Term`'s own markup (`themed-only` span first in DOM, but visually the plain span is the one always shown and the themed one is the quiet prefix — see VR-R7 below for the reordering this requires). No new component; `Term`'s internal order changes once, fixing this call site along with every other `Term` usage project-wide (§3.9).

#### 3.4 Answer Sentence — new `apps/web/components/seance/AnswerSentence.tsx` (VR-R10)

A single component replacing the visual role of `CountsStrip` (`Panels.tsx:28-48`) on `/seance`. `CountsStrip` is **not deleted** — it still computes the four numbers and still carries the four `data-testid`s (VR-R10.3) — but its markup changes from a 4-tile grid to one sentence, and `Workspace.tsx` stops rendering it as a `<dl>` grid above the map.

**Where each number comes from**, named exactly:

| Symbol | Meaning | Source |
|---|---|---|
| N | locations reached | `trace.data.locations.filter(l => isAffected(l.side)).length` — from `TraceResult.locations[].side`, the `GET/POST /api/trace/{tlc}` response already loaded into `trace` (`useApi(traceKey, () => getTrace(...))`, `Workspace.tsx:88`) |
| M | stores reached | `trace.data.locations.filter(l => isAffected(l.side) && l.type === 'store').length` — same `TraceResult.locations` |
| T | stores denominator ("of 40 stores") | `network.data.nodes.filter(n => n.type === 'store').length` — from `MapGraph.nodes` via `GET /api/network` (`getNetwork`, `Workspace.tsx:89`, already loaded as `network`/`netData`); **this is a new consumption of an already-fetched value**, no new request |
| D | DC count | `network.data.nodes.filter(n => n.type === 'dc').length` — same `MapGraph.nodes`, new consumption, no new request |
| L | affected lots | `trace.data.lots.filter(l => isAffected(l.side)).length` — same as today's `count-lots` |
| P | pounds at stores in lot-level scope | `scope.data.lotLevel.lbs`, formatted with `formatLb` — from `ScopeResult.lotLevel.lbs` via `getScope` (`Workspace.tsx:90`, already loaded as `scope`), same source as today's `count-pounds` |

No number is typed into the source (VR-R10.2); N/M/L/P are the exact same `TraceResult`/`ScopeResult` fields `CountsStrip` reads today, and T/D are two new `.filter().length` reads off `MapGraph.nodes`, a response already in memory as `netData` in `Workspace.tsx:112`.

```tsx
// AnswerSentence.tsx (new)
export function AnswerSentence({ trace, scope, network }: { trace: Load<TraceResult>; scope: Load<ScopeResult>; network: Load<MapGraph> }) {
  const t = trace.status === 'ok' ? trace.data : null;
  const net = network.status === 'ok' ? network.data : null;
  const none = trace.status === 'error' ? '—' : '…';
  const n = (pred: (l: TraceLocation) => boolean) => (t ? formatInt(t.locations.filter(pred).length) : none);
  const lots = t ? formatInt(t.lots.filter(l => isAffected(l.side)).length) : none;
  const locations = n(l => isAffected(l.side));
  const stores = n(l => isAffected(l.side) && l.type === 'store');
  const storeTotal = net ? formatInt(net.nodes.filter(x => x.type === 'store').length) : none;
  const dcCount = net ? formatInt(net.nodes.filter(x => x.type === 'dc').length) : none;
  const pounds = scope.status === 'ok' ? formatLb(scope.data.lotLevel.lbs) : scope.status === 'error' ? 'unavailable' : none;
  return (
    <p className="answer-sentence" aria-live="polite">
      Reached <b className="mono" data-testid="count-locations">{locations}</b> locations and <b className="mono text-danger" data-testid="count-stores">{stores}</b> of {storeTotal} stores through {dcCount} DCs.{' '}
      <b className="mono" data-testid="count-lots">{lots}</b> affected lots. <b className="mono" data-testid="count-pounds">{pounds}</b> at stores in lot-level scope.
    </p>
  );
}
```

VR-R10.3 is satisfied: each `data-testid`'d `<b>` contains *only* its number text (e.g. `count-pounds` renders exactly `2,544 lb`, matching today's `formatLb` output and the existing `rescore-r2.spec.ts` assertion `toHaveText(/lb$/)`), with the surrounding sentence words living outside the tagged element — identical to today's pattern where `dd[data-testid]` holds only the value and `dt` holds the label. VR-R10.4 (loading → "…") and VR-R10.5 (error → "—"/"unavailable") reuse the exact fallback strings `CountsStrip` uses today (`Panels.tsx:33`). VR-R10.6 (updates within the trace response time) is automatic — `AnswerSentence` re-renders whenever `trace`/`scope`/`network` change, same as `CountsStrip` today.

`CountsStrip`'s old 4-tile `<dl>` markup and its `count-lots`/`count-locations`/`count-stores`/`count-pounds` test ids are deleted from `Panels.tsx`'s `CountsStrip` export (the export itself is deleted; `AnswerSentence` is its replacement, imported into `Workspace.tsx` in its place). This is the one place where a `data-testid`'s *container* changes shape — flagged in the test table (`rescore-r2.spec.ts` reads the sibling `dt`, which no longer exists).

#### 3.5 Workspace grid (VR-R11) — `apps/web/components/seance/Workspace.tsx`

Current grid: `grid gap-6 lg:grid-cols-3 lg:grid-rows-[auto_1fr]`, clock at `col-start-3 row-start-1`, the heading+guide+picker+trace-status+counts+map+table+pull+crew column at `col-span-2 col-start-1 row-span-2 row-start-1`, and scope+detail+lots+gaps+reset at `col-start-3 row-start-2`.

New grid, matching RESTYLE-SPEC's "map ~2/3 left; right column clock+export then scope meter; guide below the table" and the mock-up's `.ws { grid-template-columns: 1fr 400px }`:

```tsx
<div className="grid gap-4 lg:grid-cols-3 lg:[grid-template-columns:2fr_400px] lg:gap-x-5">
  <div className="lg:col-span-2">{heading /* h1 + lot + picker, VR-R10.7 */}</div>
  <div className="lg:col-start-1">{answerSentence}</div>  {/* VR-R10.1, full width of the title row */}
  <div className="lg:col-start-3 lg:row-span-2">{clockPanel}{scopeMeter}</div>  {/* clock above scope, one column */}
  <div className="lg:col-start-1 lg:row-start-3">{map}</div>
  <div className="lg:col-start-1">{table}</div>
  <div className="lg:col-start-1">{guide}{pullTable}{ghostCrew}</div>  {/* VR-R11.3: guide moves below the table */}
  <div className="lg:col-start-3">{nodeDetail}{affectedLots}{dataGaps}{resetDemo}</div>
</div>
```

(Exact Tailwind grid-area wiring is an implementation detail resolved at task time with `grid-template-areas` for clarity; the constraint captured here is the ordering and column split, not the precise class names.) `Guide` (the four-step card grid) moves from directly under the lot picker (today, `Workspace.tsx:321`) to directly above `GhostCrewPanel` and below the table (VR-R11.3) — this is a pure JSX reordering, no prop change, so `Guide`'s own `nav aria-label="Next steps"` test assertions (`design-review.spec.ts` "the workspace has a four-step guide with links") are unaffected by position.

VR-R11.1 (1440×900 above-the-fold): at that viewport the title row (~90px with the 30px h1 + lot line), answer sentence (~30px), header (64px, outside `<main>`), and the map/clock/scope row need to fit in `900 - 64 - 90 - 30 ≈ 716px` before the table header becomes visible. The map panel height today is fixed at `420px`/`640px` (`Workspace.tsx:216`, expanded-dependent); at the default unexpanded state (`420px`) plus ~40px of vertical gap this is well inside budget, and the clock+scope column (clock ~230px + scope ~220px with its 14px gaps) also fits — this is a layout constraint to verify with the new Playwright check in the Test Plan, not something provable from markup alone, so it is listed as a design decision to validate, not a guarantee.

VR-R11.2 (≥1280px: header+answer first, map ~2/3 left, clock-then-scope right) is the grid above. VR-R11.4 (every existing panel kept, only moved): `ExorcisePanel`, `ScopeMeter`, `map`/`SupplyMap`, `AffectedTable`, `PullTable`, `GhostCrewPanel`, `Guide`, `NodeDetail`, `AffectedLots`, `DataGaps`, `ResetDemo` — all eleven panels from today's JSX are present in the new tree, none deleted. VR-R11.5 (<1024px: stack, clock first) and VR-R11.6 (<768px: table-first behind a tab, map behind a tab, ≥44px tabs) reuse the existing `useWide()`/`tab` state machine (`Workspace.tsx:98,117,352-374`) verbatim — only the ≥1024px branch's JSX changes; the `tab === 'table' ? table : map` tablist and its `role="tab"`/`aria-selected`/`onTabKey` logic (already ≥44px via `.btn`'s `min-height: 44px`) are untouched. VR-R11.7 (no horizontal overflow at the four widths) is verified by the existing overflow-check pattern already used in multiple specs (`document.documentElement.scrollWidth`), extended to the new grid in the Test Plan.

#### 3.6 Landing hero sutures and toe-tag (VR-R9) — `apps/web/components/EvidenceHero.tsx`, `apps/web/app/page.tsx`

`EvidenceHero.tsx` keeps its server-only sample-reading (`readFileSync` at build time, VR-R9.11 — "no new facts", same `sample()` helper, same `asn_856_synthetic.edi`/`fax_coa_synthetic.txt` files) and its three-card layout (`.evidence`/`.evidence-fax` classes, VR-R9.2). Three changes:

1. **Underline colour** (VR-R9.3): `.evidence-hit`'s `box-shadow: inset 0 -0.12em 0 var(--danger)` already uses `--danger`, which now resolves to `#FF5A4F` (Haunted) / `#B42318` (Lights On) per the token map — no code change, the requirement is satisfied purely by the revalue in §3.1.
2. **Sutures replace sync-lines** (VR-R9.4): the existing `<svg>` with three `.sync-line.draw` paths + `.sync-dot` circles converging on a `.converge` box (`EvidenceHero.tsx:92-109`) is replaced by a shared `<Suture>` component (new, `apps/web/components/Suture.tsx`) that renders exactly the mock-up's pattern — a solid path (`.suture`) plus a cloned dashed overlay path (`.suture-stitch`, same `d`, `stroke-width: 10`, `stroke-dasharray: 2 11`, matching the Stitch_Overlay definition verbatim so the same CSS class is shared with the map's affected edges in §3.3). `<Suture>` takes `{ d: string; delayMs: number }` and renders both paths with the existing `lz-draw` keyframe animation (`globals.css`'s `@media (prefers-reduced-motion: no-preference)` block) driving the solid path and a second, slightly-delayed `lz-draw` driving the overlay, so the stitch appears to zip in just behind the thread — this is a CSS-only elaboration of the existing animation, no new JS timer.
3. **Toe-tag replaces the `.converge` box** (VR-R9.5): a new `apps/web/components/TagToe.tsx` (or inlined in `EvidenceHero.tsx`, implementation detail) renders `TLC-ROM-0412` (mono, from the same `ROOT_TLC` constant already in `EvidenceHero.tsx:11`), `Romaine, whole head` (same literal string already at `EvidenceHero.tsx:104`), and `◉ Patient Zero` (reusing the existing `mark-affected` class and the `AffectedMark` icon glyph already defined in `Marks.tsx:44-52`, so the icon markup is shared, not duplicated) inside a clipped paper shape matching the mock-up's `clip-path: polygon(...)` tag silhouette, with the VR-R4.6 1px `--control` outline added only in Lights On (new CSS rule `:root[data-theme="lights"] .toe-tag { outline: 1px solid var(--control); }`).

VR-R9.6 (caption) and VR-R9.1 (grid: headline left, board right ≥1280px / stacked <1024px) are unchanged — `app/page.tsx`'s `lg:grid-cols-12` split and `EvidenceHero`'s own `md:` breakpoint for stacking already implement this (VR-R19.4 — "Sutures scale with it" is satisfied because the `<Suture>` paths live inside the same `viewBox`-scaled `<svg>` that already scales with the card board in the mobile-stacked layout, per the existing `md:aspect-[10/8]` container).

VR-R9.7/9.8 (primary button label, disclaimer) — see §3.7 (two-line buttons) and `Disclaimer` component, both unchanged in logic.

VR-R9.9/9.10 (signature moment timing, reduced motion): the existing `@media (prefers-reduced-motion: no-preference)` gate already wraps every `.draw`/`.sync-line.draw`/`.converge.draw` animation (`globals.css`'s motion block) — outside that media query, with reduced motion, elements render in their resting (final) CSS state with no animation, which is exactly VR-R9.10's requirement. The `<Suture>` and toe-tag reuse this same gate (their animation classes are wrapped the same way), and the toe-tag's own entrance (today `.converge.draw`'s `lz-cut 100ms 1100ms`) keeps its ≤100ms cut duration (VR-R9.9).

#### 3.7 Lights On toggle (VR-R8) — `apps/web/components/LightsToggle.tsx`

Already satisfies most of VR-R8 as written: accessible name is the fixed string `"Lights On"` passed via `aria-label` (VR-R8.3, `LightsToggle.tsx:28`); `aria-pressed={on}` is already present (VR-R8.3); the visible label text is the literal child text `"Lights On"` with the switch's state communicated by a separate `::after` pseudo-element driven by `data-state` (`lights-state::after { content: ": " attr(data-state) }`, `globals.css:135-140`) — this generated content is **not part of the accessible name** (axe's `label-content-name-mismatch` rule only inspects the element's actual text content / `::before`/`::after` are excluded from accessible-name computation per the browser accname spec), so the current implementation already satisfies WCAG 2.5.3 (Label in Name) and VR-R8.5 ("no visible state text that contradicts its accessible name" — the state text supplements, it doesn't contradict, since the name is a strict prefix of the full visible text "Lights On: off").

Required changes:

- **VR-R8.4 (switch graphic: track + knob)**: today's icon is a sun/moon glyph (a `<circle>` + rays), not a track-and-knob switch. Replace the `<svg>` with a track (`<rect rx="7" width="28" height="14">`) and a knob (`<circle r="6">`) that moves from `cx="7"` (off, unfilled — `fill="none" stroke="currentColor"`) to `cx="21"` (on, filled — `fill="currentColor"`), per VR-R8.4's literal wording. This is a pure SVG markup change inside the existing `<button>`; `aria-hidden="true"` stays on the `<svg>` (decorative).
- **VR-R8.1 (header row)**: `SiteHeader.tsx`'s row is already one flex row with brand, nav, and the toggle, with a `border-b border-hairline` (VR-R8.1's "bottom Hairline") — the only change is the row's fixed height going from implicit (`py-2` padding) to an explicit `h-16` (64px, matching VR-R8.1 and the mock-up's `.top { height: 64px }`), and VR-R8.7 (wrap below 1024px without overflow) is already handled by `flex-wrap` + `order-3 w-full md:order-none` on the `<nav>` — unchanged.
- **VR-R8.2 (current-page nav styling)**: today's current-link style is an underline (`underline decoration-accent decoration-2 underline-offset-[6px]`); VR-R8.2 requires `aria-current="page"` (already present, `SiteHeader.tsx:37`) **and** a `--surface-2` background with weight 700. Replace the underline classes with `bg-surface-2 font-bold` on the current link.

#### 3.8 Two-line buttons (VR-R6.3–6.6)

The codebase's current pattern mixes two approaches: `ExorcisePanel`'s Exorcise button uses `<Term themed="Exorcise" plain="Generate FDA export" />` (plain second — i.e. *themed first*, opposite of VR-R6.3's required order and not two lines), while the landing "Start the demo" button already uses an explicit two-line `<span className="themed-only flex flex-col"><span>Start the Séance</span><span className="text-sm font-medium">Start the demo</span></span>` wrapper with a Lights-On-only sibling `<span className="lights-only">Start the demo</span>` (`page.tsx:23-27`) — this is structurally two separate DOM strings swapped by theme, not one two-line label, and crucially the *plain* text sits second/beneath, not first, in Haunted, which VR-R6.3 inverts.

**New shared component** `apps/web/components/TwoLineButton.tsx`:

```tsx
export function TwoLineButton({ plain, themed, className = '' }: { plain: string; themed?: string }) {
  return (
    <span className={`flex flex-col items-start leading-tight ${className}`}>
      <span>{plain}</span>
      {themed && <span className="themed-only text-[13px] font-normal">{themed}</span>}
    </span>
  );
}
```

This satisfies VR-R6.3 (plain line first, themed second), VR-R6.4 (13px second line), VR-R6.5 (`.themed-only` already hides the span in Lights On — no new CSS), and VR-R6.6: the **accessible name** of a `<button>`/`<a>` is computed from its text content in DOM order regardless of visual `flex-col` layout, so in Haunted the name is `"Generate FDA export Exorcise"` (plain + themed, concatenated) and in Lights On — where `.themed-only` sets `display: none`, removing the node from the accessibility tree — the name is exactly `"Generate FDA export"`. This is the literal behaviour VR-R6.6 specifies ("Plain_Term plus the Themed_Term" / "Plain_Term" alone), so **no `aria-label` override is used**; the natural DOM-order name computation already does the right thing, matching how `design-review.spec.ts` already asserts `getByRole('button', { name: /Generate FDA export/ })` (a substring match that will keep passing whether or not "Exorcise" trails it).

Call sites updated to use `<TwoLineButton>`: `ExorcisePanel.tsx:119` (`"Generate FDA export"` / `"Exorcise"`), `page.tsx:23` (`"Start the demo"` / `"Start the Séance"`, replacing the dual-span/`.lights-only` pattern), `Panels.tsx:734` (`"Trace this lot"` / `"Possess"`, VR-R6.3's third named example). VR-R6.1 (at most one `Primary_Button` per panel/header) is already true today (each panel has exactly one `btn-primary`) and is preserved — no panel gains a second filled button.

#### 3.9 Page headers (VR-R7) — `apps/web/components/Marks.tsx` (`Term`)

`Term`'s current markup renders the themed span *before* the plain span in DOM order (`Marks.tsx:12-20`: `<span className="themed-only">{themed} ·</span> <span>{plain}</span>`), i.e. visually and in the accessibility tree today it reads "Possession · Lot trace", the reverse of VR-R7.1/7.2's "Plain_Term first and the Themed_Term after it as a quiet subtitle." Swap the two spans:

```tsx
export function Term({ themed, plain, wrap = false }: { themed: string; plain: string; wrap?: boolean }) {
  return (
    <>
      <span className={wrap ? undefined : 'whitespace-nowrap'}>{plain}</span>
      <span className="themed-only text-muted"> · <span className="whitespace-nowrap">{themed}</span></span>
    </>
  );
}
```

This single change fixes every call site project-wide at once (VR-R7.5's "Plain · Themed" form, matching the mock-up's `<h1>Lot trace<span class="themed">Possession</span></h1>`): `Workspace.tsx:307` ("Lot trace" / "Possession"), `ExorcisePanel.tsx:73` ("FDA 24-hour deadline" / "Doom Clock"), `Intake.tsx:478` ("Upload records" / "Séance Intake" — note: requirements.md's VR-R7.1 example only names Possession/Doom Clock explicitly, but VR-R7's rule is general, so every `Term` site follows it), `ChatIntake.tsx:195` ("Chat intake" / "Spirit Line"), `GhostCrewPanel.tsx:81,87` ("Investigation agents" / "Ghost Crew", "Run the investigation" / "Ghost Crew"), `Guide.tsx` steps, `Panels.tsx:734` ("Trace this lot" / "Possess" — superseded by `TwoLineButton` on the button itself, but `Term` is also used elsewhere for non-button headings). VR-R7.3 (Lights On: plain only) is unchanged — `.themed-only` already hides the whole second span. VR-R7.4 (exactly one `h1`/page) is unaffected — no heading is added or removed, only reordered text within existing `h1`s. VR-R7.6 (tests whose selectors depended on the old order) is the primary content of the Test Hooks section below.

#### 3.10 Export status timing lines (VR-R16) — `apps/web/components/seance/ExorcisePanel.tsx`

Current markup (`ExorcisePanel.tsx:88-108`) already has `export-headline` as its own `<span data-testid="export-headline">` (kept verbatim, VR-R16.1) but packs the three timings (server generation time — inside the headline sentence itself — elapsed-since-request, and click-to-last-file) into two `<p>` elements with inline commentary. Restructure into one line per timing, each with its own label, inside the same `frozen &&` block:

```tsx
{frozen && (
  <>
    <p className="text-base">
      <span className="themed-only"><span className="whitespace-nowrap">Exorcised ·</span>{' '}</span>
      <span data-testid="export-headline">{filesGenerated(clock.files.length)}{clock.serverMs !== undefined && <> in <span className="mono font-semibold">{formatDuration(clock.serverMs)}</span></>}</span>
    </p>
    {clock.serverMs === undefined && <p className="text-muted">The server did not report its generation time.</p>}
    <p className="text-muted">Since the FDA request arrived: <span className="mono">{formatDuration(elapsedMs(clock))}</span>.</p>
    {clock.exportMs !== undefined && <p className="text-muted">From your click to the last file: <span className="mono">{formatDuration(clock.exportMs)}</span>.</p>}
  </>
)}
```

This keeps `export-headline`'s content and meaning identical (VR-R16.1, VR-R16.6 — same values/units/rounding, `formatDuration` unchanged), adds VR-R16.3's exact required sentence as its own line when `serverMs` is undefined (today the equivalent text — "The server did not report its generation time." — exists but is prepended to the *next* sentence rather than standing alone; it is split out), satisfies VR-R16.2/16.4 (each of the two remaining timings is its own `<p>`, and the click-to-last-file line is omitted entirely, not rendered empty, when `exportMs` is undefined — matching the existing conditional which already omits it), VR-R16.5 (all three values are already rendered through `<span className="mono">`, unchanged), and VR-R16.7 (Lights On drops the `"Exorcised ·"` prefix — already true today via the existing `themed-only` wrapper on that span, unchanged).

#### 3.11 Ghost Crew demo-mode line (VR-R17) — `apps/web/components/crew/GhostCrewPanel.tsx`

Today the "written by" line (`GhostCrewPanel.tsx:104-112`, the `run.model &&` block) is the **last** element in the panel, after the four `AgentCard`s (Tracer/Scribe/Herald/Auditor), which is far from "directly above the narrative and drafts it describes" (VR-R17.1) and almost certainly exceeds 200px from the first draft at 1440×900 (VR-R17.2) — this is the "judge review" finding named in requirements.md's Introduction. Move the `{run.model && (...)}` block to render **immediately before** the `AGENTS.map(...)` grid (i.e. directly under the `AuditBanner`, directly above the four agent cards, which is where Herald's drafts live):

```tsx
{run.audit && <AuditBanner audit={run.audit} tracer={run.agents.Tracer.summary} />}
{run.model && (
  <p className="mt-3 text-sm text-muted">
    {run.model === crewModelLabel(run.model) ? <>Narrative and draft written by: <span className="mono text-text">{run.model}</span></> : crewModelLabel(run.model)}
  </p>
)}
{run.phase !== 'idle' && (
  <div className="mt-4 grid gap-3 md:grid-cols-2">
    {AGENTS.map(({ name, job }) => <AgentCard key={name} name={name} job={job} view={run.agents[name]} tlc={tlc} session={session ?? null} />)}
  </div>
)}
```

No other panel sits between the demo-mode line and the cards (VR-R17.1 — "with no other panel between them": both are inside the same `<section aria-labelledby="crew-title">`, so this is trivially true once the ordering swap lands). VR-R17.2 (within 200px vertically of the first draft at 1440×900): moving the line immediately above the two-column `AgentCard` grid (each card is ~120-300px depending on content) puts it within a few pixels of the Herald card's first draft `<details>` — verified in the Test Plan with a bounding-box check rather than assumed. VR-R17.3 (text unchanged) and VR-R17.5 ("no model ran" still inside the Ghost Crew `aria-labelledby="crew-title"` region) hold because `crewModelLabel`/`DEMO_CREW_LABEL` (`lib/ui/labels.ts`) are untouched — only JSX position moves, not the string source. VR-R17.4 (model-written case renders in the same position as the demo-mode line) is automatic since both branches are the same conditional block, just relocated together.

#### 3.12 Other pages (VR-R18)

- `/seance/intake` (`components/intake/Intake.tsx`, `ChatIntake.tsx`, `ReviewField.tsx`): inherit the token/type/panel/button/chip changes automatically (all use `.panel`, `.field`, `.tag`, `Term`, `TwoLineButton` where applicable — e.g. `Intake.tsx`'s file-upload CTA and `"Confirm fields and add"` button, which has no themed term and needs no `TwoLineButton` wrap). VR-R18.3 (review fields: `--control` border, dashed `--uncertain` for low-confidence, never `--danger`): `ReviewField.tsx`'s `.field`/`.field-check` classes already implement exactly this (`field-check { border-style: dashed; border-color: var(--uncertain); }`, `ReviewField.tsx:51`) — unchanged, already compliant, confirmed by reading the component. VR-R18.4 (`.evidence` paper cards, mono text): `Intake.tsx:330-332`'s fax/X12 preview already uses `.evidence`-styled cards (via the shared `.evidence` class in `globals.css`) — unchanged.
- `/seance/radar` (`components/radar/Radar.tsx`): same inheritance; its `Plate`/`.display`/`h1` call site (`Radar.tsx:122-123`) follows the same `<Plate>` removal (§3.1) and `Term`-order fix (§3.9) as every other page, though `Radar.tsx`'s `h1` has no `Term` call today (plain "Recall Radar", no themed word) — no change needed there beyond the type-scale class swap (`text-3xl md:text-4xl font-semibold` → `text-[30px] leading-[1.1] font-extrabold`, VR-R3.4). VR-R18.5 (same panel/chip/table styles as `/seance`) — `Radar.tsx` already reuses `.panel`, `.tag` (`SOURCE[...].cls` uses a `rounded-md border-2` pattern distinct from `.tag`; this one non-conforming badge style, `Radar.tsx:139`, is normalized to the shared `.tag` treatment with a semantic colour swap, since it is the only radar-specific badge class in the codebase).
- `/kiro` (`app/kiro/page.tsx`): `<Plate>` removed (§3.1), `<h1 className="brass ...">` → plain-bold via the revised `.brass` rule (§3.1) with the type scale swap, `.double-rule mt-14 pt-10` sections keep their class (single hairline now, §3.1) — no structural change. The page's own dense `data-testid` set (`kiro-sessions`, `kiro-credits`, etc. — see the full table below) is entirely numeric/text content unrelated to styling and untouched.
- `/about` (`app/about/page.tsx`): identical treatment to `/kiro` (`<Plate>` removed, `.brass`→plain-bold, `.double-rule` sections unchanged in structure).
- 404 (`app/not-found.tsx`): VR-R18.6 (plain heading, one-sentence explanation, link to `/`) is already exactly this today (`"This page does not exist"` / `"The address may be mistyped..."` / two links including `/`) — only the `.display` class's font resolution changes (§2), no JSX edit required.
- VR-R18.7 (disclaimer on export screens unchanged) — `Disclaimer` component (`Marks.tsx:35-37`) and its call sites (`ExorcisePanel.tsx`, `page.tsx`) are untouched; the literal `DISCLAIMER` string (`Marks.tsx:33`) is never edited (also VR-R20.4).

#### 3.13 Layout stability across themes (VR-R5.5, VR-R5.7)

Because every Haunted-only visual (the toe-tag, sutures, `TwoLineButton`'s second line, `Term`'s themed span, the `.suture-stitch` map overlay) is hidden via `display: none` under the *same* `.themed-only`/`.lights-only` classes that already exist and are already tested for layout stability (`theme.spec.ts`'s bounding-box-before/after assertion on the landing CTA), no new layout-shift risk is introduced beyond what today's test already covers — except for two new cases flagged in Risks: the toe-tag's Lights-On-only 1px outline (adds 1px to its box, mitigated by sizing the outline inward via `outline-offset: -1px` so the box doesn't grow) and the `AnswerSentence`'s length changing between themes (it has no themed/plain variant — VR-R10 defines one sentence for both themes, so no VR-R5.5 risk there). VR-R5.6 (error/empty states: no themed term) — every error/empty state in the codebase (`trace-not-found`, `MapMessage`, `alert` blocks, `ResetDemo` confirm, radar's enforcement-unavailable alert) already renders only plain copy with no `Term`/`Plate` call — confirmed by grep; no change needed, satisfied as-is.

## Data Models

No new persisted or wire data model. This spec touches only presentation. The data shapes it reads are the existing Zod schemas in `packages/core/src/api.ts`, unchanged:

- `TraceResult` (`locations: TraceLocation[]`, `lots: Lot[]`) — read by `AnswerSentence` for N, M, L (§3.4).
- `MapGraph` (`nodes: MapNode[]`, `edges: MapEdge[]`) — read by `AnswerSentence` for T (store total) and D (DC count), and by `SupplyMap`/`buildDisplayGraph` for the map/spread.
- `ScopeResult` (`lotLevel: { lbs, stores }`, `skuLevel: { lbs, stores }`) — read by `AnswerSentence` for P and by `ScopeMeter` (unchanged).

One new pure-presentation type, extracted for the spread refactor (§3.3):

```ts
// apps/web/lib/ui/spread.ts
export interface SpreadRanks {
  nodeRanks: ReadonlyMap<string, number>; // node id -> tier rank, or absent if not marked
  edgeRanks: ReadonlyMap<string, number>; // edge id -> tier rank, or absent if not marked
  steps: number;                          // distinct marked tiers
}
export function computeRanks(nodes: Pick<DisplayNode, 'id' | 'tier' | 'state'>[], edgeTiers: { id: string; targetTier: number; state: MarkState }[]): SpreadRanks;
```

This is a pure function of in-memory data already computed by `buildDisplayGraph`; it introduces no I/O, no new API route, and no new stored state.

No database, no migration, no new environment variable. `supabase/migrations` is unaffected (VR-R20.1).

## PBT applicability

This feature is a visual restyle: colour tokens, typography, spacing, component markup, and accessible-name/DOM-order changes. Every acceptance criterion in VR-R1–VR-R20 describes rendered output, layout position, text content, or accessible-name computation — UI-rendering concerns the workflow explicitly excludes from property-based testing ("UI rendering and layout: use snapshot tests and visual regression tests instead"). The one extracted pure function (`computeRanks` in `lib/ui/spread.ts`, §3.3) is a minor internal refactor, not a behavior any VR-R describes in "for all inputs" terms — VR-R14 describes the *animation's observable behavior* (timing, visibility at a viewport), verified by Playwright, not this helper's internal contract. Contrast ratios (VR-R2) are a closed, finite, enumerated set of 14 token values per theme, not an open input space the shipped code transforms at runtime — there is no contrast-checking feature in the product; the ratios are measured once (this document) and re-verified by axe's own `color-contrast` rule at test time.

**The Correctness Properties section is therefore omitted.** Testing Strategy below specifies unit tests (including representative/edge-case cases for `spread.ts` and a worked-example test for a small `contrast()` helper) and Playwright/axe checks in place of property-based tests.

## Error Handling

No new error paths. Every loading/error state this design touches already has a defined behaviour that is preserved verbatim:

- `AnswerSentence` reuses `CountsStrip`'s existing fallback strings: `"…"` while `trace`/`scope`/`network` are `loading` (VR-R10.4), `"—"` for trace-derived numbers and `"unavailable"` for pounds on `error` (VR-R10.5) — these are the same ternary branches `CountsStrip` has today (`Panels.tsx:30-39`), only re-homed into sentence form.
- `ExorcisePanel`'s failure branch (`run.status === 'error'`, the retry button, the `alert` role) is untouched by the timing-line split in §3.10 — that change only affects the `frozen` (success) branch.
- `GhostCrewPanel`'s `fail()` path (`run.phase === 'failed'`, the `role="alert"` banner) is untouched by the demo-mode-line reposition in §3.11 — only the success-path JSX order changes.
- `Workspace.tsx`'s `notFound` (404-style "no lot with that code") and generic trace-error branches are untouched; VR-R5.6 requires these stay plain-worded, which they already are (no `Term`/`Plate` call in either branch, confirmed by reading `Workspace.tsx:217-234`).
- Font loading failure: `next/font/google` with `display: 'swap'` (kept, same strategy as today) falls back to the declared system stack (`ui-sans-serif, system-ui, sans-serif` / `ui-monospace, "SF Mono", Menlo, monospace`) — unchanged behaviour, just new font names in the stack.
- Theme script failure (`THEME_SCRIPT` throws, e.g. `localStorage` blocked): already wrapped in `try/catch` in `lib/ui/theme.ts`, unchanged; the page falls back to the `data-theme="haunted"` default already hardcoded on `<html>`.

## Testing Strategy

**Unit tests** (Vitest, `apps/web/lib/ui/**/*.test.ts`, run via the root `pnpm test`):

- `apps/web/lib/ui/spread.test.ts` (new): representative/edge-case examples for `computeRanks` — empty graph (0 nodes/edges → `steps === 0`), all-`neutral` graph (no ranks assigned), a single marked tier (`steps === 1`, every marked node/edge rank `0`), multiple marked tiers in non-adjacent tier numbers (ranks compress to `0..steps-1` without gaps, matching today's `graph.test.ts` coverage of `buildDisplayGraph`'s rank assignment, which this extraction must keep passing unmodified since it is a pure refactor).
- `apps/web/lib/ui/contrast.test.ts` (new, small helper extracted from this document's worked computation, e.g. `contrastRatio(hexA, hexB): number`): worked-example assertions reproducing a handful of the pairs in the Token map above (e.g. `contrastRatio('#E8EEE9','#0F1513')` ≈ 15.69, `contrastRatio('#17102E','#C9BBFF')` ≈ 10.47), so a future token edit that breaks a ratio fails a fast unit test instead of only being caught by axe at e2e time.
- Existing unit tests that must keep passing unmodified: `lib/ui/graph.test.ts`, `clock.test.ts`, `format.test.ts`, `gate.test.ts`, `labels.test.ts`, `links.test.ts`, `refcheck.test.ts`, `viewport.test.ts`, `api.test.ts` — none of these test visual output; all operate on data shapes untouched by this spec (VR-R20.1, VR-R20.5).

**Playwright e2e** (existing suite, run via `pnpm test:e2e`): see "Test plan for the later test session" below for exactly which specs change and which are new.

**Why not property-based testing for the restyle itself**: see "PBT applicability" above.

## Test hooks that must survive

This table enumerates every accessible-name, class-selector, and structural hook found in `apps/web/e2e/*.spec.ts` that this restyle could break, checked line-by-line against the real test files (not assumed). "Survives" means the design above keeps the exact string/selector working; "Update" means the test's assertion must change to match a deliberately new value, with its testing *intent* preserved.

### Accessible names with themed words

| Hook | File(s) | Current behaviour | After restyle | Verdict |
|---|---|---|---|---|
| `getByRole('button', { name: /Generate FDA export/ })` | `flow-a.spec.ts:47,70,92,112`; `design-review.spec.ts:19,64,82,113,547,555`; `rescore-r4.spec.ts:11`; `a11y.spec.ts:76` | Today's button text is `<Term themed="Exorcise" plain="Generate FDA export" />` → DOM order *themed* `"Exorcise · "` then *plain* `"Generate FDA export"`, so the full name is `"Exorcise · Generate FDA export"`; the regex `/Generate FDA export/` already matches as a substring. | `TwoLineButton` renders plain first: name becomes `"Generate FDA export Exorcise"` (Haunted) or `"Generate FDA export"` (Lights On). The regex still matches as a substring in both cases. | **Survives**, no test edit needed — confirmed the regex has no anchors (`^`/`$`) at any of the 10 call sites listed. |
| `getByRole('button', { name: /Run the investigation/ })` | `workspace.spec.ts:28` | `<Term themed="Ghost Crew" plain="Run the investigation" />`, themed-first today. | Plain-first after `Term` swap: `"Run the investigation Ghost Crew"` / `"Run the investigation"`. | **Survives** — substring regex, no anchors. |
| `getByRole('link', { name: /Start the (Séance|demo)/ })` | `flow-a.spec.ts:39,62,101`; `theme.spec.ts:9` | Today two *separate* DOM text nodes swapped by theme (`themed-only` wrapper vs `.lights-only` sibling), each resolving to exactly one of `"Start the Séance Start the demo"` (Haunted, both present in some order) or `"Start the demo"` (Lights, only the lights-only span). The alternation `(Séance|demo)` matches either word appearing anywhere in the accessible name. | `TwoLineButton` with `plain="Start the demo"`, `themed="Start the Séance"`: Haunted name `"Start the demo Start the Séance"`, Lights name `"Start the demo"`. Both still contain one of "Séance"/"demo". | **Survives.** |
| `getByText('Start the Séance')` | `theme.spec.ts:16` (asserts `.toBeHidden()` in Lights On) | Today a dedicated `<span>` wrapped in `.themed-only`. | `TwoLineButton`'s themed `<span>` is still wrapped in `.themed-only` (unchanged visibility rule), still renders the literal text `"Start the Séance"`. | **Survives** — same text, same hiding class. |
| `getByRole('link', { name: 'Start the demo' })` (exact) | `theme.spec.ts:15,17`; `design-review.spec.ts` (bounding-box checks) | Today, in Lights On, the accessible name is exactly `"Start the demo"` (only the `.lights-only` span is present; the `.themed-only` span is `display:none` and removed from the a11y tree). | In Lights On, `TwoLineButton`'s themed span is `display:none` (same `.themed-only` rule), so the name is exactly `"Start the demo"` — matches the exact-name query. | **Survives** — exact match depends on no trailing/leading whitespace from the hidden span; confirmed `display:none` elements contribute no text to accessible-name computation. |
| `guide.getByRole('link', { name: /Exorcise/ })` | `design-review.spec.ts:269` | `Guide.tsx`'s step link renders `<Term themed="Exorcise" plain="Generate the FDA export" />` inside the link text, themed-first today. | Plain-first after swap: link text becomes `"Generate the FDA export Exorcise"`. Still contains "Exorcise" as a substring. | **Survives.** |
| `expect(crew).toContainText(/no model ran/i)` | `design-review.spec.ts:362` | Text comes from `DEMO_CREW_LABEL` (`lib/ui/labels.ts`), rendered inside `GhostCrewPanel`'s `crew` region regardless of position within the section. | `DEMO_CREW_LABEL` string is untouched (§3.11); only its JSX position inside the same `aria-labelledby="crew-title"` section moves. `toContainText` scans the whole region's text content regardless of child order. | **Survives.** |
| `a11y.spec.ts` axe scans naming `/Upload records/`, `heading level 1`, etc. | `a11y.spec.ts:8,17,22` | These are plain `h1`/heading text with no themed word (`"Upload records"` has no `Term` call at the `h1` level per `Intake.tsx:478`'s `Term themed="Séance Intake" plain="Upload records"`) — already plain-first visually is false today (themed-first), but the regex `/Upload records/` matches the plain text anywhere in the name. | Plain-first swap makes `"Upload records"` lead the name; regex still matches. | **Survives.** |

### `.lights-state::after` — the state-word check (deliberate behaviour change)

| Hook | File | Current assertion | After restyle | Verdict |
|---|---|---|---|---|
| `getComputedStyle(el, '::after').content` | `design-review.spec.ts:371-376` (`expect(await state()).toBe('": off"')` / `'": on"'`) | Reads the generated `::after` content on the `Lights On` button, driven by `data-state="on"/"off"` and the `.lights-state::after { content: ": " attr(data-state) }` rule. | VR-R8.5 keeps "visible label text equal to `Lights On`" and "no visible state text that contradicts its accessible name" — this generated-content pattern is retained verbatim in §3.1 (`.lights-state::after` stays), and `LightsToggle.tsx` keeps `data-state={on ? 'on' : 'off'}`. The only change to `LightsToggle.tsx` is the `<svg>` icon (switch graphic replacing sun/moon, §3.7) — the button's text content and `data-state` attribute are untouched. | **Survives unmodified** — re-checked against the design: no change to `data-state` or `.lights-state::after`, so `": off"`/`": on"` keep rendering exactly as asserted. (Originally flagged by the task prompt as a likely casualty of the redesign; verified against the actual design decision in §3.7, which deliberately preserves this mechanism rather than replacing it, so **no test update is required here** — correcting the task prompt's assumption.) |
| `toggle.evaluate(el => el.className)` test for mark/alert style, see below | — | — | — | — |

### Class/structure hooks

| Hook | File:line | Current markup | After restyle | Verdict |
|---|---|---|---|---|
| `li.border-dashed` | `rescore-r6.spec.ts:16` (`gaps.locator('li.border-dashed').evaluateAll(...)`) | `Panels.tsx` `GapGroups`: `<li className="rounded-sm border border-dashed border-uncertain px-2 py-1">`. | Not touched by this design — `border-dashed`/`border-uncertain` are Tailwind utility + token classes, unaffected by the corner-radius/panel-padding changes in §3.1 (`rounded-sm` keeps resolving to the new 4px `--radius-sm`, not removed). | **Survives.** |
| `.mono` inside the lot picker's active option | `workspace.spec.ts:30` (`page.locator('[id="${activeId}"]').locator('.mono')`) | `Panels.tsx` `LotCombo`'s option row: `<span className="mono">{o.tlc}</span>`. | Unchanged — `.mono` class and its font/tabular-nums rule persist (font family swaps, class and behaviour don't), option markup untouched by this spec (VR-R10/VR-R11 touch `Workspace`'s top-level grid and `AnswerSentence`, not `LotCombo`). | **Survives.** |
| `.tag` for source chips | `rescore-r1.spec.ts:22` (`row.locator('.tag').filter({ hasText: 'CSV' })`) | `SourceTag`/`Marks.tsx`'s `.tag` class, `AffectedTable`'s per-row source chips. | `.tag` class kept verbatim in `globals.css` (only its `border-radius` resolves to the new 4px `--radius-sm`, VR-R15.6 — chips keep 4px radius, consistent); no markup change to `AffectedTable`'s chip rendering. | **Survives.** |
| `.react-flow__edge path[data-edge-hit]` | `workspace.spec.ts:93` | `FlowEdge`'s invisible hit-stroke `<path data-edge-hit="">`. | Unchanged — §3.3 adds a *third* path (`.suture-stitch`) but does not touch the existing hit-stroke or its `data-edge-hit` attribute. | **Survives.** |
| `.react-flow__node`, `.react-flow__viewport`, `.react-flow__edge`, `.react-flow__node-location`, `.react-flow` class names | `design-review.spec.ts:16,26,27,434`; `rescore-r5.spec.ts:22,68,74,84`; `a11y.spec.ts:14` | React Flow's own generated class names, used for zoom/position/count assertions. | Untouched — this design changes node/edge *contents* (colours, borders, the stitch overlay path) and the `.lz-flow` unlayered override block (§3.1's radius/token changes propagate through `var(--xy-*)` custom properties already wired in `globals.css:430-438`), never React Flow's own class names or DOM structure. | **Survives.** |
| `abbr[title]` for DC | `design-review.spec.ts:276-277` (`page.locator('abbr', { hasText: /^DC$/ }).first()).toHaveAttribute('title', /distribution centre/i)` | `Abbr` component (`Marks.tsx:31-33`) wrapping `GLOSSARY.DC` text, used in `Panels.tsx`'s `TypeName`. | Untouched — no change to `Abbr`, `GLOSSARY`, or `TypeName` in this design. | **Survives.** |
| `warning.evaluate(el => el.className)).not.toMatch(/mark-affected\|alert/)` | `design-review.spec.ts:198` | `shared.tsx`'s `ErrorBox`/ref-warning uses `mark-warn` (not `mark-affected`/`alert`), per the existing "never colour alone, red reserved for affected" rule. | Untouched — `.mark-warn` stays `color: var(--text); font-weight: 600;` (no red), §3.1 makes no change to `.mark-warn`/`.alert`/`.mark-affected` class *names*, only to the token values they reference, and the design does not reassign which class any warning element uses. | **Survives.** |
| Counts strip `dt`/`dd` pair, read via `xpath=..` | `rescore-r2.spec.ts:13-17` (`page.getByTestId('count-pounds').locator('xpath=..')`, then `expect(tile.locator('dt')).toHaveText('Pounds at stores in lot-level scope')`) | `CountsStrip`'s `<dl>` grid: each tile is a `<div><dt>{label}</dt><dd data-testid=...>{value}</dd></div>`. | **This is the one hook this design deliberately changes.** `AnswerSentence` (§3.4) replaces the `<dl>` grid with a `<p className="answer-sentence">`; the `count-pounds` element's *parent* is no longer a `<div>` containing a sibling `<dt>` — it is a `<b data-testid="count-pounds">` inside the sentence `<p>`, with no `dt` sibling at all. | **Update required** — `rescore-r2.spec.ts:14-15` must change from `.locator('xpath=..')` + `dt` text equality to an assertion against the sentence text itself (e.g. `expect(page.getByTestId('count-pounds').locator('xpath=..')).toContainText('at stores in lot-level scope')`), preserving the *intent* (the pounds figure is labelled as "at stores in lot-level scope") while matching VR-R10.1's literal sentence wording instead of the old tile's `dt` text. Listed in the Test Plan below. |

### Full `data-testid` inventory (from `grep -rn data-testid apps/web/components apps/web/app`)

| `data-testid` | File | Touched by this design? |
|---|---|---|
| `count-lots`, `count-locations`, `count-stores`, `count-pounds` | `Panels.tsx` (`CountsStrip`, moving to `AnswerSentence`) | Yes — kept, re-homed into sentence `<b>` elements (§3.4), values/formats unchanged |
| `export-headline` | `ExorcisePanel.tsx:92` | Yes — kept verbatim, surrounding markup split per §3.10 |
| `store-group-toggle` | `SupplyMap.tsx:183` | No — untouched by this design |
| `scope-pct` | `Panels.tsx:83` | Yes — kept, only the Tailwind size class changes (36px, §2) |
| `pounds-note`, `rounding-note` | `Panels.tsx:243,247` | No — untouched |
| `trace-not-found` | `Workspace.tsx:217` | No — untouched (VR-R5.6 plain-state, already compliant) |
| `ref-warning` | `intake/shared.tsx:34` | No — untouched |
| `chat-bubble`, `chat-review`, `chat-provider` | `intake/ChatIntake.tsx:44,229,233` | No — untouched |
| `ack997-status` | `intake/Ack997Draft.tsx:28` | No — untouched |
| `fax-provider` | `intake/Intake.tsx:342` | No — untouched |
| `radar-source` | `radar/Radar.tsx:138` | No — untouched |
| `hero-lede` | `app/page.tsx:18` | No — untouched (text content unchanged, only surrounding heading type scale) |
| `kiro-surfaces`, `kiro-sessions`, `kiro-runs`, `kiro-surface-counts`, `kiro-credits`, `kiro-subagents`, `kiro-subagent-outcomes`, `kiro-hook-total`, `kiro-hook-blocks`, `kiro-permission-blocks`, `kiro-mcp-total`, `kiro-mcp-outcomes`, `kiro-mcp-errors`, `kiro-specs-count`, `kiro-specs`, `kiro-ledger-rows`, `kiro-share`, `section-{id}` | `app/kiro/page.tsx` | No — untouched (purely numeric/text content; page gets only the token/type/`<Plate>`-removal pass, §3.12) |
| `copy-mcp-json` (from `design-review.spec.ts:379`) | `app/kiro/page.tsx` (via `CopyBlock`) | No — untouched |

## Test plan for the later test session

### Existing tests that change (with reason, intent preserved)

1. **`rescore-r2.spec.ts:13-17`** — the `dt`-sibling assertion on `count-pounds` no longer applies once `AnswerSentence` replaces `CountsStrip`'s `<dl>`. Replace with an assertion on the sentence text around the `count-pounds` element (e.g. `toContainText(/at stores in lot-level scope/)`), keeping the test's intent: the pounds figure is clearly labelled as the lot-level, at-stores scope, and its value still equals the API's `scope.lotLevel.lbs` (the `apiCounts` cross-check on line 16 is unchanged).
2. **No other spec requires a *value* change** per the Test Hooks table above — every other themed-word/class/testid hook survives verbatim. This is deliberately conservative: where a regex or `toContainText` already tolerates either word order or either theme's wording, no edit is made, to avoid churn unrelated to real behaviour change.

### New Playwright checks (new spec file, e.g. `e2e/restyle.spec.ts`)

- **Answer sentence numbers equal API values**: for `/seance` with the default scenario lot, assert `count-lots`/`count-locations`/`count-stores`/`count-pounds` text equals the values returned by `apiCounts()` (reusing the existing `helpers.ts` helper unchanged), plus two new API reads for the store-total (`T`) and DC-count (`D`) denominators against `GET /api/network`, matching the sentence's "of T stores through D DCs" segment.
- **Stitch overlays present on every affected link, absent on not-reached links**: after `spreadDone(page)`, assert `page.locator('.react-flow__edge.edge-affected ~ path.suture-stitch')` (or equivalent sibling selector) has the same count as `.edge-affected` paths, and that no `.edge-flow`/not-reached edge has a sibling `.suture-stitch`.
- **Toe-tag on landing**: assert the toe-tag element contains `"TLC-ROM-0412"`, `"Romaine, whole head"`, and `"Patient Zero"` text, and (reduced-motion project) that it renders in its final state with zero running animations, matching the existing `kiro.spec.ts` reduced-motion pattern (`document.getAnimations().length === 0`).
- **Lights On state, both themes**: name stays exactly `"Lights On"` in both states (`toHaveAccessibleName`), `aria-pressed` toggles `false`/`true`, and the switch graphic's knob position (`cx` attribute or bounding-box x-offset) differs between states — extending the existing `design-review.spec.ts:366-376` test rather than replacing it (its `::after` assertions are kept per the Test Hooks table).
- **Above-the-fold at 1440×900**: on a fresh `/seance` load (no scrolling), assert the map panel, the clock panel (with its export button), the scope-meter panel, and the table's `<thead>` row all have `boundingBox().y + boundingBox().height <= 900`, directly testing VR-R11.1's literal claim (flagged as a design decision to validate in §3.5, not assumed).
- **Axe 0 serious/critical, both themes, all pages**: extend the existing `a11y.spec.ts` `ROUTES` loop (already parametrized over `['haunted', 'lights']`) with no new routes needed — VR-R2.5 names the same six routes already covered (`/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`) plus the 404 page, which `design-review.spec.ts:617` already axe-adjacent-checks via `getByRole('heading', { name: 'This page does not exist' })`; add the 404 route to `a11y.spec.ts`'s `ROUTES` array if not already present (confirmed absent from the current `ROUTES` list — this is a genuine gap to close, not a restyle side effect).
- **No horizontal overflow at 375px**: extend the existing overflow-check pattern (`document.documentElement.scrollWidth`, already used in `kiro.spec.ts:79`, `flow-a.spec.ts:110`, `design-review.spec.ts:493`) to the landing page and `/seance` at 375px if not already covered (`flow-a.spec.ts:110` already covers `/seance`; add `/` explicitly since the hero/board stacking is new layout surface, VR-R19.4).

### Unit tests (new, `apps/web/lib/ui/**/*.test.ts`)

- `spread.test.ts`: `computeRanks` edge cases (empty, all-neutral, single tier, multi-tier) as scoped in Testing Strategy above.
- `contrast.test.ts`: worked-example assertions for a handful of token pairs from the Token map, so a future colour change that breaks AA fails fast in `pnpm test` rather than only at e2e/axe time.

## Risks

- **React Flow edge mounting order** (noted in `SupplyMap.tsx`'s own comment, "React Flow mounts edges after nodes; per-element CSS delays desync"): the design's third `<path className="suture-stitch">` reuses the exact same `spreadClass(ctx, d.rank, …)` call as the existing visible edge path, so it is driven by the same `Step_Counter` read, not a CSS delay — this avoids reintroducing the desync problem the existing code already solved, but the mounting-order risk is inherent to React Flow's edge layer generally and is called out here so the implementation task doesn't "fix" it with a `--spread-delay` CSS variable (which is exactly the pattern VR-R14.2 forbids).
- **Layout shift between themes** (VR-R5.5, ≤1px tolerance): the toe-tag's Lights-On-only `--control` outline (VR-R4.6) is the one new box-model difference between themes introduced by this design; mitigated with `outline-offset: -1px` (outline drawn inward) so the element's own box doesn't grow, but this must be verified with a bounding-box diff test (already an established pattern in `theme.spec.ts`), not assumed correct from the CSS alone.
- **Axe on dashed chips**: `.tag-uncertain`/`.field-check`'s dashed `--uncertain` border is a state-bearing graphic under VR-R2.2 (≥3:1 against the adjacent surface) — the measured ratio (`--uncertain` vs `--surface-2`: 5.82 Haunted / 4.88 Lights) comfortably clears 3:1, but axe's `color-contrast` rule inspects *text* contrast, not border contrast, so this requirement is **not** caught by the axe scans in the Test Plan and must rely on the manual Token map measurement above plus a possible future `color-contrast` custom check; flagged so the test-writing session doesn't assume axe alone proves VR-R2.2.
- **Haunted lot-code underline contrast** (VR-R9.3's literal red-underline-on-paper instruction): measured at 2.53:1 in Haunted (`--danger` `#FF5A4F` on `--paper` `#ECE9E0`), below the 3:1 non-text-contrast floor VR-R2.2 would otherwise require for a state-bearing graphic. The design does not invent a new token to fix this (VR-R1.7 forbids hardcoding a colour outside `globals.css`, and RESTYLE-SPEC.md's own Haunted palette only defines one red). This is flagged as an open question for the requirements owner rather than silently patched: either (a) accept the underline as decorative-only (the lot code itself is independently legible at 13.98:1, so no information is lost if the underline fails contrast), or (b) widen the underline's `box-shadow` thickness so axe's non-text-contrast check, which has a minimum-area threshold, doesn't flag it. The requirements text (VR-R9.3) names `--danger` explicitly for Haunted, so this is not a design error to silently correct — it is surfaced for a human decision before implementation.
- **`--on-accent`-on-`--accent` margin in Lights On**: measured 6.74:1 against a 6.7:1 floor (VR-R2.3) — a 0.04 margin, sensitive to any future accent-token rounding; flagged so a future palette tweak doesn't silently regress below the floor without a test catching it (the new `contrast.test.ts` worked-example for this exact pair addresses this).
- **`.panel` padding becoming a global CSS default**: changing `.panel`'s padding in CSS (§3.1) rather than touching ~15 JSX call sites risks double-padding wherever a call site also sets its own `p-4`/`p-5` Tailwind class on the same element (Tailwind utility classes would then conflict with the CSS class's `padding` — the more specific/later-declared one wins, which with `@layer components` ordering is the CSS `.panel` rule, so the Tailwind utility becomes dead weight, not a visual bug, but still worth removing at implementation time to keep the two authorities from disagreeing silently).
