# Implementation Plan: Visual Redesign "Stitched Lab"

## Overview

This plan restyles `apps/web` per requirements.md (VR-R1 to VR-R20) and design.md. It changes tokens, fonts, markup and layout only. No API, trace, export or seed change (VR-R20.1).

Tasks 1 to 9 are implementation tasks for the `costume-designer` agent. Its write scope is `apps/web/components/**`, `apps/web/app/**`, `apps/web/styles/**` and `apps/web/lib/ui/**`. Unit tests for pure helpers live beside them in `apps/web/lib/ui/`. Tasks 10 and 11 are marked "test session": they change Playwright specs in `apps/web/e2e/**` and run the full suite, and a later session with write access to that folder does them.

The design has no Correctness Properties section (UI restyle), so there are no property-based test tasks. Unit tests and Playwright checks cover the requirements.

## Tasks

- [x] 1. Tokens, fonts and base styles (VR-R1, VR-R2, VR-R3, VR-R4, VR-R5.2)
  - [x] 1.1 Revalue tokens and base CSS in `apps/web/app/globals.css` (VR-R1, VR-R3.3, VR-R3.4, VR-R4, VR-R5.2)
    - Replace every Haunted and Lights On token value with the table in design.md "Token map"; delete `--brass-dark` and `--brass-light`.
    - Set `--font-sans`, `--font-display` and `--font-mono` to `--font-ahln` and `--font-ahlm` stacks.
    - Set radii to 4/6/10 px, give `.panel` 14px 20px padding and a 10 px radius, and delete the radial lamp background so `body` is a flat `--bg`.
    - Replace `.tab-on` box-shadow with a border-bottom of equal height; keep only the inset underline on `.evidence-hit`.
    - Restyle `.brass`, `.plate-label`, `.double-rule` and `.display` to plain styles but keep the class names defined.
    - Apply the type scale: panel title 17/700, `.clock` 50 mono 600, `.answer-sentence` 19 with `b` at 21 mono 600.
    - _Requirements: VR-R1.1, VR-R1.2, VR-R1.3, VR-R1.5, VR-R1.7, VR-R1.8, VR-R3.3, VR-R3.4, VR-R4.1, VR-R4.2, VR-R4.3, VR-R4.4, VR-R4.5, VR-R5.2, VR-R15.1_

  - [x] 1.2 Swap fonts in `apps/web/app/layout.tsx` (VR-R3.1, VR-R3.2)
    - Load `Atkinson_Hyperlegible_Next` (400, 700, 800, variable `--font-ahln`) and `Atkinson_Hyperlegible_Mono` (400, 600, variable `--font-ahlm`) through `next/font/google`.
    - Remove Bodoni Moda, IBM Plex Sans and IBM Plex Mono and update the `<html>` class list.
    - _Requirements: VR-R3.1, VR-R3.2_

  - [x] 1.3 Add a contrast helper with unit test in `apps/web/lib/ui/contrast.ts` and `apps/web/lib/ui/contrast.test.ts` (VR-R2.6)
    - Export `contrastRatio(hexA, hexB)` using the WCAG 2.x relative-luminance formula.
    - Assert worked examples from design.md: `#E8EEE9` on `#0F1513` is about 15.69, `#17102E` on `#C9BBFF` is about 10.47, and Lights On `#FFFFFF` on `#5A3FD6` is at least 6.7.
    - Assert every text/background pair listed in design.md meets VR-R2.1 to VR-R2.4 in both themes.
    - _Requirements: VR-R2.1, VR-R2.2, VR-R2.3, VR-R2.4, VR-R2.6_

