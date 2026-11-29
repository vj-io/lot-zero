# Brief — worker `ui`: the LOT ZERO web experience

Read `docs/build/CONTRACT.md` first (binding, including the "Route contracts" table you consume). Specs:
`.kiro/specs/haunted-map-ui/*` (UI-1 … UI-14), `.kiro/steering/haunted-ux.md`, `PRD.md` §6–7,
`docs/build/DEVPOST_RULES.md` (Design and Presentation are 40% of the score; judges may judge from the video
and screenshots alone — every screen must look finished). Load these skills before you start and follow
them: `example-skills:frontend-design`, `example-skills:webapp-testing` together with `webapp-testing-extras`,
and `brag-scaled:apple-design` as the review lens for your self-review pass.

You own `apps/web/app/**` (except `app/api/**`), `apps/web/components/**`, `apps/web/lib/ui/**`,
`apps/web/public/**`, `apps/web/e2e/**`, `apps/web/playwright.config.ts`. You are the **only** worker that runs
`next dev` (port 3412; run it in the background, reuse it if already up, stop it before you report). APIs are
being built in parallel by other workers; code against the contract types in `@lotzero/core` and the route
table, and wire each screen to the real route as soon as it responds (poll with curl). If a route is still
missing when you finish a screen, keep the screen and list it in your report — never fake data in the UI.

## Visual system — chosen: "Visual Investigation" + copperplate accents

The product's core idea is that **independent sources meet at one moment on one clock**: X12, fax, CSV and chat
records converge on Patient Zero under a 24-hour regulatory deadline. The interface is a forensic investigation
desk inside a plague-doctor's laboratory — restrained, cold, exact; never cartoon.

Tokens (CSS variables on `:root[data-theme="haunted"]` and `:root[data-theme="lights"]`; Tailwind v4 `@theme`
maps them; reset Tailwind's default colour/radius/shadow namespaces with `--color-*: initial;` etc. so no
ad-hoc `bg-blue-500` can render; **never hardcode a colour in a component**):

| Token | Haunted | Lights On | Meaning |
|---|---|---|---|
| `--bg` | `#0B0A10` | `#FFFFFF` | page |
| `--surface` | `#15131C` | `#F5F5F4` | panels |
| `--surface-2` | `#1C1A24` | `#ECEBE9` | raised panel, table header |
| `--hairline` | `#2E2C38` | `#D6D3D1` | frames, rules |
| `--text` | `#E8E2D0` (bone) | `#1C1917` | body |
| `--text-muted` | measure ≥ 4.5:1 on `--bg` and `--surface` | measure | secondary |
| `--ok` | `#7CFFB2` (ectoplasm) | `#047857` | healthy flow |
| `--danger` | `#FF3B3B` (possession) | `#B91C1C` | affected — the only "pointing" colour |
| `--accent` | `#B08D57` (brass) | `#1D4ED8` | controls, focus |
| `--uncertain` | grey for dashed/inferred marks | measure | low confidence, orphan, data gap |
| `--paper` / `--ink` | `#E4E0D4` / `#1D1D1B` | `#FAFAF9` / `#1C1917` | evidence cards (typeset fax / X12 / CSV) |

Measure every text/background pair you use in both themes (WCAG AA 4.5:1 body, 3:1 large and UI marks);
where a base hue fails as text, add a separate `-ink` text variant and use the base only for strokes and large
type. Metallic brass headings use a dark–light–dark gradient and must still pass contrast.

Type via `next/font/google` (self-hosted at build, `display: swap`): **Bodoni Moda** (display: roman capitals,
wide tracking — the engraved-plate voice), **IBM Plex Sans** (body), **IBM Plex Mono** (TLCs, quantities,
times, source tags; TLCs always selectable). 8-point spacing grid; 44 px minimum touch targets; visible focus
rings in `--accent`.

The grammar to apply (translate it to interaction, not decoration):
1. **Red only points.** Affected nodes and edges are `--danger` *and* carry an icon and the word "Affected"
   (never colour alone). Upstream/back-side lots and places are "Source candidate" with a dashed brass mark.
