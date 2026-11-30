# Requirements Document

## Introduction

This feature restyles the LOT ZERO web UI (`apps/web`) to the chosen style "Stitched Lab": the structure of the brag-styles `ops-desk`, Apple HIG as the quality bar, and one Frankenstein signature, the suture. It is a restyle, not a library swap. Behaviour, data, copy facts and the API do not change. Only look, layout and label order change.

The visual target is `reference/mocks/a-stitched.html` and `reference/shots/a-hero-dark.png`, `a-work-dark.png`, `a-hero-light.png`, `a-work-light.png`. The source of truth for values is `reference/RESTYLE-SPEC.md`. The mock-ups show only the landing page and the workspace. Every other page takes the same tokens, type, panels, buttons, headers and chips.

Pages in scope: `/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about`, the 404 page (`app/not-found.tsx`) and the site header on every page. Both themes (Haunted and Lights On) and the widths 1440, 1280, 768 and 375 px are in scope.

The requirements also fix two findings from a judge review: the Ghost Crew demo-mode line sits about 1,400 px below the drafts it describes, and the Exorcise status packs three timings into one paragraph.

## Glossary

- **Web_App**: The Next.js application in `apps/web`.
- **Theme**: One of two token sets. **Haunted** is the dark night-lab theme (default). **Lights On** is the light theme with plain wording only. The theme is set by `data-theme` on the root element (`haunted` or `lights`).
- **Token**: A CSS custom property defined in `apps/web/app/globals.css` (for example `--bg`, `--danger`) and exposed to Tailwind through `@theme`.
- **Themed_Term**: A Halloween word shown beside a plain term (Possession, Exorcise, Doom Clock, Séance). Hidden in Lights On.
- **Plain_Term**: The ordinary product word (Lot trace, Generate FDA export, FDA 24-hour deadline, Start the demo).
- **Two_Line_Label**: A button label with the Plain_Term on the first line and the Themed_Term on a second line at 13 px.
- **Suture**: A stitched path (a solid 2 px line with a dashed overlay on the same path) that marks affected flow or links a record to a lot.
- **Stitch_Overlay**: The dashed overlay path: same path as its line, `stroke-width: 10`, `stroke-dasharray: 2 11`.
- **Toe_Tag**: The paper tag on the landing page that carries `TLC-ROM-0412 · Romaine, whole head · ◉ Patient Zero`.
- **Answer_Sentence**: The single sentence above the map on `/seance` that states the trace result.
- **Spread**: The animation on `/seance` that marks affected edges and nodes tier by tier.
- **Step_Counter**: The one shared integer (`usePossession`) that drives the Spread.
- **Affected**: A lot, location or edge that the trace engine reached. Shown in `--danger` plus an icon plus the word.
- **Hairline**: A 1 px border in `--hairline`, used for dividers only.
- **Control_Border**: A 1 px border in `--control`, used for inputs, secondary buttons and "not reached" lines.
- **Primary_Button**: A filled button in `--accent` with text in `--on-accent`.
- **Fold**: The bottom edge of the viewport. At 1440x900 it is y = 900 px with the page scrolled to the top.
- **Ghost_Crew**: The agent panel on `/seance` that writes a narrative and drafts (`GhostCrewPanel`).
- **Demo_Mode_Line**: The Ghost_Crew text "Demo mode: a template wrote the narrative and the draft. No model ran. Connect a model key to have one write them."
- **Export_Status**: The text in the Exorcise panel (`ExorcisePanel`) after the six export files have been generated.
- **Chip**: A small bordered label in 12 px mono (source tags, status chips, data-gap chips).
- **Lights_Toggle**: The Lights On control in the site header (`LightsToggle`).
- **Axe**: The accessibility engine run by `apps/web/e2e/a11y.spec.ts`.

## Requirements

### Requirement VR-R1: Colour tokens

**User Story:** As a QA manager, I want a calm, high-contrast palette in both themes, so that I can read records quickly under time pressure.

#### Acceptance Criteria