- [x] 2. Shared primitives: Term, two-line buttons, controls and chips (VR-R6, VR-R7, VR-R15.6)
  - [x] 2.1 Reorder `Term` in `apps/web/components/Marks.tsx` to plain first (VR-R7.1, VR-R7.2, VR-R7.3, VR-R7.5)
    - Render the Plain_Term first and the Themed_Term as a quiet `--text-muted` subtitle in a `.themed-only` span, giving "Plain · Themed" text content.
    - Keep `Plate`, `AffectedMark` and `Disclaimer` exported and the disclaimer string unchanged.
    - _Requirements: VR-R7.1, VR-R7.2, VR-R7.3, VR-R7.5, VR-R13.12, VR-R20.4_

  - [x] 2.2 Add `TwoLineButton` and use it at the three call sites (VR-R6.3, VR-R6.4, VR-R6.5, VR-R6.6)
    - Create `apps/web/components/TwoLineButton.tsx`: plain line first, themed line at 13 px in `.themed-only`, no `aria-label` override.
    - Use it in `apps/web/components/seance/ExorcisePanel.tsx` ("Generate FDA export" / "Exorcise"), `apps/web/app/page.tsx` ("Start the demo" / "Start the Séance", replacing the `.lights-only` sibling) and `apps/web/components/seance/Panels.tsx` ("Trace this lot" / "Possess").
    - _Requirements: VR-R6.1, VR-R6.3, VR-R6.4, VR-R6.5, VR-R6.6_

  - [x] 2.3 Restyle buttons, focus, chips and fields in `apps/web/app/globals.css` (VR-R6.2, VR-R6.7, VR-R6.8, VR-R6.9, VR-R15.6, VR-R15.7)
    - Primary button: `--accent` fill with `--on-accent` text. Secondary: transparent, 1 px `--control` border, `--text` text. Keep a 44 px minimum target.
    - Focus: 2 px `--accent` outline with 2 px offset. No transition under `prefers-reduced-motion: reduce`.
    - Chips: 12 px mono, 1 px hairline, 4 px radius. `.tag-uncertain` and `.field-check`: dashed `--uncertain` border and text, never `--danger`.
    - _Requirements: VR-R6.2, VR-R6.7, VR-R6.8, VR-R6.9, VR-R15.6, VR-R15.7, VR-R18.3_

- [x] 3. Site header and Lights On toggle (VR-R8)
  - [x] 3.1 Restyle `apps/web/components/SiteHeader.tsx` (VR-R8.1, VR-R8.2, VR-R8.7)
    - One 64 px row with a bottom hairline. Current page link keeps `aria-current="page"` and gets `--surface-2` background with weight 700 in place of the underline.
    - Keep wrapping below 1024 px without horizontal overflow.
    - _Requirements: VR-R8.1, VR-R8.2, VR-R8.7, VR-R6.2_

  - [x] 3.2 Replace the icon in `apps/web/components/LightsToggle.tsx` with a track-and-knob switch (VR-R8.3, VR-R8.4, VR-R8.5, VR-R8.6)
    - Knob at the left and unfilled while off; at the right and filled while on. The SVG stays `aria-hidden`.
    - Keep `aria-label="Lights On"`, `aria-pressed`, `data-state` and the `.lights-state::after` rule so the visible state text does not contradict the name; persistence is unchanged.
    - _Requirements: VR-R8.3, VR-R8.4, VR-R8.5, VR-R8.6_

