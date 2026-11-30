# Brief — style study for LOT ZERO's UI (and its demo film)

Goal: choose the visual style LOT ZERO's web app (and then its demo video) should be rebuilt in, by comparing real
mock-ups, not descriptions. Your final message is the report; you change nothing in the repo.

## The product and the judges
- LOT ZERO: FSMA 204 food-recall traceability. A QA lead gets the FDA's 24-hour request; the app stitches EDI X12,
  faxes, CSV and chat batch cards into one trace graph, shows the contaminated lot spreading farm → plant → DCs →
  stores on a map, and exports the FDA files in one click. Kiroween 2026 (Halloween) hackathon, category Frankenstein.
- Live: https://lot-zero.onrender.com (pages `/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`).
  Repo `/Users/mac/Documents/Projects/kiro/lot-zero` (read-only for you). Current style: Opuscar "Visual
  Investigation" with copperplate accents — tokens in `apps/web/app/globals.css`, rules in
  `.kiro/steering/haunted-ux.md` (dark ground `#0B0A10`, bone `#E8E2D0`, possession red `#FF3B3B` only for "affected",
  ectoplasm `#7CFFB2`, brass `#B08D57`; Bodoni Moda + IBM Plex Sans/Mono; a "Lights On" plain theme).
- Judging (`docs/build/DEVPOST_RULES.md`): Design = "complete, coherent product, not a proof of concept"; also
  Presentation (video) and theme fit (Halloween + Frankenstein in the first 20 s). Judges score Design 8/10 today;
  their remaining notes: some screens read as a tool for insiders, dense panels, the costume vocabulary needs plain
  subtitles. The buyer is a B2B food-safety team, so the look must be both Halloween-memorable and credible.

## Sources to survey (all four, plus the current look as the baseline)
1. brag-styles sets: `~/.claude/plugins/cache/brag-scaled/brag-scaled/0.9.1-plus/skills/brag-styles/SKILL.md` and
   `sets/<slug>/set.md` (34 sets; read the table, then only the set.md of candidates).
2. Opuscar film styles: `.../brag-styles/opuscar.md` (index of 99), then only candidate `opuscar/styles/<slug>/STYLE.md`
   and `poster.jpg`.
3. Meta's Astryx design system: the `astryx` CLI is NOT installed and must not be installed (the owner's rule: ask
   first). Evaluate it from its public sources only (`.../skills/astryx/SKILL.md`, and the public repo/docs it points
   to — e.g. `https://github.com/meta/astryx` or its npm README via `curl -sL`; if you cannot reach them, say so).
   Judge its visual language, themes and components as a candidate; note what adopting it would cost (a component
   library swap vs a token restyle).
4. Apple's design guidance: `.../skills/apple-design/SKILL.md` and its `references/` (HIG principles: clarity,
   deference, depth; typography, colour, materials, data-dense layouts, accessibility). Treat it both as a candidate
   look and as the quality bar every candidate is reviewed against.

## What to produce
1. A shortlist of the 3 strongest candidates (any mix of sources; a blend is allowed if you name what comes from
   where) plus the current look as the baseline.
2. For each of the 4: a static HTML mock-up of two screens built from the live app's real content and numbers (fetch
   the live pages/`/api/trace/TLC-ROM-0412`/`/api/scope?tlc=TLC-ROM-0412` once each; no loops): (a) the landing hero,
   (b) the workspace — Doom Clock panel, the lot map with possession spreading (static SVG is fine), the trace table
   head and the Scope Shrink meter. Render each at 1440×900 with headless Playwright from the repo
   (`require('/Users/mac/Documents/Projects/kiro/lot-zero/node_modules/.pnpm/node_modules/playwright')`), dark theme,
   and the plain/light variant for the winner. Fonts from Google Fonts in the mock are fine.
3. A comparison table scoring each 1–5 on: Halloween/Frankenstein fit · B2B credibility · clarity for a first-time
   judge · data density and legibility (tables, map, numbers) · accessibility (contrast you measured, 4.5:1 text) ·
   video synergy (the same look as a brag-scaled film) · implementation risk in this stack (Next 16, Tailwind 4 tokens,
   @xyflow map, 112 Playwright tests incl. axe, steering rules).
4. A recommendation with reasoning that cites the mock-ups, and a restyle spec ready for an implementer:
   colour tokens (hex, both themes, measured contrast), type scale and fonts (self-hostable via `next/font`), spacing,
   radius, borders/shadows/materials, component rules (buttons with one primary per panel, panels/cards, tables, map
   nodes/edges/badges, the clock, the meter, data-gap and status chips, focus rings, 44 px targets), motion rules
   (reduced motion), how "haunted"/Frankenstein shows up, what changes in `haunted-ux.md`, and the matching
   film style for the video (a brag-styles set or Opuscar style, with its signature move).

## Rules
- Scratch only: `/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/style-study`
  (create with `mkdir`). No installs (npm/pip/brew), no servers on 3412–3430 or 5476, no edits to any repo, no
  browser pane (another agent may use it), no `git stash`, stop every process you start. Do not spawn subagents.
- Copy rules from brag-styles: every word and number from the real product; no fake claims; no third-party logos.
- Final message: the comparison table, the recommendation, the restyle spec, and the absolute paths of every mock-up
  screenshot (so the orchestrator can show them to the owner).