1. VR-R1.1: THE Web_App SHALL keep every Token name that `apps/web/app/globals.css` defines today and change only the Token values.
2. VR-R1.2: WHILE Theme is Haunted, THE Web_App SHALL define `--bg #0F1513`, `--surface #161E1B`, `--surface-2 #1D2723`, `--hairline #2B3833`, `--control #6F8279`, `--text #E8EEE9`, `--text-muted #A3B3AB`, `--uncertain #93A39B`, `--danger #FF5A4F`, `--ok #7CFFB2`, `--accent #C9BBFF`, `--on-accent #17102E`, `--paper #ECE9E0` and `--ink #1B1D1A`.
3. VR-R1.3: WHILE Theme is Lights On, THE Web_App SHALL define `--bg #F7F8F5`, `--surface #FFFFFF`, `--surface-2 #EEF1EC`, `--hairline #D5DBD5`, `--control #7B867F`, `--text #17201C`, `--text-muted #4C5953`, `--uncertain #5F6B65`, `--danger #B42318`, `--ok #0B7A4B`, `--accent #5A3FD6`, `--on-accent #FFFFFF`, `--paper #FFFFFF` and `--ink #17201C`.
4. VR-R1.4: WHILE Theme is Lights On, THE Web_App SHALL draw the underline of an affected lot code on a record card in `#B42318`.
5. VR-R1.5: THE Web_App SHALL remove the `--brass-dark` and `--brass-light` Tokens.
6. VR-R1.6: THE Web_App SHALL render text in `--danger` only for Affected items.
7. VR-R1.7: THE Web_App SHALL use only Tokens for colour in components, with no hard-coded colour values outside `globals.css`.
8. VR-R1.8: THE Web_App SHALL reset Tailwind's default colour, radius and shadow namespaces as it does today, so that no colour outside the Tokens can render.

### Requirement VR-R2: Contrast and non-text contrast

**User Story:** As a user with low vision, I want every text and control to meet WCAG AA, so that the interface stays readable in both themes.

#### Acceptance Criteria

1. VR-R2.1: THE Web_App SHALL give every text and background pair a contrast ratio of at least 4.5:1 in both Themes for text under 24 px, and at least 3:1 for text of 24 px or more.
2. VR-R2.2: THE Web_App SHALL give every Control_Border, focus outline and state-bearing graphic (map "not reached" line, scope SKU bar, ring-and-dot mark) a contrast ratio of at least 3:1 against the adjacent surface in both Themes.
3. VR-R2.3: THE Web_App SHALL give `--on-accent` text on `--accent` a contrast ratio of at least 6.7:1 in both Themes.
4. VR-R2.4: THE Web_App SHALL give `--uncertain` text on `--bg`, `--surface` and `--surface-2` a contrast ratio of at least 4.5:1 in both Themes.
5. VR-R2.5: WHEN `pnpm test:e2e` runs `a11y.spec.ts`, THE Web_App SHALL report 0 Axe violations of impact serious or critical on `/`, `/seance`, `/seance/intake`, `/seance/radar`, `/kiro`, `/about` and the 404 page, in Haunted and in Lights On.
6. VR-R2.6: WHEN the contrast of each Token pair is computed with the WCAG 2.x relative-luminance formula, THE Web_App SHALL meet the ratios in VR-R2.1 to VR-R2.4 for all pairs the stylesheet uses.

### Requirement VR-R3: Typography

**User Story:** As a user who reads lot codes all day, I want a legible face that keeps `0` and `O` apart, so that I never mistype a code.

#### Acceptance Criteria