- [x] 4. Landing page hero (VR-R9)
  - [x] 4.1 Create the Suture and Toe_Tag components and their CSS (VR-R9.4, VR-R9.5, VR-R9.9, VR-R9.10, VR-R4.6)
    - Create `apps/web/components/Suture.tsx`: a solid 2 px `--danger` path plus a cloned overlay path with `stroke-width: 10` and `stroke-dasharray: 2 11`. Add `.suture` and `.suture-stitch` rules in `apps/web/app/globals.css`.
    - Create `apps/web/components/TagToe.tsx`: `TLC-ROM-0412`, `Romaine, whole head` and `◉ Patient Zero` on a clipped paper shape. In Lights On, add a 1 px `--control` outline with `outline-offset: -1px`.
    - Animate under `prefers-reduced-motion: no-preference` only; the tag appears as a cut of 100 ms or less. Reduced motion shows the final state.
    - _Requirements: VR-R9.4, VR-R9.5, VR-R9.9, VR-R9.10, VR-R4.6, VR-R5.3_

  - [x] 4.2 Rebuild the hero in `apps/web/app/page.tsx` and `apps/web/components/EvidenceHero.tsx` (VR-R9.1, VR-R9.2, VR-R9.3, VR-R9.6, VR-R9.7, VR-R9.8, VR-R9.11, VR-R3.6)
    - Replace the sync lines and `.converge` box with three `Suture` paths into `TagToe`. Keep the same build-time sample records and the `ROOT_TLC` constant.
    - Headline 64 px weight 800 (40 px below 768 px); underline lot codes with `--danger`; caption "Synthetic sample records"; one primary button and the "How it works and where the numbers come from" link; disclaimer unchanged.
    - Remove `<Plate>` usage from this page and use the 32 px gutter at 1024 px and wider.
    - _Requirements: VR-R9.1, VR-R9.2, VR-R9.3, VR-R9.6, VR-R9.7, VR-R9.8, VR-R9.11, VR-R3.6, VR-R4.1, VR-R5.2, VR-R19.4_

- [x] 5. Workspace: answer sentence, grid, clock, scope, table and map (VR-R10 to VR-R15)
  - [x] 5.1 Extract the spread ranking into `apps/web/lib/ui/spread.ts` with unit test (VR-R14.2, VR-R14.3, VR-R14.6)
    - Export `computeRanks(nodes, edgeTiers)` returning `nodeRanks`, `edgeRanks` and `steps`; call it from `buildDisplayGraph` in `apps/web/lib/ui/graph.ts` with identical output.
    - Add `apps/web/lib/ui/spread.test.ts` for empty, all-neutral, single-tier and multi-tier non-adjacent cases; existing `graph.test.ts` passes unchanged.
    - _Requirements: VR-R14.2, VR-R14.3, VR-R14.6_

  - [x] 5.2 Add `AnswerSentence` and retire `CountsStrip` (VR-R10.1, VR-R10.2, VR-R10.3, VR-R10.4, VR-R10.5, VR-R10.6)
    - Create `apps/web/components/seance/AnswerSentence.tsx` with N, M, L from `TraceResult`, T and D from `MapGraph.nodes` and P from `ScopeResult.lotLevel.lbs`, formatted with the existing helpers.
    - Keep `count-locations`, `count-stores`, `count-lots` and `count-pounds` on `<b>` elements that hold only the number text. Use "…" while loading, "—" and "unavailable" on error.
    - Remove the `CountsStrip` export from `apps/web/components/seance/Panels.tsx`.
    - _Requirements: VR-R10.1, VR-R10.2, VR-R10.3, VR-R10.4, VR-R10.5, VR-R10.6, VR-R20.2, VR-R20.3_

  - [x] 5.3 Rebuild the `/seance` layout in `apps/web/components/seance/Workspace.tsx` (VR-R10.7, VR-R11, VR-R7.1)
    - Title block: `h1` "Lot trace" with subtitle, root lot in mono with product name, picker at the right. Then `AnswerSentence`.
    - At 1280 px and wider: map left at about two thirds; right column with clock panel above scope meter; guide below the table. Stack below 1024 px with the clock first; keep the table-first tab layout below 768 px.
    - Keep all eleven existing panels. Page title 30 px weight 800; remove `<Plate>`.
    - _Requirements: VR-R10.7, VR-R11.1, VR-R11.2, VR-R11.3, VR-R11.4, VR-R11.5, VR-R11.6, VR-R7.4, VR-R3.4, VR-R5.2_

  - [x] 5.4 Restyle the clock and scope meter (VR-R15.1, VR-R15.2, VR-R15.3, VR-R15.4, VR-R15.5, VR-R15.8)
    - In `apps/web/components/seance/ExorcisePanel.tsx`: clock in mono 50 px weight 600, `--text-muted` while idle, never `--danger`.
    - In `apps/web/components/seance/Panels.tsx` (`ScopeMeter`): SKU bar `--control`, lot-level bar `--danger`, pounds above each bar, percentage 36 px mono 600 with `data-testid="scope-pct"`. Values come from the API unchanged.
    - _Requirements: VR-R15.1, VR-R15.2, VR-R15.3, VR-R15.4, VR-R15.5, VR-R15.8_

  - [x] 5.5 Restyle the affected-locations table in `apps/web/components/seance/Panels.tsx` (VR-R12)
    - Sticky 44 px header on `--surface-2`; sort buttons at least 44 by 44 px with `aria-sort`; numeric columns right-aligned in mono tabular figures; 1 px hairline rows at 14 px.
    - Affected status shows the ring-and-dot icon and the word "Affected" in `--danger`. The table scrolls inside its panel when wider. Keep `.tag` source chips and `li.border-dashed` gap items.
    - _Requirements: VR-R12.1, VR-R12.2, VR-R12.3, VR-R12.4, VR-R12.5, VR-R12.6, VR-R12.7, VR-R6.2_

  - [x] 5.6 Restyle the map and add the stitch overlay in `apps/web/components/seance/SupplyMap.tsx` and `apps/web/app/globals.css` (VR-R13, VR-R14)
    - Nodes on `--surface-2`; affected 1.5 px `--danger` border with ring-and-dot and the word "Affected"; Patient Zero 2.5 px; "Not reached" in `--text-muted`; store group "n affected / total"; names 14 px weight 700, detail 13 px.
    - In `FlowEdge`, render a third path with class `suture-stitch` on the same `d` for affected, non-uncertain edges only, using the same `spreadClass(ctx, d.rank, …)` call as the base path. Affected edge 2 px `--danger`; not-reached edge 1.5 px `--control`. Keep the `data-edge-hit` path.
    - Add the legend (Affected, Not reached) and the status line "Tracing, tier k of n" with the themed "Possession spreading" subtitle. Keep React Flow overrides unlayered. Drive every step from the single `usePossession` counter with no per-element delays; show the final state under reduced motion.
    - _Requirements: VR-R13.1, VR-R13.2, VR-R13.3, VR-R13.4, VR-R13.5, VR-R13.6, VR-R13.7, VR-R13.8, VR-R13.9, VR-R13.10, VR-R13.11, VR-R13.12, VR-R14.1, VR-R14.2, VR-R14.3, VR-R14.4, VR-R14.5, VR-R14.6_

