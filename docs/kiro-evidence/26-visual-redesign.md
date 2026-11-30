# Kiro sessions 26–28 — visual redesign "Stitched Lab" (2026-11-30)

Kiro CLI 3.7.1, engine v3, headless (`--no-interactive --trust-workspace --trust-all-tools`), worktree `wt/redesign`,
branch `kiro/redesign`, base `edfb2e72b618087dd2bc8bcf51cf372333d1881f`. Three sessions, nine runs:

- **26** — default agent, `--mode spec`, `sess_fe38b908-91d7-4d31-9c85-02718481ea99`: the feature spec
  `.kiro/specs/visual-redesign-stitched-lab/` (requirements.md with 20 EARS requirements VR-R1…VR-R20, design.md,
  tasks.md, `.config.kiro`) and the steering update `.kiro/steering/haunted-ux.md`. Transcript `sessions/26-visual-redesign.jsonl.gz`.
- **27, 27b, 27c** — `--agent costume-designer` (write scope `apps/web/{components,app,styles,lib/ui}/**`),
  `sess_6b2075b7-dad0-4e1f-acf0-beef51615a97`: the restyle (tasks 1–9), then three review rounds (27b–27d). Transcript
  `sessions/27-costume-designer.jsonl.gz`.
- **28, 28b** — default agent, `sess_7c34917d-28d1-4ce3-981f-e9c9b787506b`: Playwright updates and new checks (tasks 10–11),
  then three short follow-ups (28b–28d). Transcript `sessions/28-redesign-tests.jsonl.gz`.

Input: the binding restyle spec and mock-ups of candidate A "Stitched Lab", copied by hand into
`.kiro/specs/visual-redesign-stitched-lab/reference/` (RESTYLE-SPEC.md, `mocks/a-stitched.html` with its `common.js`
and `data.json`, `shots/a-{hero,work}-{dark,light}.png`) so Kiro could read them.

Before Kiro, by hand (commit e10e890): the `spec-drift-check` hook's `REQ` pattern accepts `VR` (test cases `VR-R4.1`
passes, `XVR-R1` and `VR-R` are blocked; 29 tests pass). Red before: the base script exits 2 on "VR-R1.2 fix", the new
one 0.

## Credits (from the `"type":"metadata"` lines)

| Run | `meteringUsage` | Turn duration | Outcome |
|---|---|---|---|
| 26 (default agent, `--mode spec`) | 60.61341299635156 credits | 1,998,319 ms | `success`, `end_turn`: spec (20 requirements, design, tasks) and steering written |
| 27 (`--agent costume-designer`) | 41.0611741792703 credits | 871,481 ms | `success`, `end_turn`: tasks 1-9 implemented; typecheck, lint, build pass |
| 27b (costume-designer, `--resume-id`) | 18.225590281923715 credits | 328,911 ms | `success`, `end_turn`: review round 1: fold, X12 excerpt, export headline, chips, crew button, lot codes |
| 27c (costume-designer, `--resume-id`) | 8.457993408457712 credits | 228,086 ms | `success`, `end_turn`: review round 2: measured sutures, X12 window ending on its lot code |
| 27d (costume-designer, `--resume-id`) | 3.6021456132669987 credits | 72,817 ms | `success`, `end_turn`: two-line buttons stable across themes |
| 28 (default agent) | 17.998519641127693 credits | 721,236 ms | `success`, `end_turn`: 6 specs updated, 5 added; 142 passed, 1 failed (900 px sidebar premise) |
| 28b (default agent, `--resume-id`) | 6.851175136152571 credits | 298,302 ms | `success`, `end_turn`: sidebar test rewritten, overflow matrix, theme stability; 186 passed, 1 failed (real defect, fixed in 27d) |
| 28c (default agent, `--resume-id`) | 3.848624269983416 credits | 177,944 ms | `success`, `end_turn`: tasks 1-9 and 11 ticked after the orchestrator gate |
| 28d (default agent, `--resume-id`) | 1.7424239976782752 credits | 8,077 ms | `success`, `end_turn`: parent task 10 ticked (40 of 40 checkboxes) |
| Total | 162.40 credits | | |

## Prompts (verbatim)

### Run 26