1. VR-R3.1: THE Web_App SHALL load `Atkinson_Hyperlegible_Next` at weights 400, 700 and 800 and `Atkinson_Hyperlegible_Mono` at weights 400 and 600 through `next/font/google` in `app/layout.tsx`.
2. VR-R3.2: THE Web_App SHALL stop loading `Bodoni_Moda`, `IBM_Plex_Sans` and `IBM_Plex_Mono`.
3. VR-R3.3: THE Web_App SHALL set `--font-sans` to Atkinson Hyperlegible Next and `--font-mono` to Atkinson Hyperlegible Mono, and SHALL map `--font-display` to the sans face so that the `.display` class keeps working.
4. VR-R3.4: THE Web_App SHALL use this type scale in px: landing headline 64 with line-height 1.03, weight 800 and letter-spacing -0.015em; page title 30 with line-height 1.1 and weight 800; panel title 17 with weight 700; Answer_Sentence 19 with its numbers at 21 in mono weight 600; body 16 with line-height 1.5; secondary text 13 to 14; clock 50 in mono weight 600; scope percentage 36 in mono weight 600; table text 14; map node name 14 with weight 700; map node detail 13.
5. VR-R3.5: THE Web_App SHALL render lot codes, quantities, times and counts in the mono face with `font-variant-numeric: tabular-nums`.
6. VR-R3.6: WHEN the viewport is narrower than 768 px, THE Web_App SHALL scale the landing headline down so that no word overflows the viewport width.
7. VR-R3.7: THE Web_App SHALL keep lot codes as selectable text.

### Requirement VR-R4: Spacing, corners, borders and surfaces

**User Story:** As a user, I want flat, orderly panels, so that the page reads as an instrument and not as decoration.

#### Acceptance Criteria

1. VR-R4.1: THE Web_App SHALL space layout on a 4 px grid with a page gutter of 32 px at 1024 px and wider, panel padding of 14 px vertical and 20 px horizontal, and panel gaps of 14 to 20 px.
2. VR-R4.2: THE Web_App SHALL use a corner radius of 6 px for controls, 10 px for panels and 4 px for records and Chips.
3. VR-R4.3: THE Web_App SHALL draw panel and table borders as 1 px Hairlines.
4. VR-R4.4: THE Web_App SHALL render no box-shadow, text-shadow, backdrop-filter or blur on any element, except an inset underline that marks an affected lot code on a record card.
5. VR-R4.5: THE Web_App SHALL render the page background as a flat `--bg` with no radial lamp gradient.
6. VR-R4.6: WHILE Theme is Lights On, THE Web_App SHALL outline the Toe_Tag with a 1 px `--control` border.

### Requirement VR-R5: Haunted shows only through four devices

**User Story:** As a buyer, I want the Halloween styling to carry meaning and be removable, so that the product still reads as serious software.

#### Acceptance Criteria

1. VR-R5.1: THE Web_App SHALL show the Halloween theme only through the Suture, the Toe_Tag, the night-lab palette and Themed_Term subtitles.
2. VR-R5.2: THE Web_App SHALL render no visible plate labels, no double rules and no brass gradient, while keeping the class names `.brass`, `.plate-label`, `.double-rule` and `.display` defined and restyled to plain styles so that existing selectors do not break.
3. VR-R5.3: WHILE Theme is Lights On, THE Web_App SHALL hide every Themed_Term and SHALL keep Suture and stitch marks visible, because they encode affected flow.
4. VR-R5.4: WHILE Theme is Lights On, THE Web_App SHALL remove the fax scan-line texture from `.evidence-fax`.
5. VR-R5.5: WHEN Theme changes between Haunted and Lights On, THE Web_App SHALL keep every element's position unchanged, with a tolerance of 1 px, at 1440, 1280, 768 and 375 px.
6. VR-R5.6: IF a page is in an error or empty state, THEN THE Web_App SHALL show plain wording with no Themed_Term.
7. VR-R5.7: THE Web_App SHALL keep the layout box of every Themed_Term and plate label that is hidden or removed visually, so that no element changes size or position between Themes, or SHALL build the layout so that no box depends on that text.

### Requirement VR-R6: Buttons and focus

**User Story:** As a keyboard and touch user, I want one obvious primary action per panel and large, clearly focused targets.

#### Acceptance Criteria