2. **One clock, read in the picture.** The Doom Clock is a large mono readout, part of the layout, not a widget:
   idle → running `23:59:41` countdown from 24:00:00 → frozen with "Exorcised in ⟨measured⟩" beneath
   (client-measured from FDA request to export completion) plus the server's `X-Generation-Ms`.
3. **Sources meet.** The landing hero shows three plain evidence cards (a wall of X12 text, a skewed fax card,
   a chat batch-card message — drawn with CSS/SVG and the real sample contents from `samples/`, never a
   stock image or third-party logo) whose red sync lines converge on one lot code, `TLC-ROM-0412`.
4. **Uncertainty is drawn.** Dashed outlines + "≈"/"inferred" for orphan lots, data gaps and fax fields below
   0.8 confidence. Known vs unknown kept apart (a "Data gaps" list beside the affected list).
5. **Source tags.** A small mono chip `X12 · ASN-HC-20261126-07`, `FAX · 0.71`, `CSV · row 4` on edges (on hover
   and focus), in detail panels and table rows (UI-R2.5).
6. **Motion.** Things cut in (≤100 ms opacity), nothing bounces or slides. Only drawn things progress: edges
   stroke along their direction of flow, a circle draws clockwise around each affected node, highlights wipe.
   Spread: ~400 ms per tier, edges first then nodes. Every element's resting CSS is its final state and all
   keyframes live inside `@media (prefers-reduced-motion: no-preference)`; with reduced motion the spread is
   an instant state change with a step counter (UI-R2.4).
7. **Copperplate accents (haunted theme only):** hairline double rules, small roman-numeral plate labels
   ("PLATE I · THE CHAIN"). Lights On removes textures, flicker and themed copy; layout stays identical.
8. **Plain term beside themed term:** "Possess · Trace this lot", "Exorcise · Generate FDA export",
   "Séance Intake · Upload records", "Doom Clock · FDA 24-hour deadline". Lights On shows plain terms only.
   Empty and error states are plain, no jokes.

## Milestone 1 — shell, landing, workspace (UI-1 … UI-11, UI-14)

- `ThemeProvider`/`LightsToggle`: `data-theme` on `<html>`, choice in localStorage (try/catch) + cookie, an
  inline head script so there is no flash; persists.
- `lib/ui/session.ts`: client session store (`SessionData` in localStorage key `lotzero.session.v1`, id
  `sess_<crypto.randomUUID()>`, purge after 24 h, append `SessionDelta` de-duplicated by id/tlc, reset,
  subscribe). `lib/ui/api.ts`: typed fetch wrappers that validate responses with the core Zod schemas and use
  POST-with-session when the session has rows, GET otherwise.
- `/` landing: one line ("The FDA just called. You have 24 hours."), one primary action **"Start the Séance"**
  (plain: "Start the demo"), the three evidence cards, disclaimer "Demonstration software with synthetic data.
  Not legal or regulatory advice.", a link to About. First contentful paint < 3 s: static, map code not loaded.