- [x] 6. Export status split and Ghost Crew placement (VR-R16, VR-R17)
  - [x] 6.1 Split the Export_Status timings in `apps/web/components/seance/ExorcisePanel.tsx` (VR-R16)
    - Keep `data-testid="export-headline"` with "Six files generated in …" and the server time; give the time since the FDA request and the click-to-last-file time their own labelled lines in mono.
    - When the server time is missing show "The server did not report its generation time." on its own line; omit the click-to-last-file line when unavailable. Lights On drops the "Exorcised ·" prefix. Values, units and rounding are unchanged.
    - _Requirements: VR-R16.1, VR-R16.2, VR-R16.3, VR-R16.4, VR-R16.5, VR-R16.6, VR-R16.7_

  - [x] 6.2 Move the Demo_Mode_Line in `apps/web/components/crew/GhostCrewPanel.tsx` (VR-R17)
    - Render the "written by" or demo-mode block directly above the agent card grid, below the audit banner, inside the same panel. Keep the label strings from `lib/ui/labels.ts` unchanged.
    - _Requirements: VR-R17.1, VR-R17.2, VR-R17.3, VR-R17.4, VR-R17.5_

- [x] 7. Other pages (VR-R18, VR-R5.2, VR-R7)
  - [x] 7.1 Restyle intake in `apps/web/components/intake/Intake.tsx`, `ChatIntake.tsx`, `ReviewField.tsx` and `apps/web/app/seance/intake/**` (VR-R18.1, VR-R18.2, VR-R18.3, VR-R18.4)
    - Page title 30 px with the plain term first; remove `<Plate>`; review fields use a `--control` border with dashed `--uncertain` for low confidence and no `--danger`; fax and X12 evidence on `--paper` cards in mono.
    - _Requirements: VR-R18.1, VR-R18.2, VR-R18.3, VR-R18.4, VR-R3.4_

  - [x] 7.2 Restyle radar in `apps/web/components/radar/Radar.tsx` and `apps/web/app/seance/radar/**` (VR-R18.1, VR-R18.5)
    - Same panel, chip and table styles as `/seance`; replace the one-off source badge with the shared `.tag` treatment; page title 30 px; remove `<Plate>`.
    - _Requirements: VR-R18.1, VR-R18.2, VR-R18.5, VR-R15.6_

  - [x] 7.3 Restyle `/kiro`, `/about` and the 404 page in `apps/web/app/kiro/page.tsx`, `apps/web/app/about/page.tsx` and `apps/web/app/not-found.tsx` (VR-R18.1, VR-R18.2, VR-R18.6, VR-R18.7)
    - Remove `<Plate>`; plain-bold headings through the revised `.brass` rule; single hairline section dividers; 32 px gutter at 1024 px and wider.
    - 404 keeps a plain heading, one sentence and a link to `/`. Keep the disclaimer on export screens and every `kiro-*` test id.
    - _Requirements: VR-R18.1, VR-R18.2, VR-R18.6, VR-R18.7, VR-R5.2, VR-R20.3_