1. VR-R6.1: THE Web_App SHALL show at most one Primary_Button inside any one panel and at most one in any one page header.
2. VR-R6.2: THE Web_App SHALL render every interactive target at least 44 px high and 44 px wide, including sort buttons, table-row buttons, map controls, tabs and header links.
3. VR-R6.3: THE Web_App SHALL render a Primary_Button label as a Two_Line_Label when the action has a Themed_Term: "Generate FDA export" over "Exorcise", "Start the demo" over "Start the Séance", and "Trace this lot" over "Possess".
4. VR-R6.4: THE Web_App SHALL render the second line of a Two_Line_Label at 13 px.
5. VR-R6.5: WHILE Theme is Lights On, THE Web_App SHALL hide the second line of every Two_Line_Label.
6. VR-R6.6: THE Web_App SHALL keep the accessible name of a button with a Two_Line_Label equal to the Plain_Term plus the Themed_Term while Theme is Haunted, and equal to the Plain_Term while Theme is Lights On.
7. VR-R6.7: THE Web_App SHALL render a secondary button as a transparent button with a 1 px `--control` border and `--text` text.
8. VR-R6.8: THE Web_App SHALL render a keyboard focus indicator of a 2 px `--accent` outline with a 2 px offset on every focusable element, with no focus indicator hidden by `overflow: hidden` on an ancestor.
9. VR-R6.9: WHILE `prefers-reduced-motion: reduce` is set, THE Web_App SHALL apply no transition to buttons.

### Requirement VR-R7: Page headers

**User Story:** As a first-time visitor, I want the plain title first, so that I know what each page does before I meet the themed word.

#### Acceptance Criteria

1. VR-R7.1: THE Web_App SHALL render each page `h1` with the Plain_Term first and the Themed_Term after it as a quiet subtitle in `--text-muted`, for example "Lot trace" then "Possession" on `/seance`.
2. VR-R7.2: THE Web_App SHALL render each panel heading with the Plain_Term first and the Themed_Term after it, for example "FDA 24-hour deadline" then "Doom Clock".
3. VR-R7.3: WHILE Theme is Lights On, THE Web_App SHALL render the page `h1` and panel headings with the Plain_Term only.
4. VR-R7.4: THE Web_App SHALL expose exactly one `h1` on each page.
5. VR-R7.5: WHEN a Plain_Term and a Themed_Term swap order, THE Web_App SHALL keep the heading text content of the form "Plain · Themed" or "Plain" so that selectors can match the Plain_Term as a prefix.
6. VR-R7.6: THE Web_App SHALL update every e2e and unit test whose selector or accessible name depended on `Possess`, `Exorcise`, `Doom Clock`, `plate-label` or `brass`, so that the tests match the new order.

### Requirement VR-R8: Site header and Lights On toggle

**User Story:** As a user, I want an unambiguous Lights On switch, so that I can tell at a glance which theme is active.

#### Acceptance Criteria

1. VR-R8.1: THE Web_App SHALL render the site header on every page as one 64 px row with the brand, the navigation links and the Lights_Toggle, with a bottom Hairline.
2. VR-R8.2: THE Web_App SHALL mark the navigation link of the current page with `aria-current="page"` and a `--surface-2` background with weight 700.
3. VR-R8.3: THE Lights_Toggle SHALL keep the accessible name "Lights On" and SHALL expose its state with `aria-pressed`.
4. VR-R8.4: THE Lights_Toggle SHALL draw a switch graphic of a track and a knob beside the label, with the knob at the left and unfilled while off, and at the right and filled while on.
5. VR-R8.5: THE Lights_Toggle SHALL keep the visible label text equal to "Lights On" and SHALL carry no visible state text that contradicts its accessible name.
6. VR-R8.6: WHEN the visitor activates the Lights_Toggle, THE Web_App SHALL switch Theme, update `aria-pressed`, move the knob and persist the choice as it does today.
7. VR-R8.7: WHILE the viewport is narrower than 1024 px, THE Web_App SHALL let the header wrap onto several rows without horizontal page overflow.

### Requirement VR-R9: Landing page hero

**User Story:** As a first-time visitor, I want to see at once what LOT ZERO does, so that I click "Start the demo".

