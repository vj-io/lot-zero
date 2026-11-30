# Exploration and verification results (2026-11-30)

Scratch output for every run is in `/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/w-ui/kiro-18/` (`pw-1-unfixed.txt`, `pw-base-unfixed.txt`, `vitest-unfixed.txt`, `measure-unfixed.json`, then the fixed runs `pw-6-full.txt`, `vitest-full.txt`).

## Task 1: bug condition tests on the unfixed build

Method: `pnpm --filter @lotzero/web build` of the unfixed code (commit `bd63952` plus this spec's tests only), served with `next start -p 3453`, then `playwright test e2e/design-review.spec.ts` (Chromium, 1280 × 900). Result: **33 failed, 5 passed** of 38 (one test, "the clock never starts for a lot that does not exist", was added afterwards and failed too when the file was run again; see the table). The 5 that passed are preservation controls (listed under task 2). Each failure below is for the root cause in `design.md`, not for a locator or timing reason.

| Test (`design-review.spec.ts`) | Observed on the unfixed build | Root cause |
|---|---|---|
| BFD-R1 / UI-R4: after an export, picking another lot / opening one from Radar | timer `data-phase` is `frozen` ("Exported in …") for the new lot, 0 download links | `startClock` no-op unless idle; store not keyed |
| BFD-R1 / UI-R4: returning to the same lot | `getByRole('list', { name: 'Export files' })` not found: the files are gone | files in `ExorcisePanel` state |
| BFD-R1 / UI-R4: records added after an export, then "See it on the map" | timer `frozen`, expected `running` | same |
| BFD-R2 / UI-R3: labels | no column header "Pounds received here"; no "Shipped here — pull this", no `pounds-note` | both measures labelled "Pounds" |
| BFD-R2 / UI-R3: DC map node | no node text "lb received here" | same |
| BFD-R5 / UI-R3: rounding | `rounding-note` not found | no note |
| BFD-R3 / FAX-R3: hint | reference field has no accessible description with the O/0 hint (value is `BOL-CH-22O417`) | no hint |
| BFD-R3 / FAX-R3: full-size link | no link named "full size" | `<img>` not a link |
| BFD-R3 / FAX-R3: warning | after "Confirm fields and add" the `ref-warning` element never appears | no check |
| BFD-R4 / UI-R4: not found | `trace-not-found` missing; in the separate clock test the `role="timer"` exists with `data-phase="running"` | `startClock()` on mount; each panel handles `NOT_FOUND` itself |
| BFD-R6 / UI-R1: landing sentence | `hero-lede` not found | none |
| BFD-R6 / UI-R3: guide | `navigation "Next steps"` has 0 list items | none |
| BFD-R6 / UI-R3: jargon | no `abbr[title]` in main | none |
| BFD-R6 / UI-R2: processor note | node with "lb in" has no "Kits include other ingredients" | none |
| BFD-R6 / RR-R4: radar footer | no link "openFDA terms" | none |
| BFD-R7 / UI-R6.1: "See it on the map" | href is `/seance`, expected `/seance?tlc=TLC-…` | link hard-wired |
| BFD-R7 / RR-R3.1: Radar order | first candidate `TLC-ROM-3284`, expected `TLC-ROM-0412` | engine order |
| BFD-R7 / GC-8: gap link | the "no cool record" item has no link | none |
| BFD-R7 / FAX-R3: provider label | "Bundled sample extraction — no vision model configured" | raw server string shown |
| BFD-R7 / CHAT-R10: chat label and box | review text contains `batch-card-parser` and `telegram` | raw provider and channel shown |
| BFD-R7 / GC-2: template label | "template (no model key configured)" shown | raw server string |
| BFD-R7 / UI-R6.1: Lights On | text `Lights On`, expected the state shown (`::after` content `none`) | no state shown |
| BFD-R7 / UI-R8: copy name | zero buttons named `^Copy MCP config` (the name is "Copy mCP config …") | `charAt(0).toLowerCase()` |
| BFD-R7 / UI-R8: 404 | no heading "This page does not exist" (default Next.js 404) | no `not-found.tsx` |
| BFD-R8 / UI-R2: expand a group | zoom 0.2969, expected ≥ 0.55 | fit with no minimum |
| BFD-R8 / UI-R2: padding | left margin 0 px, expected ≥ 16 | `padding: 0.08` is read as pixels by @xyflow v13 |
| BFD-R8 / UI-R2: refit | zoom stays 0.7495 after the window goes 1280 → 1060 | no refit on frame size |
| BFD-R8 / UI-R8: edge description | `.react-flow` text contains "Press delete to remove it" (node and edge descriptions) | React Flow defaults |
| BFD-R8 / UI-R8: card width | widths differ by 6 px (389 vs 395) | `md:items-start` kept in the `lg:flex` column |
| BFD-R8 / UI-R8: card height at 900 px | 233 px apart (266 vs 499) | `items-start` |
| BFD-R8 / UI-R8: nested scroll | trace table `max-height: 560px` | `md:max-h-[560px]` |
| BFD-R8 / UI-R8: header | header top at −1222 px after scrolling 1500 px | not sticky |
| BFD-R8 / RA-R8: pull heading | no heading level 2 "Who pulls what" | caption only |

Vitest on the unfixed code (`vitest-unfixed.txt`): `clock.test.ts` (5 tests, `bindClock is not a function`), `links.test.ts`, `refcheck.test.ts`, `labels.test.ts` (modules missing) and the `copyLabel` test (`copyLabel is not a function`) fail; the existing tests pass.

Measurements on the unfixed build (`measure-unfixed.json`): fit zoom 0.7495 collapsed and 0.2969 with a group open; node margins left 0, right 0.3 px; header top −1442 px after scrolling 1500 px of a 2,342 px page; sidebar card widths 395 / 395 / 389 / 395 and heights 253 / 117 / 266 / 499; trace table max-height 560 px.

## Task 2: preservation on the unfixed build

The existing 45 Playwright tests, run alone (`--grep-invert "BFD-"`): **45 passed** (`pw-base-unfixed.txt`). Preservation controls in `design-review.spec.ts` that pass on the unfixed build, as they must: the running clock keeps counting after leaving and returning to the same lot; a non-`NOT_FOUND` failure of the scope service still shows Retry; no sideways scroll at 375 px; "Trace TLC-ROM-0412 instead" traces the scenario lot; a reference number that another record shows gives no warning (a control for the warning test; it passes trivially before the fix).

## Task 3: after the fix

- Build, `next start -p 3453`, full Playwright suite (45 existing + 40 new): **84 passed, 1 failed** in the first complete run after the last code change. The failure was `a11y.spec.ts` "positive control: the scan reports an injected low-contrast line", which injects a node into `<main>` of `/about` straight after `goto` and passed 5 of 5 when repeated alone (`pw-7`): a race with hydration in a page this work did not change. The final full run is recorded under task 4.
- `pnpm typecheck`: exit 0. `pnpm lint`: exit 0. `pnpm test`: 98 files, 792 tests passed.
- Both themes: axe (wcag2a, 2aa, 21a, 21aa, 22aa) reports no serious or critical violation on the not-found workspace, the themed 404, the fax result with its warning, and the workspace with the guide (4 tests, `pw-8`), besides the existing axe tests.

## Notes and deviations

1. **Lights On state word.** The first version put the state in the button text and in an `aria-hidden` span. axe `label-content-name-mismatch` (serious) still counts that text. The state word is now generated CSS content (`.lights-state::after`) on a button whose name is the fixed `aria-label="Lights On"`; the DOM text is exactly "Lights On".
2. **Radar order and the stale clock.** With Patient Zero listed first, "Trace matching lots" opens the lot that was just exported, so by decision D-A the downloads are still there. The test therefore switches to another candidate lot to see a fresh request.
3. **Switching lots drops the files of the previous lot.** D-A resets when the lot changes. Files are kept across Intake, Radar and About, not across a lot change.
4. **Found while reading `Intake.tsx`:** the alert for an over-size or empty file (`note`) had an empty body, so the message never showed. It now prints `{note}`.
5. **Node description.** React Flow also says "arrow keys to move the node … press delete to remove it" for nodes; both keys (`default` and `keyboardDisabled`) are overridden.
6. **Fit padding.** `fitViewOptions.padding: 0.08` was read as 0.08 px by @xyflow/react v13 (that is why nodes were flush with the frame). It is now `'4%'`.

## Review round 3 (tasks 5–8)

Tests written first and run on the build of the code before the round-3 fixes (`pw-r3a-current.txt`, `pw-r3b-current.txt`, `vitest` on `format.test.ts`): **6 failed, 1 passed**.

| Test | Observed on the current code | Root cause |
|---|---|---|
| BFD-R8 / UI-R8: Guide link "Generate the FDA export" | clock heading top 0 px, header bottom 61 px (under the header) | no `scroll-padding-top` |
| BFD-R8 / UI-R8: Guide link to the lot field | field top −28 px, expected ≥ 60 | same |
| BFD-R8 / UI-R8: 375 px and 768 px | header `position: sticky`; header heights measured 157 px (375) and 113 px (768) | sticky at every width |
| BFD-R1 / UI-R4: session changes mid-export | "Generating the CSV…" stays on screen, button not enabled | early return left `run` busy |
| BFD-R6 / UI-R2: out not above in (trace and network responses routed with in and out swapped) | `.react-flow` text still contains "Kits include other ingredients" | note shown whenever both figures exist |
| `outExceedsIn` (vitest) | `outExceedsIn is not a function` | no predicate |

Passed on the current code, as a preservation test must: with unmodified data the node and the table note show the kits note (out above in).

Two findings while fixing: (a) my first session-change test wrote an id that is not `sess_` + UUID, so the session did not parse and nothing changed; the test now uses `crypto.randomUUID()`. (b) The Guide link `#lot-input` targets the input, leaving its label under the header; it now targets the search form (`#lot-form`).

After the fix (`pw-r3d-full.txt`, `vitest-r3.txt`, `typecheck-r3.txt`, `lint-r3.txt`): `pnpm typecheck` exit 0; `pnpm lint` exit 0; `pnpm test` 98 files, 793 tests passed; Playwright against port 3453: **96 passed** (45 existing + 51 in `design-review.spec.ts`, which includes the 7 new tests and the 4 axe tests). An earlier run of the same suite had one failure, the Guide-to-lot-field test above (the label sat under the header); fixed by item (b).