- [x] 8. Responsive and theme-stability pass (VR-R19, VR-R5.5, VR-R5.7)
  - [x] 8.1 Fix overflow and theme layout shift across `apps/web/components/**` and `apps/web/app/**` (VR-R19.1, VR-R19.2, VR-R19.3, VR-R5.5, VR-R5.7)
    - Check 1440, 1280, 768 and 375 px in both themes: no horizontal document overflow, 16 px gutter below 768 px, every `/kiro` descendant inside `main`.
    - Make sure hidden themed text, plate labels and the toe-tag outline do not move any element by more than 1 px between themes. Use plain wording in error and empty states.
    - _Requirements: VR-R19.1, VR-R19.2, VR-R19.3, VR-R19.5, VR-R5.5, VR-R5.6, VR-R5.7, VR-R11.7_

- [x] 9. Checkpoint - Implementation complete (VR-R20.5)
  - Run `pnpm lint` and the Vitest unit tests (`pnpm test`) and confirm `contrast.test.ts`, `spread.test.ts` and `graph.test.ts` pass. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: VR-R20.1, VR-R20.5_

- [x] 10. Test session: update and add Playwright specs in `apps/web/e2e/**` (VR-R7.6, VR-R20.5)
  - [x] 10.1 Test session: update `apps/web/e2e/rescore-r2.spec.ts` for the Answer_Sentence (VR-R7.6, VR-R10.3)
    - Replace the `xpath=..` plus `dt` assertion on `count-pounds` with a check that the sentence containing it reads "at stores in lot-level scope". Keep the API cross-check on the value.
    - Re-run the other specs named in design.md "Test hooks that must survive" and edit one only if it fails for a deliberate change.
    - _Requirements: VR-R7.6, VR-R10.3, VR-R20.3_

  - [x] 10.2 Test session: add `apps/web/e2e/restyle-answer.spec.ts` for answer sentence and stitch overlays (VR-R10.1, VR-R13.5)
    - Assert `count-lots`, `count-locations`, `count-stores` and `count-pounds` equal the API values from `apiCounts()`, and that the store total and DC count equal the `/api/network` node counts.
    - After `spreadDone(page)`, assert each affected edge has one `.suture-stitch` sibling and no not-reached edge has one.
    - _Requirements: VR-R10.1, VR-R10.2, VR-R10.3, VR-R13.5, VR-R13.6_

  - [x] 10.3 Test session: add `apps/web/e2e/restyle-landing.spec.ts` for the toe-tag and sutures (VR-R9.4, VR-R9.5, VR-R9.10)
    - Assert the Toe_Tag shows `TLC-ROM-0412`, `Romaine, whole head` and `Patient Zero`, and that there are three Sutures.
    - Under the reduced-motion project, assert the final state with `document.getAnimations().length === 0`.
    - _Requirements: VR-R9.4, VR-R9.5, VR-R9.10_

  - [x] 10.4 Test session: extend the Lights On checks in `apps/web/e2e/design-review.spec.ts` (VR-R8.3, VR-R8.4, VR-R8.5, VR-R5.5)
    - Assert the accessible name stays "Lights On", `aria-pressed` toggles, the knob position differs between states, and the existing `": off"` / `": on"` assertions still pass.
    - Assert the landing CTA and header positions move by 1 px or less between themes at 1440, 1280, 768 and 375 px. Assert `Start the Séance` is hidden in Lights On.
    - _Requirements: VR-R8.3, VR-R8.4, VR-R8.5, VR-R8.6, VR-R5.5, VR-R6.5, VR-R6.6_

  - [x] 10.5 Test session: add `apps/web/e2e/restyle-fold.spec.ts` for the 1440x900 fold and Ghost Crew line (VR-R11.1, VR-R17.2)
    - At 1440x900 with the page at the top, assert the map, clock with export button, scope meter and table header row all end at or above y = 900.
    - After a Ghost Crew run, assert the demo-mode line is within 200 px vertically of the first draft and still contains "no model ran".
    - Assert the export status shows the headline and separate labelled timing lines.
    - _Requirements: VR-R11.1, VR-R11.2, VR-R16.2, VR-R17.1, VR-R17.2, VR-R17.5_

  - [x] 10.6 Test session: extend `apps/web/e2e/a11y.spec.ts` to cover the 404 page in both themes (VR-R2.5)
    - Add the 404 route to `ROUTES` and confirm 0 serious or critical axe violations on `/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about` and 404, in Haunted and Lights On.
    - _Requirements: VR-R2.5, VR-R18.6_

  - [x] 10.7 Test session: add overflow checks in `apps/web/e2e/restyle-overflow.spec.ts` and keep `apps/web/e2e/kiro.spec.ts` green (VR-R19.1, VR-R19.2)
    - Assert `document.documentElement.scrollWidth <= innerWidth` on every page in scope at 1440, 1280, 768 and 375 px in both themes, including `/` at 375 px.
    - Confirm the `/kiro` spill check at 375 px returns an empty list without weakening it.
    - _Requirements: VR-R19.1, VR-R19.2, VR-R19.3, VR-R19.4, VR-R11.7_