#### Acceptance Criteria

1. VR-R9.1: THE Web_App SHALL render the landing page with the headline at the left and a board of three record cards at the right at 1280 px and wider, and SHALL stack them in one column below 1024 px.
2. VR-R9.2: THE Web_App SHALL render the three record cards as an X12 856 advance ship notice text, a fax cooling record with its fields, and a chat batch card, on `--paper` with `--ink` text.
3. VR-R9.3: THE Web_App SHALL underline each lot code on the three cards with a red underline (`--danger` in Haunted, `#B42318` in Lights On).
4. VR-R9.4: THE Web_App SHALL draw three Sutures from the three cards into the Toe_Tag, each with its Stitch_Overlay.
5. VR-R9.5: THE Web_App SHALL render the Toe_Tag with the text `TLC-ROM-0412`, `Romaine, whole head` and `◉ Patient Zero`.
6. VR-R9.6: THE Web_App SHALL render the caption "Synthetic sample records" under the board.
7. VR-R9.7: THE Web_App SHALL show one Primary_Button labelled "Start the demo" over "Start the Séance", and a link "How it works and where the numbers come from".
8. VR-R9.8: THE Web_App SHALL show the disclaimer "Demonstration software with synthetic data. Not legal or regulatory advice." on the landing page.
9. VR-R9.9: WHEN the landing page loads and motion is allowed, THE Web_App SHALL draw the three Sutures into the Toe_Tag as the signature moment, ending with the Toe_Tag appearing as a cut of 100 ms or less.
10. VR-R9.10: WHILE `prefers-reduced-motion: reduce` is set, THE Web_App SHALL show the Sutures and the Toe_Tag in their final state at once.
11. VR-R9.11: THE Web_App SHALL take every text on the cards from the same sample records the page uses today, with no new facts.

### Requirement VR-R10: Workspace header and Answer_Sentence

**User Story:** As a food-safety manager, I want one sentence that says how far the lot reached, so that I do not have to read four counters.

#### Acceptance Criteria

1. VR-R10.1: THE Web_App SHALL render, on `/seance` above the map, the Answer_Sentence of the form "Reached N locations and M of T stores through D DCs. L affected lots. P at stores in lot-level scope." where P is formatted like "2,544 lb".
2. VR-R10.2: THE Web_App SHALL compute N, M, T, D, L and P from the trace, network and scope API responses that `/seance` already loads, with no number typed into the source.
3. VR-R10.3: THE Web_App SHALL keep `data-testid` values `count-lots`, `count-locations`, `count-stores` and `count-pounds` on the elements that hold L, N, M and P, and each such element SHALL contain only the number text it contains today (for example `count-pounds` contains "2,544 lb").
4. VR-R10.4: WHILE the trace or scope response has not loaded, THE Web_App SHALL show "…" in place of each unloaded number.
5. VR-R10.5: IF the trace or the scope request fails, THEN THE Web_App SHALL show "—" for trace-derived numbers and "unavailable" for the pounds figure, as it does today.
6. VR-R10.6: WHEN the visitor selects another lot, THE Web_App SHALL update the Answer_Sentence to the new lot's numbers within the time the trace response arrives.
7. VR-R10.7: THE Web_App SHALL render the page title block with the `h1`, then the root lot code in mono and its product name, and the lot picker at the right on a single row at 1280 px and wider.

### Requirement VR-R11: Workspace layout

**User Story:** As a user at a 1440x900 screen, I want the map, clock, scope and table head in view without scrolling, so that I see the answer first.

#### Acceptance Criteria