```text
Create a feature spec named `visual-redesign-stitched-lab` in `.kiro/specs/visual-redesign-stitched-lab/`: requirements.md, design.md and tasks.md. Requirement IDs use the prefix VR: VR-R1, VR-R2, ... (sub-IDs like VR-R4.2 are fine). Every task title in tasks.md must cite at least one VR ID (the spec-drift-check hook blocks tasks without one). This session writes the spec and updates one steering file; it does NOT change any code.

## What the feature is

A restyle of LOT ZERO's web UI (apps/web) to the chosen style "Stitched Lab". The binding source is `.kiro/specs/visual-redesign-stitched-lab/reference/RESTYLE-SPEC.md`; read it in full. The visual target is the mock-up `.kiro/specs/visual-redesign-stitched-lab/reference/mocks/a-stitched.html` and the four screenshots `reference/shots/a-hero-dark.png`, `a-work-dark.png`, `a-hero-light.png`, `a-work-light.png` (look at the PNGs). Behaviour, data, copy facts and the API do not change; only the look, the layout and the order of labels change.

Pages in scope: `/` (app/page.tsx), `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`, and the 404 (app/not-found.tsx); the site header on every page; both themes (Haunted and Lights On); widths 1440, 1280, 768 and 375. The mock-ups only show the landing page and the workspace: every other page gets the same tokens, type, panels, buttons, headers and chips so the site reads as one product.

## requirements.md (EARS)

One requirement per area of RESTYLE-SPEC.md, with acceptance criteria in EARS form (WHEN/WHILE/IF ... THE SYSTEM SHALL ...), each testable. Cover at least:
- the colour tokens with the exact values of both themes (keep the token names in apps/web/app/globals.css; change values; retire `--brass-*` while keeping the `.brass`, `.plate-label`, `.double-rule`, `.display` class names, restyled, so selectors do not break), with the contrast floor WCAG AA for every text/background pair in both themes and 3:1 for control borders;
- fonts through `next/font/google`: `Atkinson_Hyperlegible_Next` (400/700/800) and `Atkinson_Hyperlegible_Mono` (400/600), dropping Bodoni Moda and IBM Plex; the type scale; numbers and lot codes always mono with tabular figures;
- spacing, corners, 1 px hairlines, no shadows or glass;
- buttons: at most one filled primary per panel; two-line labels, plain words on top and the themed word below in 13 px (for example "Generate FDA export" / "Exorcise", "Start the demo" / "Start the Séance", "Trace this lot" / "Possess"); Lights On hides the themed line; secondary buttons outlined in `--control`; min height 44 px;
- page headers: plain title first, themed word as a quiet subtitle ("Lot trace" · Possession; "FDA 24-hour deadline" · Doom Clock);
- the one answer sentence above the map on /seance, for example "Reached 30 locations and 25 of 40 stores through 2 DCs. 7 affected lots. 2,544 lb at stores in lot-level scope.", every number taken from the API responses the page already loads (never typed in), keeping the existing `data-testid`s `count-lots`, `count-locations`, `count-stores` and `count-pounds` on the numbers, each holding only the number text it holds today (for example `count-pounds` = "2,544 lb"). Name in design.md where each number, including the "of 40 stores" denominator and the DC count, comes from;
- the workspace layout at 1440×900: header and answer sentence, then the map (left, about 2/3) and a right column (clock with the export button, then the scope meter); the map, clock, scope meter and the table's header row are all visible above the fold at 1440×900 on a fresh /seance; the guide cards move below the table; nothing else on the page is lost, only moved;
- the table: sticky `surface-2` header 44 px, sort buttons at least 44×44, numbers right-aligned mono;
- map nodes and edges: `surface-2` fill; affected = 1.5 px red border + ring-and-dot mark + the word; Patient Zero 2.5 px border; not reached = "Not reached" in muted text; affected edges 2 px red plus a stitch overlay (same path, `stroke-width:10; stroke-dasharray:2 11`), not-reached edges 1.5 px `--control`; store groups "13 affected / 24";
- motion: the spread draws the stitches tier by tier (about 400 ms per tier), lines first, then nodes, driven by ONE shared step counter (React Flow mounts edges after nodes, so per-element CSS delays desync); appearances are cuts of at most 100 ms; with prefers-reduced-motion the final state shows at once;
- the clock: mono 50 px in `--text`, idle state muted, never red; the scope meter: SKU bar `--control`, lot bar `--danger`, each labelled with pounds above; status and data-gap chips: mono 12 px, hairline border, "Check" and low-confidence chips dashed `--uncertain`, never red; focus: 2 px `--accent` outline, 2 px offset; targets at least 44 px;
- the landing hero: headline left; on the right the three record cards (X12 856 text, the fax fields, the chat batch card) whose lot codes are underlined red, with sutures (stitched paths) running into a lot toe-tag "TLC-ROM-0412 · Romaine, whole head · ◉ Patient Zero"; caption: synthetic sample records; the sutures close on the tag as the signature moment (reduced motion: final state);
- the Lights On toggle: a clear two-state control that keeps the accessible name "Lights On" and `aria-pressed`, with a visible state that reads unambiguously. A judge called the current "Lights On: off" ambiguous. A switch graphic (track and knob, knob moved and filled when on) beside the label is one way; whatever you choose, its visible text must not contradict its name (WCAG 2.5.3);
- "haunted" shows only as the suture and toe-tag, the night-lab palette and the themed subtitles: remove plate labels, double rules and the brass gradient visually (keep the class names); Lights On keeps the stitch marks (they carry meaning) and removes themed copy and the fax scan-line texture; the layout does not move when the theme changes;
- every other page restyled consistently (intake, radar, kiro, about, 404);
- two judge findings: (a) on /seance, Ghost Crew's demo-mode line ("Demo mode: a template wrote the narrative and the draft. No model ran. ...") sits about 1,400 px below the drafts it describes: put it next to the drafts; (b) the Exorcise status after an export packs three timings into one paragraph ("Six files generated in ..." with "Since the FDA request arrived: ..." and "From your click to the last file: ..."): split them so each timing is its own line with its own label, keeping the `export-headline` test id on the headline;
- no horizontal page overflow at 375 px, and the 375 px main-content spill check in apps/web/e2e/kiro.spec.ts keeps passing; axe reports 0 serious or critical violations on every page in both themes.

## design.md

- Token map: every token, old value and new value, both themes, with the measured contrast for each text/background pair you rely on.
- Type: the next/font setup in apps/web/app/layout.tsx and the `--font-*` theme variables in globals.css.
- Component changes, file by file (apps/web/app/**, apps/web/components/**, apps/web/lib/ui/**), including how the stitch overlay and the shared step counter work in components/seance/SupplyMap.tsx, the answer sentence component, the new workspace grid, the landing hero sutures and toe-tag (components/EvidenceHero.tsx), and the Lights On toggle (components/LightsToggle.tsx).
- Test hooks that must survive the restyle. Existing Playwright tests select by these; keep each one, or name it under "tests to update" with the reason:
  - accessible names containing the themed words, which change when the plain word goes first: `Exorcise` (e2e/flow-a.spec.ts, design-review.spec.ts, a11y.spec.ts), `Séance` / `Start the demo` (theme.spec.ts, flow-a.spec.ts), `Lights On` (theme.spec.ts, design-review.spec.ts: it also checks the `::after` state text ": off" / ": on", which changes by design);
  - class and structure hooks: `li.border-dashed` for the data-gap sentences (rescore-r6.spec.ts), `.mono` inside the lot picker's active option (workspace.spec.ts:30), `.tag` for source chips (rescore-r1.spec.ts), `.react-flow__edge path[data-edge-hit]` (workspace.spec.ts:93), the React Flow class names, `abbr` with title for DC (design-review.spec.ts:277), the `className` check that a warning is not `mark-affected|alert` (design-review.spec.ts:198);
  - the counts strip: rescore-r2.spec.ts reads the `dt` beside `count-pounds` via `xpath=..` and expects "Pounds at stores in lot-level scope"; the answer sentence replaces the strip, so that test must be updated to check the same meaning (the pounds are at stores, the value equals the API value);
  - every `data-testid` listed by `grep -rn data-testid apps/web/components apps/web/app`.
- Test plan for the later test session: which existing tests change and why (keeping each assertion's intent), and the new Playwright checks: the answer sentence and its numbers equal the API values; stitch overlays present on every affected link and on no not-reached link; the toe-tag on the landing page; the Lights On state (name, aria-pressed and the visible state in both states); the map, the clock, the scope meter and the table's header row inside the viewport at 1440×900 on a fresh /seance; axe with 0 serious/critical in both themes; no horizontal overflow at 375.

## tasks.md

Order the tasks so the implementation can be done by the `costume-designer` agent, whose write scope is ONLY apps/web/components/**, apps/web/app/**, apps/web/styles/** and apps/web/lib/ui/**: it cannot edit tests, the spec folder or the steering. Put every Playwright change in separate tasks at the end, marked "test session" (they are done by a later session with write access to apps/web/e2e/**). Unit tests under apps/web/lib/ui/**/*.test.ts may be in the implementation tasks. Each task cites VR IDs and names its files.

## Steering

Update `.kiro/steering/haunted-ux.md` as RESTYLE-SPEC.md's "Steering changes" section says: replace the tokens table (the new values, both themes) and the type rule; Rule 3 becomes "plain term first, themed term as subtitle"; Rule 2 adds "affected links carry suture ticks"; add "one filled primary per panel" and "a one-sentence answer above the map"; signature moments: the spread stitches in, and the landing sutures close on the tag; Rule 9: the demo button stays, plain-first. Keep its front matter.

## Rules for this session

- Do not use any kirocrew agent or tool; do the work yourself or with your own spec sub-agents.
- Create and edit files only with your file write and replace tools (or your spec sub-agents' write tools). Never write or edit files through shell commands: no heredocs, no `cat >`, no `sed -i`, no python or node scripts that write files, also not inside the spec folder. The workspace hooks only fire on write tools. Shell commands are for reading and read-only checks.
- Never run `git stash` in any form (the stash stack is shared with other sessions). Do not commit, push, reset, restore or check out anything.
- fixtures/golden/ must not be changed by you.
- Change only `.kiro/specs/visual-redesign-stitched-lab/**` (not the `reference/` folder) and `.kiro/steering/haunted-ux.md`. Do not edit code, tests, README.md, docs/** or other specs.
- Do not start servers or run Playwright in this session. Never use ports 3412, 3413, 3430 or 5476.
- When the three spec documents and the steering update are written, stop and report the files you wrote and the number of requirements and tasks.
```

### Run 27

```text
Implement the spec `.kiro/specs/visual-redesign-stitched-lab/` (requirements.md, design.md, tasks.md; requirement IDs VR-...): every implementation task in tasks.md, in order. Skip the tasks marked for the test session (Playwright changes under apps/web/e2e/**); a later session does those.

Read first: requirements.md, design.md, tasks.md, `.kiro/steering/haunted-ux.md` (already updated for this restyle), the binding restyle spec `.kiro/specs/visual-redesign-stitched-lab/reference/RESTYLE-SPEC.md`, and look at the visual target `reference/shots/a-hero-dark.png`, `a-work-dark.png`, `a-hero-light.png`, `a-work-light.png` (and `reference/mocks/a-stitched.html` for exact markup ideas). Match the mock-ups: the workspace at 1440×900 must show the header, the answer sentence, the map with the right column (clock and export button, then the scope meter) and the table's header row above the fold.

What does not change: behaviour, data, copy facts, the API (apps/web/app/api/** is out of scope) and packages/**. Only the look, the layout and the order of labels. Every number shown comes from the API responses the page already loads; never type a count, weight or duration into the UI.

Pages: `/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`, the 404 (app/not-found.tsx) and the site header; both themes (Haunted and Lights On); widths 1440, 1280, 768 and 375 with no horizontal page overflow at 375 (the 375 px main-content spill check in apps/web/e2e/kiro.spec.ts must keep passing). Pages that have no mock-up get the same tokens, type, panels, buttons, headers and chips.

Keep every test hook that design.md lists: every `data-testid` (`count-lots`, `count-locations`, `count-stores`, `count-pounds` stay on the numbers in the answer sentence, each holding only its number text; `export-headline`; `store-group-toggle`; and the rest), `li.border-dashed` on the data-gap sentences, `.mono` inside the lot picker's options, `.tag` on source chips, `path[data-edge-hit]` on map edges, the React Flow class names, the `abbr` titles, and the class names `.brass`, `.plate-label`, `.double-rule`, `.display` (restyle them; do not delete them). Accessible names that change because the plain word now comes first are expected; the test session updates those tests.

Also fix two judge findings (they are in the spec): put Ghost Crew's demo-mode line ("Demo mode: a template wrote the narrative and the draft. No model ran. ...") next to the drafts it describes instead of about 1,400 px below them; and split the Exorcise status after an export so each of its three timings is its own labelled line (keep `export-headline` on the headline).

Three decisions on points design.md left open (these override design.md where they differ):
1. Answer sentence, "through D DCs": D is the number of affected DCs in the trace response (`trace.data.locations` with `type === 'dc'` and an affected side), not the number of DCs in the network: the sentence says which DCs the lot went through. T ("of 40 stores") stays the network's store count as design.md says.
2. Lights On toggle: remove the generated state word (the `.lights-state::after` ": off" / ": on"); a judge called "Lights On: off" ambiguous. The visible state is the track-and-knob switch of VR-R8.4 (off: knob left, hollow, track outlined in `--control`; on: knob right, filled, track filled in `--accent`), and the button keeps the accessible name "Lights On" and `aria-pressed`. Keep the `lights-state` class and `data-state` attribute on the button (harmless hooks). The test session updates design-review.spec.ts for this.
3. Lot-code underline on the paper record cards: `--danger` on `--paper` in Haunted is only 2.53:1, under the 3:1 floor for a mark that carries meaning. Add one token, for example `--danger-on-paper`, defined in both themes as `#B42318` (5.42:1 on `#ECE9E0`, 6.57:1 on white), and use it for the underline on paper only. `--danger` stays as specified everywhere else.

Rules:
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- Create and edit files only with your file write and replace tools. Never write or edit files through shell commands: no heredocs, no `cat >`, no `sed -i`, no python or node scripts that write files. The workspace hooks (a11y-on-component and the golden guard) only fire on your write tools.
- Never run `git stash` in any form (the stash stack is shared with other sessions). Do not commit, push, reset, restore or check out anything.
- fixtures/golden/ must not be changed by you.
- Your write scope is apps/web/components/**, apps/web/app/** (not app/api/**), apps/web/styles/** and apps/web/lib/ui/**. Do not try to edit tasks.md, the steering, tests under apps/web/e2e/**, package.json or anything else: list what you would change there in your final message instead. Because you cannot edit tasks.md, do not tick tasks; end with the list of task numbers you completed.
- No new dependencies. Use design tokens only; never hard-code a colour in a component (the SVG stitch and toe-tag use `var(--...)` too).
- Respect prefers-reduced-motion: the spread and the landing sutures show their final state at once.
- Targets at least 44 px; WCAG AA contrast in both themes; Lights On hides themed copy and the fax scan-line texture but keeps the stitch marks; the layout does not move when the theme changes.
- Your shell can run only `pnpm --filter @lotzero/web typecheck`, `pnpm --filter @lotzero/web lint` and `pnpm --filter @lotzero/web build` (plus read-only commands). Run all three at the end and fix what they report. Do not run Playwright or start a server in this session (the Playwright config would start its own server on port 3413, which is off limits; never use ports 3412, 3413, 3430 or 5476). The orchestrator runs the unit tests, the Playwright suite and a screenshot review afterwards and will send you the findings.
- Finish with: the task numbers you completed, the files you changed, the typecheck/lint/build results, and anything you could not do.
```

### Run 27b (after the orchestrator's first review)

```text
Review of your visual-redesign-stitched-lab implementation. I ran the lib/ui unit tests ("Test Files 11 passed (11)", "Tests 62 passed (62)"), built the tree, started it on port 3456 and took screenshots of every page in both themes at 1440 and 375 (no horizontal overflow anywhere, fonts and tokens load, the answer sentence reads "Reached 30 locations and 25 of 40 stores through 2 DCs. 7 affected lots. 2,544 lb at stores in lot-level scope.", 6 of 8 map edges carry the stitch overlay and those are exactly the 6 affected ones, the Lights On switch works, the Ghost Crew demo line now sits 108 px above the first draft). Fix these findings, in this order:

1. VR-R11.1 fold, both themes, 1440×900, fresh /seance scrolled to the top: the table's header row is at y 872 to 916, so it is cut by the bottom edge (map pane 331 to 751, clock panel 250 to 538, scope panel 554 to 815). It must lie fully inside the viewport; aim for its bottom at 884 or less. The space is there: the map panel has about 130 px of empty pane below the last node (nodes end near y 680, the panel at 813), and the title row is about 170 px tall because the lot picker stacks label, input and hint above and below the h1 line. Compare reference/shots/a-work-dark.png: header 64, title block 90 to 150, answer sentence at 182, map panel 215 to 725, table head 783 to 825. Shrink the default map pane height to fit the default graph, make the title row compact (picker beside the title, hint small), and keep the clock and scope column ending no lower than the map panel. Do not hide anything; panels move or tighten only. The map's expanded state ("Show 24 stores") may still grow the pane as today.
2. VR-R9.2/9.3/9.4 landing, X12 card: the visible excerpt is the ISA/GS envelope, so no lot code is visible or underlined on that card, and its suture starts from clipped, faded text. Show the part of the 856 that carries the lot codes (the mock starts at `ST*856*0001~BSN*...` and shows `REF*LT*TLC-CSK-0931~` underlined), and start that suture at the underlined lot code. Same source file, no new facts.
3. VR-R9.4 landing, fax card: its suture starts on top of the word "head" in "Romaine, whole head". Sutures must not cross card text: start each suture just right of its card's underlined lot code (the fax's `TLC-ROM-0412` line), as the chat card's already does.
4. VR-R7 plain-first, export status: after an export the headline reads "Exorcised · Six files generated in 181 ms", themed word first. Make it plain first: "Six files generated in 181 ms" with "Exorcised" as the quiet themed subtitle (hidden in Lights On, like every other themed term). Keep `export-headline` on the element holding the plain headline.
5. VR-R12 table: in the Sources column the chips wrap onto two lines ("X12 CSV FAX" then "CHAT") on most store rows at 1440. Keep them on one line at 1440 and 1280 (give the column the width it needs, for example by narrowing the Lots or Pounds columns), as in the mock; they may wrap below 1024.
6. VR-R6.3 consistency: Ghost Crew's button reads "Run the investigation · Ghost Crew" on one line; make it the same two-line pattern as the other buttons (plain on top, themed below in 13 px, hidden in Lights On).
7. Lot codes inside running text break in the middle at 375 px (the clock panel's sentence shows "TLC-ROM-" then "0412"). Keep an inline lot code on one line (for example `white-space: nowrap` on inline lot codes in sentences), but keep the X12 text block and other long record text wrapping, and keep 0 horizontal overflow at 375.

Then run `pnpm --filter @lotzero/web typecheck`, `pnpm --filter @lotzero/web lint` and `pnpm --filter @lotzero/web build`, and report the results and what you changed for each finding. I will re-measure the fold and re-take the screenshots.

Same rules as before:
- Edit files only with your file write and replace tools, never through shell commands.
- Never run `git stash` in any form. Do not commit, push, reset, restore or check out anything.
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- fixtures/golden/ must not be changed by you.
- Only apps/web/components/**, apps/web/app/** (not app/api/**), apps/web/styles/** and apps/web/lib/ui/**; do not edit tasks.md or tests.
- Do not run Playwright or start a server (ports 3412, 3413, 3430 and 5476 are off limits; I have stopped my server on 3456, so nothing is listening there).
- Tokens only, 44 px targets, both themes, prefers-reduced-motion, honest labels; every number from the API.
```

### Run 27c (second review)

```text
Second review. Measured on a production build of your tree at 1440×900, both themes: the fold is fixed (table header row at y 810 to 854, map pane 306 to 744, clock panel 226 to 489, scope panel 505 to 753; 0 horizontal overflow at 1440 and 375), the export headline is plain-first, the Sources chips stay on one line, the Ghost Crew button is two-line. Thank you.

One finding remains, on the landing page (VR-R9.2, VR-R9.3, VR-R9.4), seen in the screenshots at 1440 (both themes) and 375:

- X12 card: it now starts at `ST*856`, but at the card's font size the excerpt runs out of card height before `REF*LT*TLC-CSK-0931~`: the visible text ends with `HGATE WAY~N4*NORTHGATE*ZZ*00002~HL*2*1*O~PRF`, so the card still shows no underlined lot code (at 375 too). Its suture starts at about (920, 297), on top of the line `*ST*NORTHGATE DC*UL*0999900000031~N3*40 NORT`, so it crosses the card's text.
- Fax card: the suture now starts right of the underlined `TLC-ROM-0412`, but on its way to the tag it crosses the "7" of "Marrow Field, Block 7" on the next line (about x 1060, y 462).
- Chat card: fine.

Fix it so it cannot drift again with font metrics:
1. Make the X12 excerpt end inside the card with its underlined lot code visible: take a later window of the same 856 file, one that ends with `...PID*F****CAESAR KIT 12 OZ~REF*LT*TLC-CSK-0931~` (an excerpt is fine; no new text), or a smaller mono size as in the mock, or both. The underlined code must be fully visible at 1440, 1280, 768 and 375.
2. Derive each suture's start point from the measured position of the underlined lot code on its card (for example a small client component that reads the underline element's bounding box relative to the board after layout and on resize, and builds the path from there), instead of fixed coordinates. Route each path so it leaves to the right of its lot code and crosses no card text on the way to the tag (keep the paths in the gaps between cards, as the mock does). The server-side file reading can stay where it is; pass the text into the client part as props.
3. Keep: reduced motion shows the final state at once; the toe-tag text; the stitch overlay class; tokens only; the 375 layout (stacked cards, no overflow).

Then run `pnpm --filter @lotzero/web typecheck`, `pnpm --filter @lotzero/web lint` and `pnpm --filter @lotzero/web build` and report. I will measure the suture start points against the lot-code boxes and re-take the screenshots.

Same rules as before: write and replace tools only, never shell writes; never `git stash` in any form; no commit, push, reset, restore or checkout; no kirocrew agent or tool; fixtures/golden/ untouched; only apps/web/components/**, apps/web/app/** (not app/api/**), apps/web/styles/**, apps/web/lib/ui/**; no Playwright, no server (I have stopped mine; ports 3412, 3413, 3430 and 5476 are off limits).
```

### Run 27d (defect from the test session)

```text
Third review. The test session found one defect in your UI, with a new Playwright check (`apps/web/e2e/restyle-lights.spec.ts`, "VR-R5.5: on / the h1 and the primary button move by at most 1 px when Lights On is pressed"): at 1440×900 the landing "Start the demo" button (`main a.btn-primary`, `two-line-btn px-6 text-[19px]` in app/page.tsx) is 2 px taller in Haunted than in Lights On (expected a difference of at most 1 px, received 2). Its 19 px plain line plus the 13 px themed line need more than the 56 px `.two-line-btn` minimum, so hiding the themed line in Lights On changes the height. That breaks VR-R5.5 and VR-R5.7 (layout does not move when the theme changes).

Fix it so no two-line button or link changes size or position between themes, at any width (the landing button, "Generate FDA export", "Trace this lot", "Run the investigation" and any other `two-line-btn`): for example a height that fits both lines at that button's font size, with the label vertically centred in Lights On. Keep the 44 px minimum target, the accessible names ("Start the demo Start the Séance" in Haunted, "Start the demo" in Lights On) and the look of the mock-ups.

Then run `pnpm --filter @lotzero/web typecheck`, `pnpm --filter @lotzero/web lint` and `pnpm --filter @lotzero/web build` and report. I will run the Playwright suite.

Same rules as before: write and replace tools only, never shell writes; never `git stash` in any form; no commit, push, reset, restore or checkout; no kirocrew agent or tool; fixtures/golden/ untouched; only apps/web/components/**, apps/web/app/** (not app/api/**), apps/web/styles/**, apps/web/lib/ui/**; no Playwright, no server (nothing is listening on 3456; ports 3412, 3413, 3430 and 5476 are off limits); never `pkill` or `killall`.
```

### Run 28

```text
The visual redesign in `.kiro/specs/visual-redesign-stitched-lab/` (requirements VR-R1..R20, design.md, tasks.md) has been implemented in apps/web by the costume-designer agent (tasks 1-9). Your job is the test session: tasks 10 and 11 in tasks.md, plus the orchestrator's additions below. Read requirements.md, design.md and tasks.md first, then the current UI code under apps/web/components and apps/web/app, and the existing Playwright specs in apps/web/e2e.

Three decisions changed the design after it was written; the code follows them:
- The answer sentence's "through D DCs" counts the affected DCs in the trace response, not the network's DCs. "of T stores" is the network's store count.
- The Lights On toggle no longer draws a state word (": off" / ": on" via `.lights-state::after` is gone). Its visible state is the track-and-knob switch (off: knob left, hollow; on: knob right, filled, track filled); the button keeps the accessible name "Lights On" and `aria-pressed`.
- Lot-code underlines on the paper record cards use a paper-safe red token (`--danger-on-paper`, `#B42318`) instead of `--danger`.

After two review rounds (sessions 27b and 27c) the UI also has: the export headline "Six files generated in … ms" with "· Exorcised" after it as a quiet themed subtitle (`export-headline` on the plain headline); Ghost Crew's button as a two-line "Run the investigation" / "Ghost Crew"; the landing board in a client component `components/HeroBoard.tsx` that measures each card's underlined lot code and starts each suture just right of it (from 768 px up; below 768 px the cards stack beside a red rail and the sutures are not drawn, though the three suture elements stay in the DOM); a `.lot-code` nowrap class on inline lot codes. Measured by the orchestrator on a production build at 1440×900: the table header row at y 810 to 854, map pane 306 to 744, clock panel 226 to 489, scope panel 505 to 753.

1. Update the existing Playwright specs whose accessible names, text or selectors changed with the restyle (plain word first, two-line buttons, the answer sentence replacing the counts strip, the Lights On state, moved panels). Keep every assertion's intent: change how a test finds or reads a thing, never what it proves. Never delete an assertion, loosen a value check, raise a timeout to get green, or skip a test. If a test fails because the UI is wrong (a real defect, not a changed name), do not edit the UI and do not bend the test: leave the test as it should be, and list the defect with the failing assertion in your final message. Name every existing test you changed and why in your final message.

2. Add Playwright checks (new spec files are fine, as tasks.md 10.x plans), each citing its VR ID in the test title:
   - the answer sentence: its text reads "Reached N locations and M of T stores through D DCs. L affected lots. P at stores in lot-level scope.", and N, M, L and P (the `count-*` test ids) equal the values computed from the API responses (use the existing `apiCounts` helper in e2e/helpers.ts where it fits);
   - stitch overlays: every affected link on the map has a stitch overlay path (`stroke-dasharray` 2 11 on the same path data as its line), and no not-reached link has one; with a positive control that removes the overlays via `page.evaluate` and shows the check then fails;
   - the landing toe-tag: "TLC-ROM-0412", "Romaine, whole head" and "Patient Zero", the three sutures drawn at 1440×900 (each starting right of the last line box of its card's underlined lot code, on that same text line; the chat card's starts after the word "romaine" that follows its code), and the red-underlined lot codes visible on the three record cards; with reduced motion the sutures and the tag are in their final state at once;
   - the Lights On toggle: accessible name "Lights On" in both states, `aria-pressed` false then true, the switch's visible state changes (knob position and fill), no visible text contradicts the name, and the theme persists across reload;
   - above the fold at 1440×900 on a fresh /seance: the map, the clock with the Generate FDA export button, the scope meter and the table's header row each lie fully inside the viewport (minus the sticky header) with the page scrolled to the top; with a positive control at a 1440×600 viewport showing the check then reports the table head as outside;
   - the two judge findings: Ghost Crew's demo-mode line sits next to the drafts (within 200 px of the drafts' block, after running the investigation), and the export status shows its three timings as three separate labelled lines (the `export-headline` test id on the first);
   - axe with 0 serious or critical violations on every page in both themes: extend e2e/a11y.spec.ts ROUTES with `/kiro` and the 404 page (`/no-such-page`), keeping its positive control;
   - no horizontal page overflow at 375×812 on every page (`/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`, the 404), measured as `max(documentElement.scrollWidth, body.scrollWidth) - documentElement.clientWidth <= 0`; the existing 375 px main-content spill check in e2e/kiro.spec.ts must keep passing unchanged.

3. Run everything: `pnpm typecheck`, `pnpm lint`, `pnpm test` (read the count lines), then `pnpm build`, start your own server with `cd apps/web && pnpm exec next start -p 3456`, and run the whole Playwright suite with `LZ_E2E_BASE_URL=http://localhost:3456 pnpm --filter @lotzero/web exec playwright test`. Every Playwright command must set LZ_E2E_BASE_URL: without it the config builds and starts its own server on port 3413, which is off limits (never use ports 3412, 3413, 3430 or 5476). Rebuild and restart the server after any code change. Stop the 3456 server when you are done. Report the count lines (the suite had 112 passing tests before this work; expect 112 plus your new ones, all passing).

4. Tick tasks in tasks.md with your replace tool: task 10.x and 11 as you finish them, and tasks 1-9 (implemented by the costume-designer in session 27) once the whole suite passes, adding nothing else to them. If a task 1-9 item is visibly not done, leave it unticked and say so.

Rules:
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- Create and edit files only with your file write and replace tools. Never write or edit files through shell commands: no heredocs, no `cat >`, no `sed -i`, no python or node scripts that write files. The workspace hooks only fire on your write tools. Throwaway probe scripts may go under /tmp only.
- Never run `git stash` in any form (the stash stack is shared with other sessions). To see a test fail on old code, use a positive control or copy a file to /tmp and back. Do not commit, push, reset, restore or check out anything.
- fixtures/golden/ must not be changed by you.
- Change only apps/web/e2e/** and `.kiro/specs/visual-redesign-stitched-lab/tasks.md`. Do not edit the UI code, the steering, README.md, docs/** or other specs.
- Finish with: the count lines of every command, the tests you changed and why, the tests you added, any UI defects you found, and confirmation that no server is left running on 3456.
```

### Run 28b (review of the test session)

```text
Review of your test session for visual-redesign-stitched-lab. Your changes to the existing specs keep their intent; thank you for reporting the pkill. Four things to finish:

1. `design-review.spec.ts` "BFD-R8 / UI-R8: cards in one sidebar row have equal height" (900 px). Decision: the restyle spec (VR-R11.5) stacks the panels in one column below 1024 px, so at 900 px "Affected lots" and "Data gaps" no longer share a row, and a "same row means equal height" check would examine nothing. Replace the test with one that checks the layout the spec now requires at 900×1000, keeping BFD-R8's intent (no ragged row of cards): the two regions are stacked (Data gaps starts at or below the bottom of Affected lots, no overlap), share the same left edge and the same width within 1 px, and each is as wide as the main content column within 1 px. Title it with both IDs (VR-R11.5 / BFD-R8). Check it would fail on the old layout by reasoning from the old Workspace.tsx (`git show edfb2e72b618087dd2bc8bcf51cf372333d1881f:apps/web/components/seance/Workspace.tsx`: `md:grid md:grid-cols-2`) and say so in your report.

2. Finish task 10.7: extend `restyle-overflow.spec.ts` so the horizontal-overflow check runs at 1440×900, 1280×900, 768×1024 and 375×812 for every page (`/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`, `/no-such-page`) in both themes, keeping its positive control. Then tick 10.7.

3. Finish task 10.4: add the theme-stability check (VR-R5.5): on `/` and `/seance` at 1440×900, the bounding boxes of the h1, the main primary button and the map (on /seance) move by at most 1 px when the Lights On toggle is pressed. Then tick 10.4.

4. Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, then the whole Playwright suite against your own server on 3456 (rebuild and restart first). Report the count lines. One unit failure is expected and is not yours: `apps/web/lib/server/kiro-evidence.test.ts` "parses the real files in this repository" compares docs/kiro-evidence/SUMMARY.md with the transcript files; the orchestrator adds transcripts and regenerates SUMMARY.md later. Do not touch it. If everything else passes, tick tasks 1-9 and 11 in tasks.md (11 with a note that the only failure is that expected evidence-summary test).

Server rules (new, and binding): start the server with your run command's background option (`run_in_background: true`), not with `( ... &)` in a shell; stop it ONLY by its port: `kill $(lsof -nP -tiTCP:3456 -sTCP:LISTEN)`, then check the port is free with `lsof -nP -iTCP:3456 -sTCP:LISTEN`. Never use `pkill` or `killall` in any form: other sessions run their own Next.js servers on this machine and a name pattern kills theirs too.

Same rules as before:
- Edit files only with your file write and replace tools, never through shell commands.
- Never run `git stash` in any form. Do not commit, push, reset, restore or check out anything.
- Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
- fixtures/golden/ must not be changed by you.
- Only apps/web/e2e/** and `.kiro/specs/visual-redesign-stitched-lab/tasks.md`; do not edit UI code. If a test shows a real UI defect, keep the test right and report the defect.
- Every Playwright command sets `LZ_E2E_BASE_URL=http://localhost:3456`; ports 3412, 3413, 3430 and 5476 are off limits.
- Never delete an assertion, loosen a value check, raise a timeout to get green, or skip a test.
```

### Run 28c (after the orchestrator's gate)

```text
The costume-designer fixed the defect your theme-stability check found (session 27d: the themed line of a two-line button is now hidden with `visibility: hidden` in Lights On and keeps its box, so no two-line button changes size between themes). I ran the whole gate on the final tree:

- `pnpm typecheck`: exit 0. `pnpm lint`: exit 0.
- `pnpm test`: "Test Files 1 failed | 130 passed (131)", "Tests 1 failed | 1081 passed (1082)"; the one failure is the expected `apps/web/lib/server/kiro-evidence.test.ts` "parses the real files in this repository" (SUMMARY.md says 29 transcripts, the folder holds 30 until the orchestrator regenerates it).
- `pnpm build`: exit 0.
- Playwright, the whole suite against a production build on 3456 with `LZ_E2E_BASE_URL`: "187 passed (1.5m)", 0 failed (it includes your VR-R5.5 check, which now passes, axe on every page in both themes, and the 375 px spill check in kiro.spec.ts).

Now tick, with your replace tool, tasks 1-9 (all their sub-tasks) and task 11 in `.kiro/specs/visual-redesign-stitched-lab/tasks.md`; on task 11 add one short note line that the only failing check is that expected evidence-summary test. Do not run any tests or servers in this run, and change nothing else.

Same rules as before: write and replace tools only, never shell writes; never `git stash` in any form; no commit, push, reset, restore or checkout; no kirocrew agent or tool; fixtures/golden/ untouched; never `pkill` or `killall`.
```

### Run 28d (one checkbox left)

```text
One checkbox is left: the parent task "10. Test session: update and add Playwright specs in `apps/web/e2e/**` (VR-R7.6, VR-R20.5)" in `.kiro/specs/visual-redesign-stitched-lab/tasks.md` is still `- [ ]` although all of 10.1-10.7 are ticked. Tick it with your replace tool and change nothing else. Do not run tests or servers. Same rules: no shell writes, never `git stash`, no commit/push/reset/restore/checkout, no kirocrew agent or tool, never `pkill` or `killall`.
```

## What Kiro did (from the transcripts)

**Run 26, spec mode.** The main agent has no write tool in `--mode spec`; it read the restyle spec, the mock-up and
the code, and its `feature-requirements-first-workflow` and design/tasks sub-agents wrote the five files (5 `Write File`,
2 `Append to File`). The main agent then renumbered requirements.md once through the shell (`python3 - <<'EOF'` …
`open('requirements.md','w')`), against the prompt's write-tools-only line: 1 shell write into the repo, inside the spec
folder. Its own report says all writing went through the sub-agents. Other shell commands wrote only to /tmp (a contrast
calculator). It measured every token pair and flagged two contrast questions (the Haunted lot-code underline at 2.53:1,
the Lights On `--on-accent` margin) and that the design kept the `::after` state word; the orchestrator decided both
(Decisions 3 and 4). Result: 20 requirements, a design with a token map, the answer sentence's data sources, the test
hooks to keep and a test plan, and tasks.md with 9 implementation tasks for costume-designer and the test-session tasks
10–11.

**Runs 27–27d, costume-designer.** 27 did tasks 1–9 (14 `Write File`, 54 `Replace in File`, 0 shell writes): tokens,
`next/font` swap to Atkinson Hyperlegible Next and Mono, plain-first `Term`, `TwoLineButton`, the track-and-knob Lights
On switch, `Suture` and `TagToe`, `AnswerSentence` in place of the counts strip, the new /seance grid, `MapLegend`,
stitch overlays on affected map links driven by the existing shared step counter (`usePossession`), restyled table,
clock, meter, chips, intake, radar, /kiro, /about and the 404, the split export timings and the Ghost Crew demo line
inside the Herald card. New unit tests `lib/ui/spread.test.ts` and `lib/ui/contrast.test.ts`. Its permission rules
refused 3 read-only shell commands (a `cat` of two sample files, a `find | xargs wc`, and a `grep` whose pattern held a
`>`). 27b, 27c and 27d each answered one review round (below); 27c moved the landing board into a client component,
`components/HeroBoard.tsx`, that measures each underlined lot code and draws the suture from it. The agent cannot run
Playwright or start a server with its shell rules, so every visual finding came from the orchestrator's screenshots and
the test session.

**Runs 28–28d, default agent.** 28 updated six existing specs and added five (`restyle-answer`, `-landing`, `-lights`,
`-fold`, `-overflow`); 28b replaced the 900 px sidebar test, widened the overflow matrix to four widths and added the
theme-stability check, which failed on a real defect (the landing button 2 px taller in Haunted) that 27d fixed; 28c
ticked tasks 1–9 and 11 after the orchestrator's gate, and 28d the parent task 10 (40 of 40 checkboxes). Existing tests it changed, each a locator or text change with the
assertion kept: `rescore-r2` (the pounds sentence instead of the counts strip's `dt`), `rescore-r4` (timings as label and
value lines), `design-review` (the Lights On state is the switch's knob position and fill, the `::after` word is gone;
the 900 px sidebar test now checks the stacked layout VR-R11.5 requires, Decision 5), `chat-intake` and `kiro` (themed
term after the plain one), `a11y` (`/kiro` and the 404 added to the axe routes). Positive controls in the new specs: the
stitch check fails once the overlays are removed, the fold check reports the table head outside a 1440×600 viewport,
the overflow check catches a 2000 px element. **Incident:** to stop its server, run 28 ran `pkill -f "next start -p
3456"; pkill -f "next-server"`. The second pattern matches every Next.js production server on the machine, so another
worker's server on another port may have been stopped; none was running when checked afterwards. The agent reported it
itself; the 28b and 28c prompts forbid `pkill`/`killall` and require stopping by port, and 28b did so.

**Hooks** (distinct hook operations in the transcripts, all `completed`, none refused a call):

| Hook | 26 | 27 | 27b | 27c | 27d | 28 | 28b | 28c | 28d |
|---|---|---|---|---|---|---|---|---|---|
| `guard-golden-fixtures` | 7 | 68 | 28 | 8 | 2 | 19 | 7 | 32 | 1 |
| `guard-golden-fixtures-shell` | 44 | 5 | 6 | 3 | 1 | 11 | 6 | 2 | 0 |
| `a11y-on-component` | 0 | 59 | 27 | 8 | 1 | 0 | 0 | 0 | 0 |
| `fsma-vocab-inject` | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |

`spec-drift-check` (PreTaskExec) and `writeup-ledger` (PostTaskExec) fired 0 times: no task ran through a spec-task
executor, so `docs/KIRO_LEDGER.md` gets no hook rows and is unchanged. No `git stash` command in any transcript (0 in each), and no reset, checkout, commit or push in
any run; the stash list is empty at the end; `~/.kiro/agents` is byte-identical before session 26 and after 28d (shasum of every
file); no upgrade or migration notice in any stderr file.

## What the orchestrator checked

All measurements on production builds served by `next start -p 3456`, headless Chromium (Playwright library), reduced
motion, scripts in the orchestrator's scratch folder (`shots.mjs`, `review.mjs`, `sutures.mjs`, `actions.mjs`).

**Baseline.** Base edfb2e7: Playwright "112 passed (1.9m)"; every page 0 px horizontal overflow at 1440 and 375.

**Review rounds** (what the screenshots and probes showed, and what Kiro changed):

| Round | Finding (measured) | After |
|---|---|---|
| 27b | Fold at 1440×900: table header row at y 872–916, cut by the bottom edge; ~130 px of empty map pane below the nodes | header row at y 810–854 in both themes (map pane 306–744, clock panel 226–489, scope panel 505–753) |
| 27b | Landing X12 card showed only the ISA/GS envelope: no lot code visible; its suture started on clipped text | see 27c |
| 27b | Landing fax suture started on the word "head" | see 27c |
| 27b | Export headline themed-first: "Exorcised · Six files generated in 181 ms" | "Six files generated in … ms" with "· Exorcised" after it, hidden in Lights On |
| 27b | Sources chips wrapped to two lines on most store rows at 1440 | one line from 1024 px up |
| 27b | Ghost Crew button "Run the investigation · Ghost Crew" on one line | two-line like the other buttons |
| 27b | Lot codes broke mid-code in sentences at 375 ("TLC-ROM-" / "0412") | `.lot-code` nowrap on inline codes |
| 27c | X12 excerpt still ended before its lot code; X12 suture started over `*ST*NORTHGATE DC…`; fax suture crossed the "7" of "Block 7" | X12 card shows the 856 window ending `REF*LT*TLC-CSK-0931~` (underlined, visible at 1440/1280/768/375); every suture starts right of its card's underlined code on the same line (fax +6 px, chat after "romaine", X12 after the wrapped code) and crosses no card text at 1440, 1280 and 768 (glyph-hit probe, 0 crossings; positive control: a planted path across card text reports 5 crossings). Below 768 the cards stack beside a red rail. |
| 27d | (from test session 28b) landing "Start the demo" 2 px taller in Haunted than in Lights On | all two-line buttons keep size and position across themes (the 28b check passes) |

**Final tree, measured:**
- The answer sentence reads "Reached 30 locations and 25 of 40 stores through 2 DCs. 7 affected lots. 2,544 lb at stores
  in lot-level scope." on a fresh /seance; the API gives 30 affected locations, 25 affected stores, 2 affected DCs, 40
  stores in the network.
- 8 map edges, 6 affected (`.edge-affected`), 6 with the `2 11` stitch overlay: exactly the affected ones.
- Tokens and fonts: `--bg` `#0f1513` / `#f7f8f5`; body "Atkinson Hyperlegible Next", numbers "Atkinson Hyperlegible
  Mono"; landing h1 64 px weight 800.
- Lights On: accessible name "Lights On" in both states, `aria-pressed` false/true, no `::after` text.
- Accessible names: "Generate FDA export Exorcise" / "Generate FDA export", "Trace this lot Possess" / "Trace this lot",
  "Run the investigation Ghost Crew" / "Run the investigation" (Haunted / Lights On).
- After an export: "Six files generated in … ms" then "Since the FDA request arrived … ms" and "From your click to the
  last file … ms" on their own lines; after "Run the investigation" the demo-mode line sits 108 px above the first draft
  (the judge had found it about 1,400 px below the drafts; not re-measured on the base).
- 0 px horizontal overflow on all 7 pages in both themes at 1440, 1280, 768 and 375 (56 captures); no animation running
  at capture time.

**Gate on the final tree** (full output in log files, count lines read from them):
- `pnpm typecheck`: exit 0. `pnpm lint`: exit 0.
- `pnpm test`: "Test Files 1 failed | 130 passed (131)", "Tests 1 failed | 1081 passed (1082)". The failure is
  `apps/web/lib/server/kiro-evidence.test.ts > parses the real files in this repository`: "expected 29 to be 30" —
  SUMMARY.md's transcript count against the files in `sessions/`. It is caused by the new transcripts and clears when
  SUMMARY.md is regenerated with `node scripts/kiro-evidence.mjs` (see Decision 7). New in this work: 3 hook-test cases, and the
  `lib/ui` unit files `spread.test.ts` and `contrast.test.ts` (`pnpm vitest run apps/web/lib/ui`: "Test Files 11 passed
  (11)", "Tests 62 passed (62)").
- `pnpm build`: exit 0, three Turbopack warnings: no font-fallback override values for the two Atkinson fonts (cosmetic:
  no size-adjusted fallback), and the existing "Dynamic filesystem access" warning from `lib/server/kiro-evidence.ts`.
- Playwright, whole suite against `next start -p 3456` (`LZ_E2E_BASE_URL`): "187 passed (1.5m)" — 112 existing (six
  edited for changed names or layout, intent kept) plus 75 new. It includes axe with 0 serious/critical violations on
  `/`, `/seance`, `/seance/intake`, `/seance/radar`, `/about`, `/kiro` and the 404 in both themes (plus the workspace and
  intake states), and the 375 px main-content spill check in `e2e/kiro.spec.ts`, unchanged.

**Scope.** Every changed path is inside the owned list: `apps/web/**` (no `app/api/**`, no `lib/server/**`),
`.kiro/steering/haunted-ux.md`, `.kiro/specs/visual-redesign-stitched-lab/**`, `scripts/hooks/check-task-cites-requirement*`,
`docs/kiro-evidence/26-*` and `sessions/26-*`…`28-*`. No new dependencies; `packages/**`, `fixtures/**` and `docs/*.md`
untouched.

**Not checked:**
- the spread motion with motion allowed, frame by frame (only the reduced-motion final state and Kiro's unit test of the
  ranking were checked);
- a by-eye pass of 1280 and 768 (measured for overflow and sutures only);
- the new specs against the base build (each has an in-suite positive control instead, and the theme-stability check
  went red on a real defect and green after the fix);
- whether `pkill -f "next-server"` in run 28 stopped another worker's server (nothing was listening afterwards; the
  orchestrator may want to check its other workers).

## Screenshots

`26-visual-redesign/before/` (production build of edfb2e7) and `26-visual-redesign/after/` (production build of the
final tree): every page (`home` = `/`, `seance`, `intake` = `/seance/intake`, `radar` = `/seance/radar`, `kiro`,
`about`, `404` = `/no-such-page`) in both themes (`haunted`, `lights`) at 1440×900 and 375×812, viewport captures with
reduced motion (final animation state), named `<page>-<theme>-<width>.png`. Mock-ups for comparison:
`.kiro/specs/visual-redesign-stitched-lab/reference/shots/`.

## Decisions (orchestrator, unattended)

1. **Spec mode was enough for the spec.** Unlike session 25, the spec sub-agents wrote all five files (requirements,
   design, tasks, `.config.kiro` and the steering), so no `--mode default` resume was needed for session 26.
2. **"through D DCs" counts the affected DCs from the trace**, not the network's DCs (design.md had the network count);
   "of 40 stores" stays the network's store count. Given to session 27 as an override.
3. **Lights On shows its state with a switch, not a word.** The judge called "Lights On: off" ambiguous, and design.md
   kept the `::after` word. Decision: drop the word; the track-and-knob switch (knob left and hollow when off, right and
   filled on an accent track when on) carries the visible state; the name stays "Lights On" with `aria-pressed`. The
   `design-review` toggle test was updated to assert the switch instead of the word.
4. **Paper-safe red for lot-code underlines.** `--danger` on `--paper` is 2.53:1 in Haunted, below 3:1 for a mark that
   carries meaning. Added `--danger-on-paper: #B42318` in both themes (5.42:1 on `#ECE9E0`, 6.57:1 on white), used only on
   the paper cards (and the toe-tag's "Patient Zero"); `--danger` keeps the spec's values elsewhere.
5. **The 900 px "cards in one sidebar row have equal height" test (BFD-R8) was rewritten, not deleted.** VR-R11.5 stacks
   the panels in one column below 1024 px, so no two sidebar cards share a row and the old check would examine nothing.
   The new test asserts the required layout at 900×1000 (Data gaps below Affected lots, same left edge and width, each
   as wide as the content column); on the old layout (`md:grid md:grid-cols-2`) it would fail.
6. **Review rounds went back to Kiro, no hand fixes to the UI or tests.** Three costume-designer rounds (27b–27d) and three
   test follow-ups (28b–28d). The costume-designer cannot run Playwright or a server under its permission rules, so the
   orchestrator measured each round on a production build and the test session's theme-stability check found the last
   defect.
7. **SUMMARY.md is not regenerated here.** `docs/kiro-evidence/SUMMARY.md` is outside this worker's paths. The new
   transcripts make `kiro-evidence.test.ts` "parses the real files" fail until `node scripts/kiro-evidence.mjs` is re-run
   (as at earlier merges). Checked: with SUMMARY.md regenerated in this worktree it reads "Sessions: 31", "Runs: 49", "Transcripts: 32", and `kiro-evidence.test.ts` passes ("Tests 6 passed (6)"); the file was then restored byte-for-byte and is not part of these commits.
8. **Screenshots as PNG viewport captures**, 1440×900 and 375×812, both themes, every page: 28 before and 28 after (about
   7 MB together). JPEG saved only about a third and blurs the mono text, so PNG stays.
9. **No ledger rows.** No task ran through the spec-task executor, so the PostTaskExec ledger hook never fired and
   `docs/KIRO_LEDGER.md` is unchanged.