- [x] 11. Test session: final full-suite verification (VR-R20.5)
  - Note: the only failing check is the expected `apps/web/lib/server/kiro-evidence.test.ts` "parses the real files in this repository" (evidence SUMMARY.md is regenerated later by the orchestrator).
  - Run `pnpm lint`, `pnpm test`, `pnpm test:pbt` and `pnpm test:e2e`. Confirm every test that passed before the restyle still passes, apart from those updated under VR-R7.6. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: VR-R20.1, VR-R20.3, VR-R20.5_

## Notes

- Tasks 10 and 11 need write access to `apps/web/e2e/**`; the `costume-designer` agent does tasks 1 to 9 only.
- Tasks in the same wave touch different files, so they can run in parallel.
- Unit tests live in `apps/web/lib/ui/` and are part of the implementation tasks.
- The Haunted lot-code underline on `--paper` measures 2.53:1 (design.md Risks). It is decorative, because the code text is 13.98:1. VR-R9.3 names `--danger`, so the plan follows it.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.3"] },
    { "id": 2, "tasks": ["2.1", "3.1", "3.2", "4.1", "5.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["4.2", "5.2", "5.6", "6.1", "6.2", "7.1", "7.2", "7.3"] },
    { "id": 5, "tasks": ["5.3", "5.4"] },
    { "id": 6, "tasks": ["5.5"] },
    { "id": 7, "tasks": ["8.1"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["10.1", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7"] },
    { "id": 10, "tasks": ["11"] }
  ]
}
```