1. VR-R11.1: WHILE the viewport is 1440x900 and `/seance` has loaded the default trace with the page scrolled to the top, THE Web_App SHALL show the map, the clock with its export button, the scope meter and the table header row inside the viewport above the Fold.
2. VR-R11.2: THE Web_App SHALL place, at 1280 px and wider, the header and Answer_Sentence first, then the map in the left column at about two thirds of the width, and a right column with the clock panel (clock and export button) above the scope meter.
3. VR-R11.3: THE Web_App SHALL place the guide cards below the table.
4. VR-R11.4: THE Web_App SHALL keep every panel and control that exists on `/seance` today, moved but not removed.
5. VR-R11.5: WHILE the viewport is narrower than 1024 px, THE Web_App SHALL stack the panels in one column, with the clock first.
6. VR-R11.6: WHILE the viewport is narrower than 768 px, THE Web_App SHALL keep the table-first order with the map behind a tab, and SHALL keep the tab buttons at 44 px or more in height.
7. VR-R11.7: THE Web_App SHALL cause no horizontal overflow of the document at 1440, 1280, 768 and 375 px.

### Requirement VR-R12: Table twin

**User Story:** As a keyboard user, I want the table to carry the same data as the map, so that I can work without the graph.

#### Acceptance Criteria

1. VR-R12.1: THE Web_App SHALL render the affected-locations table with a sticky header row of 44 px height on `--surface-2`.
2. VR-R12.2: THE Web_App SHALL render each column sort control as a button of at least 44 px by 44 px.
3. VR-R12.3: THE Web_App SHALL right-align numeric columns and render them in mono with tabular figures.
4. VR-R12.4: THE Web_App SHALL render row borders as 1 px Hairlines and table text at 14 px.
5. VR-R12.5: THE Web_App SHALL keep the table reachable and sortable by keyboard, with `aria-sort` on the sorted column.
6. VR-R12.6: THE Web_App SHALL render the Affected status in a table row with the ring-and-dot icon and the word "Affected" in `--danger`.
7. VR-R12.7: WHEN the table is wider than its panel, THE Web_App SHALL scroll the table inside the panel and not the page.

### Requirement VR-R13: Supply map

**User Story:** As a user, I want affected flow to read at a glance and without colour, so that I can trust the map.

#### Acceptance Criteria

1. VR-R13.1: THE Web_App SHALL fill map nodes with `--surface-2`.
2. VR-R13.2: THE Web_App SHALL render an Affected node with a 1.5 px `--danger` border, a ring-and-dot mark and the word "Affected".
3. VR-R13.3: THE Web_App SHALL render the Patient Zero node with a 2.5 px border.
4. VR-R13.4: THE Web_App SHALL render a node that the trace did not reach with the text "Not reached" in `--text-muted`.
5. VR-R13.5: THE Web_App SHALL render an Affected edge as a 2 px `--danger` line with a Stitch_Overlay on the same path.
6. VR-R13.6: THE Web_App SHALL render an edge that the trace did not reach as a 1.5 px `--control` line.
7. VR-R13.7: THE Web_App SHALL render a store group node with the text "n affected / total", for example "13 affected / 24".
8. VR-R13.8: THE Web_App SHALL render node names at 14 px weight 700 and node detail at 13 px.
9. VR-R13.9: THE Web_App SHALL arrange columns left to right as farm, cooler, processor, DC, store.
10. VR-R13.10: THE Web_App SHALL keep React Flow style overrides outside CSS layers, so that they still win over the React Flow stylesheet.
11. VR-R13.11: THE Web_App SHALL render a legend that names the Affected edge style and the Not reached edge style.
12. VR-R13.12: WHILE the Spread runs, THE Web_App SHALL render the Possession spreading status line with the Plain_Term first (for example "Tracing, tier k of n") and the Themed_Term "Possession spreading" after it as a quiet subtitle, and WHILE Theme is Lights On THE Web_App SHALL render the Plain_Term only.

### Requirement VR-R14: Spread motion

**User Story:** As a user, I want the spread to show direction of flow, so that I see how the lot moved.

#### Acceptance Criteria