- `/seance` workspace (desktop: map 2/3, sidebar 1/3, clock top-right; < 768 px: table first, map behind a tab):
  scenario lot `TLC-ROM-0412` preselected (or `?tlc=`), FDA request starts the clock when the séance starts,
  trace fetched and the possession spread plays; `LotPicker` (search by TLC or product over the network's
  lots — you can list lots from the trace/network responses; if you need a lot-list route, report it);
  `SupplyMap` with `@xyflow/react` and a custom `tieredLayout` (farm → cooler → processor → DC → store; stores
  collapsed into one `StoreGroupNode` per DC showing "n affected / total", expandable), `LocationNode`,
  `FlowEdge` (provenance chips), node detail panel (lots, pounds, events' source formats with confidence);
  `AffectedTable` twin (sortable, keyboard-navigable, same data); counts strip (affected lots, locations,
  stores, pounds — all from the API); mass-balance flags and data gaps (from `TraceResult.massBalance` and the
  locations/lots with `isOrphan`); `ExorciseButton` (calls CSV, XLSX and EPCIS exports in parallel, reads the
  X- headers, freezes the clock, shows three download cards with row/event counts and generation ms — no
  surprise auto-downloads); `ScopeMeter` (two bars + percentage + screen-reader sentence, from `/api/scope`);
  `ResetDemo`; loading, empty, not-found and error states (UI-R7).
- `/about`: how it works (the Frankenstein of formats → one EPCIS graph → trace → FDA sheet), the honest
  statistics with sources and years (CDC 2011 estimates: 48 million ill, 128,000 hospitalised, 3,000 deaths a
  year in the US; FSMA 204 / 21 CFR Part 1 Subpart S, 24-hour records rule, compliance date moved to 20 Jul
  2028; the 2010 FMI/GMA/GS1 US study's ~$10M average direct recall cost — labelled as dated), what is
  synthetic, the Kiro features this repo uses (specs, steering, hooks, custom agents, MCP server `lotzero-mcp`,
  property-based tests) **without numbers you have not measured**, and the disclaimer.
- Responsive pass at 375 / 768 / 1280; keyboard-only pass with visible focus (UI-R8).

## Milestone 2 — intake and radar (consume the ingest and radar routes)

- Copy `samples/asn_856_synthetic.edi`, `samples/receiving_log_synthetic.csv` and (once the ingest worker has
  rendered it) `samples/fax_coa_synthetic.png` into `apps/web/public/samples/` so judges can use "Try the sample"
  buttons without downloading anything.
- `/seance/intake` ("Séance Intake · Upload records"): drop zone + sample buttons for X12, CSV and fax; X12 →
  events + warnings summary; CSV → mapping table (a select per header, required fields blocked and named,
  preview of the first rows with per-row errors, confirm); fax → review form with the source image beside it,
  confidence chips, fields below 0.8 flagged (dashed `--danger`, "Check this field"), edit, confirm or discard;
  the provider label shown verbatim (e.g. "Bundled sample extraction — no vision model configured"). Every
  confirmed delta is appended to the session; then "See it on the map" → `/seance`, where edges new since the
  last visit are marked "New · X12/FAX/CSV" and the possession re-runs over the merged graph.
- `/seance/radar` ("Recall Radar"): source badge (live / cached / sample) with fetch time and "openFDA · public
  FDA data"; possible matches first (score, matched field, wording "possible match"), other reports collapsed,
  the sample section separately labelled "Sample data"; "Trace matching lots" → `/seance?tlc=<lot>` with the
  candidate lots as switchable chips (RR-R3.1); plain error with retry on 502.

## Milestone 3 — Playwright (UI-12, FAX-9, RR-8)

`apps/web/playwright.config.ts` + `apps/web/e2e/`: run against a production build on port 3413
(`next build` then `next start -p 3413` as the webServer — the only time you run `next build`), reporter `line`,
`--output` under your scratch dir, Chromium only (Playwright 1.64.1 with its Chromium is installed). Tests:
flow A (land → Start → spread → Exorcise → assert a download and that displayed counts equal the API response)
in normal, keyboard-only, reduced-motion and 375 px runs; theme toggle persists across reload; axe scan
(`@axe-core/playwright`) on every route in both themes with zero serious/critical violations; flow B (856 +
fax with one corrected field + CSV → new nodes/edges on the map and higher affected counts); flow C (radar
sample match → trace). Use bounded waits on the event under test, never `networkidle`; settle animations
before screenshots.

## Self-review before reporting

Take screenshots of every route in both themes at 1280 and 375 (keep them under your scratch dir) and review
them with the apple-design lens (hierarchy, clarity, spacing, alignment, touch targets, contrast) and the PRD's
"costume is not a wall" rule; fix what you find. Run `pnpm --filter @lotzero/web typecheck`, `pnpm --filter
@lotzero/web lint` and the Playwright suite; tick UI-1 … UI-14, FAX-9, RR-6 … RR-8 that are done. Report per
the contract with the exact test commands and counts, the screenshot paths, contrast measurements, and every
route you needed but did not find.