1. VR-R14.1: WHEN a trace loads and motion is allowed, THE Web_App SHALL draw the Stitch_Overlay of the Affected edges tier by tier at about 400 ms per tier, edges of a tier first and then the nodes of that tier.
2. VR-R14.2: THE Web_App SHALL drive every Spread step from the single Step_Counter, with no per-element CSS animation delay used to order the steps.
3. VR-R14.3: THE Web_App SHALL render an edge as visible for step k only when Step_Counter is at least k, even when React Flow mounts the edge after its nodes.
4. VR-R14.4: THE Web_App SHALL render every other appearance (node, chip, status text) as a cut of 100 ms or less.
5. VR-R14.5: WHILE `prefers-reduced-motion: reduce` is set, THE Web_App SHALL show the final Spread state at once and SHALL show the tier counter as a step count.
6. VR-R14.6: WHEN the Step_Counter passes the last tier, THE Web_App SHALL stop all Spread animation.

### Requirement VR-R15: Clock, scope meter and chips

**User Story:** As a user under deadline, I want a plain clock and an honest scope comparison.

#### Acceptance Criteria

1. VR-R15.1: THE Web_App SHALL render the clock in mono at 50 px weight 600 in `--text`.
2. VR-R15.2: WHILE the clock is idle, THE Web_App SHALL render the clock in `--text-muted`.
3. VR-R15.3: THE Web_App SHALL never render the clock in `--danger`.
4. VR-R15.4: THE Web_App SHALL render the scope meter with the SKU and date-range bar filled `--control`, the lot-level bar filled `--danger`, and each bar labelled with its pounds above the bar.
5. VR-R15.5: THE Web_App SHALL render the scope percentage in mono at 36 px weight 600.
6. VR-R15.6: THE Web_App SHALL render status Chips and data-gap Chips in mono at 12 px with a 1 px Hairline border and a 4 px radius.
7. VR-R15.7: THE Web_App SHALL render a "Check" Chip and a low-confidence Chip with a dashed `--uncertain` border and `--uncertain` text, and never in `--danger`.
8. VR-R15.8: THE Web_App SHALL keep the scope meter pounds, percentage and SKU text unchanged from the API data.

### Requirement VR-R16: Exorcise status timings

**User Story:** As a user reading the export result, I want each timing on its own labelled line, so that I can tell them apart.

#### Acceptance Criteria

1. VR-R16.1: WHEN the six export files have been generated, THE Web_App SHALL render the headline ("Six files generated in …" with the server time) in an element with `data-testid="export-headline"`.
2. VR-R16.2: WHEN the six export files have been generated, THE Web_App SHALL render each of these timings on its own line with its own visible label: the server generation time of the slowest file, the time since the FDA request arrived, and the time from the visitor's click to the last file.
3. VR-R16.3: WHERE the server did not report its generation time, THE Web_App SHALL render the line "The server did not report its generation time." in place of the server-time line.
4. VR-R16.4: WHERE the click-to-last-file time is not available, THE Web_App SHALL omit that line.
5. VR-R16.5: THE Web_App SHALL render each timing value in mono with tabular figures.
6. VR-R16.6: THE Web_App SHALL keep the values, units and rounding of each timing the same as today.
7. VR-R16.7: WHILE Theme is Lights On, THE Web_App SHALL render the headline without the "Exorcised ·" prefix.

### Requirement VR-R17: Ghost Crew demo-mode line placement

**User Story:** As a reader of the Ghost Crew drafts, I want the demo-mode notice next to the drafts, so that I know a template wrote them.

#### Acceptance Criteria

1. VR-R17.1: WHEN the Ghost_Crew run finishes with a template (no model), THE Web_App SHALL render the Demo_Mode_Line directly above the narrative and drafts it describes, within the same panel and with no other panel between them.
2. VR-R17.2: WHEN the Ghost_Crew run finishes, THE Web_App SHALL render the Demo_Mode_Line within 200 px vertically of the first draft at 1440x900.
3. VR-R17.3: THE Web_App SHALL keep the text of the Demo_Mode_Line unchanged.
4. VR-R17.4: WHEN a model wrote the narrative, THE Web_App SHALL render the "Narrative and draft written by" line in the same position as the Demo_Mode_Line.
5. VR-R17.5: THE Web_App SHALL keep the text "no model ran" matched by `design-review.spec.ts` inside the Ghost_Crew region.

### Requirement VR-R18: Other pages

**User Story:** As a user, I want every page to look like the same product, so that nothing feels left over.

#### Acceptance Criteria

1. VR-R18.1: THE Web_App SHALL render `/seance/intake`, `/seance/radar`, `/kiro`, `/about` and the 404 page with the Tokens, type scale, panels, buttons, headers and Chips of VR-R1 to VR-R8.
2. VR-R18.2: THE Web_App SHALL render each of those pages with the Plain_Term title first and the Themed_Term as a quiet subtitle, per VR-R7.
3. VR-R18.3: THE Web_App SHALL render review fields on `/seance/intake` with a `--control` border, a dashed `--uncertain` border for low-confidence fields, and no `--danger` colour on them.
4. VR-R18.4: THE Web_App SHALL render fax and X12 evidence on `/seance/intake` as `--paper` cards with mono text.
5. VR-R18.5: THE Web_App SHALL render the radar screen on `/seance/radar` with the same panel, Chip and table styles as `/seance`.
6. VR-R18.6: THE Web_App SHALL render the 404 page with a plain heading, a one-sentence explanation and a link to `/`.
7. VR-R18.7: THE Web_App SHALL show the disclaimer on the export screens as it does today.

### Requirement VR-R19: Responsive behaviour

**User Story:** As a user on a laptop, tablet or phone, I want the same pages to fit the screen.

#### Acceptance Criteria

1. VR-R19.1: THE Web_App SHALL cause no horizontal document overflow (`document.documentElement.scrollWidth` at most the viewport width) on any page in scope at 1440, 1280, 768 and 375 px, in both Themes.
2. VR-R19.2: WHEN `/kiro` is loaded at 375 px, THE Web_App SHALL keep every descendant of `main` within the content box of `main`, so that the spill check in `apps/web/e2e/kiro.spec.ts` returns an empty list.
3. VR-R19.3: THE Web_App SHALL keep the gutter at 16 px at widths below 768 px.
4. VR-R19.4: WHILE the viewport is narrower than 1024 px, THE Web_App SHALL render the landing board below the headline and scale the Sutures with it.
5. VR-R19.5: THE Web_App SHALL keep all text at 200% browser zoom without loss of content or function at 1280 px.

### Requirement VR-R20: Behaviour and data preserved

**User Story:** As a maintainer, I want the restyle to change nothing but the look, so that existing tests and facts stay valid.

#### Acceptance Criteria

1. VR-R20.1: THE Web_App SHALL keep every API route, request shape and response shape unchanged.
2. VR-R20.2: THE Web_App SHALL keep every number shown in the UI computed at runtime from data, with no demo outcome hard-coded.
3. VR-R20.3: THE Web_App SHALL keep all existing `data-testid` values and accessible names that VR-R7 and VR-R16 do not explicitly change.
4. VR-R20.4: THE Web_App SHALL keep the disclaimer text "Demonstration software with synthetic data. Not legal or regulatory advice." unchanged.
5. VR-R20.5: WHEN `pnpm test`, `pnpm test:pbt` and `pnpm test:e2e` run after the restyle, THE Web_App SHALL pass every test that passed before it, except tests updated under VR-R7.6.
6. VR-R20.6: THE Web_App SHALL keep `.kiro/steering/haunted-ux.md` consistent with the new Tokens, type and rules, with the Tokens table and type rule replaced, rule 3 reading "plain term first, themed term as subtitle", rule 2 adding "affected links carry suture ticks", and new rules "one filled primary per panel" and "a one-sentence answer above the map".

## Non-goals

- No change to behaviour, data, copy facts or the API.
- No change to the trace engine, parsers, exporters or seed data.
- No new pages, features or routes.
- No component-library swap; the Tailwind `@theme` token names stay.
- No code, tests or fixtures are written in this spec session; this document only defines the target.
- No edits to `reference/`, to `fixtures/golden/` or to other specs.
- The film and video work named in `RESTYLE-SPEC.md` is out of scope.
