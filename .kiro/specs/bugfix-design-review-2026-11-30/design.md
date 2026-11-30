# Design Review Round 2 Bugfix Design

## Overview

This design fixes the findings in `judge-findings.md` as specified in `requirements.md` (BFD-R1 to BFD-R8) under decisions D-A to D-T. Everything is in the web UI layer: `apps/web/components/**`, `apps/web/app/**` (not `api/` or `kiro/`), `apps/web/app/globals.css`, `apps/web/lib/ui/**`, `apps/web/e2e/**`. No dependency is added, no API response changes, `fixtures/golden/` is untouched.

| BFD ID | Root cause | Fix in one line |
|--------|-----------|-----------------|
| BFD-R1 | `lib/ui/clock.ts` is a module-level store with no key; `startClock` is a no-op unless idle; the export files are `useState` in `ExorcisePanel` | Store holds `key` and `files`; `bindClock(key, loaded)` resets on key change and starts only after the trace loaded; the panel reads files from the store |
| BFD-R2 | Trace `quantityLb` (received) and Hold List `totals.lb` (received plus unreceived shipments) are both captioned "Pounds" | Label "received here" / "shipped here — pull this" plus one note; no maths change |
| BFD-R3 | `ReviewField` has no hint; the confirm handler never checks the reference; the `<img>` is not a link | `hint` prop; `refMatchWarning()` over `getTrace()` after the confirm; image links to itself |
| BFD-R4 | `Workspace` calls `startClock()` on mount; every panel handles `NOT_FOUND` as its own error | Start only when the trace loaded; `notFound` renders one state and hides the dependent panels |
| BFD-R5 | Pounds are rounded per location by the engine | One-line note under the trace table (UI only; the numbers are the API's) |
| BFD-R6 | Missing plain-language copy | Landing sentence, `Guide` strip, `Abbr`, scope wording from the lot list, node note, radar footer |
| BFD-R7 | Links and labels hard-wired | `lib/ui/labels.ts` display mapping, `lotToOpen()`, `orderCandidates()`, toggle with state word, `copyLabel()`, `not-found.tsx` |
| BFD-R8 | Fit options and grid classes | `fitView` min zoom when expanded, store-size refit, `ariaLabelConfig`, `items-stretch`, no max-height boxes, sticky header, real pull heading |

## Glossary

- **Clock key**: `<lot code>|<session version>`, the string a clock state belongs to (R1).
- **Received here / shipped here**: `TraceLocation.quantityLb` and `HoldList.totals.lb` (R2).
- **Not-found lot**: `GET /api/trace/{tlc}` answers `NOT_FOUND` (R4).
- **Demo mode**: no model key or vision model; the server uses the bundled sample extraction and templates (R7).
- **F / F'**: the UI before and after the fix.

## Bug Details

The bug conditions `isBugCondition_A` to `isBugCondition_E` are defined in `requirements.md`. In short: A, a clock or its files that belong to another lot or session; B, two pound measures with one label; C, a fax reference number that no other record shows, with no warning; D, a lot that does not exist with a running clock or several error panels; E, a 1 lb rounding difference with no explanation. The comprehension, link, label and layout findings (BFD-R6 to BFD-R8) are missing or wrong presentation, listed clause by clause under 1.10 to 1.24.

## Expected Behavior

For every input where a bug condition of `requirements.md` holds, F' satisfies the 2.x clauses: the clock follows lot and session (2.1–2.3), the two pound measures are labelled (2.4), a misread BOL is flagged (2.5–2.7), a missing lot gets one state and no clock (2.8–2.9), and the comprehension, link, label and layout clauses 2.10–2.25 hold. For other inputs F'(X) = F(X) (3.1–3.11).

## Hypothesized Root Cause

See the table under Overview and the per-finding paragraphs below; each root cause was confirmed by a failing test on the unfixed build (`exploration-results.md`), except one correction: the map padding was not a CSS problem but `fitViewOptions.padding: 0.08`, which @xyflow/react v13 reads as pixels.

## Correctness Properties

### Property 1: Clock identity

**Validates: Requirements 2.1, 2.3, 2.9, 3.1**

For any sequence of `bindClock(key, loaded)` calls, the clock is running or frozen only for the last bound key, and only after `loaded` was true for it (`clock.test.ts`).

### Property 2: Files follow the clock

**Validates: Requirements 2.2, 3.1**

Object URLs are revoked exactly when the files are replaced, the key changes or the clock is reset.

### Property 3: No clock without a lot

**Validates: Requirements 2.8, 2.9**

When the trace answers `NOT_FOUND`, no element with `role="timer"` is rendered.

### Property 4: Warn only on no match

**Validates: Requirements 2.6, 3.4**

`refMatchWarning` is null whenever another event's reference on a route of the lot equals the number (case and spaces ignored), and non-null otherwise (`refcheck.test.ts`).

### Property 5: Labels are display-only

**Validates: Requirements 2.19, 3.7**

`providerLabel` and `crewModelLabel` map exactly the two server strings and return anything else unchanged; the server constants are not edited.

## Fix Implementation


### BFD-R1 (A) clock

`startClock` returns early unless `state.phase === 'idle'`; `ExorcisePanel key={tlc}` remounts per lot but the module store survives, so a new lot inherits the frozen state, and the files live in the panel's `useState`.

New store API in `lib/ui/clock.ts` (pure functions on module state, testable in node):

- `ClockState` gains `key: string | null` and `files: unknown[]` (typed as the `ClockFile` interface: `{ file: ExportFile; url: string }`).
- `bindClock(key, loaded)`: if `state.key !== key`, call `reset(key)` (stop timer, revoke every held URL, set IDLE with the new key); then if `loaded && phase === 'idle'` start the timer. Returns nothing; a no-op when nothing changes, so a remount for the same key keeps running or frozen state (3.1).
- `setClockFiles(files)`: replaces files (revokes the previous URLs first).
- `resetClock()` revokes URLs and returns to IDLE with `key: null`, so the next `bindClock` restarts (used by Reset demo and "Start a new FDA request").
- `startClock()` and `freezeClock()` keep their signatures.
- `ExorcisePanel` reads `clock.files`; no `useEffect` revocation (the store owns it).
- `Workspace` computes `clockKey = ${tlc}|${sessionKey}` and runs `useEffect(() => bindClock(clockKey, trace.status === 'ok'), [clockKey, trace.status])`.

Preservation: the same key re-binds as a no-op; `freezeClock` still keeps measured elapsed time.

### BFD-R2 (B) two measures

`AffectedTable` header "Pounds" becomes "Pounds received here"; map nodes of type DC and store show `poundsLabel(n)` ("1,149 lb received here"); the detail text says "received here". `PullTable` gets a heading "Who pulls what" with the sub-line "Shipped here — pull this", the column "Pounds to pull", and the note: "Received here counts what each location recorded as received. Shipped here also counts shipments with no receiving record, so it can be larger. Pull the larger figure." Values come from the same props as before.

### BFD-R3 (C) misread BOL

`ReviewField` gets an optional `hint`, rendered under the input and added to `aria-describedby`. The fax card passes `hint` for `refDocNumber`. After a successful confirm and `appendDelta`, the card calls `getTrace(lot, getSession())` and `refMatchWarning({ reference, lot, trace, ownEventIds })` (`lib/ui/refcheck.ts`, pure):

1. normalise the reference (trim, upper case); empty → no warning;
2. collect `refDocNumber` of every `edge.provenance` entry on edges whose `affectedTlcs` include the lot, excluding events in `ownEventIds` (the events this confirm just added);
3. no entry equal → warning text.

Limit: the API returns at most 5 provenance events per edge (`MapEdge.provenance.max(5)`). On a route with more than five records the number could be present but not returned, and the warning would be a false alarm. The wording therefore says "No other record of {lot} shows the reference number …; compare it with the fax", not "wrong". The warning uses `mark-warn`, never `mark-affected`. If the trace call fails, no warning is shown (the confirm already succeeded).

The image is wrapped in `<a href={previewUrl} target="_blank" rel="noopener noreferrer">` with the text "Open the fax image full size".

### BFD-R4 (D) unknown lot

`Workspace`: remove `startClock()` on mount (R1 binds it after load). When `notFound`, render a single `NotFound` panel (message, the picker stays, "Trace {scenario} instead") and omit `ExorcisePanel`, `CountsStrip`, `ScopeMeter`, `PullTable`, `GhostCrewPanel`, `AffectedLots`, `DataGaps`, `NodeDetail`. `traceStatus` keeps its `NOT_FOUND` branch but the text never prints the engine message, so the doubled "TLC TLC-…" cannot reach the page. Non-`NOT_FOUND` failures keep today's panels (3.5).

### BFD-R5 (E) rounding

Not rounding maths: the engine rounds each location. The trace table caption gets: "Pounds are rounded for each location, so rows can differ from a total by 1 lb." Status: partly fixed (explained, not changed).

### BFD-R6 comprehension

- `app/page.tsx`: one `<p>` under the h1.
- `components/seance/Guide.tsx`: ordered list "1 Trace … 2 Exorcise … 3 Add the fax … 4 Radar" with links `#clock-title`, `/seance/intake`, `/seance/radar`.
- `Marks.tsx`: `Abbr` renders `<abbr title>` from a glossary map in `lib/ui/glossary.ts`; applied to type labels, "Lot code (TLC)", "Mass balance", "SKU and date-range recall", the 997 and X12 856 captions, EPCIS and CTE/KDE in the gap labels.
- `ScopeBars`: the SKU codes from `scope.skus` are mapped to product names through `/api/lots` (`LotSummary.sku` → `productName`); if no name is found the code stays with the word "code". Passed from Workspace as `skuNames`.
- Processor node, location detail and table note: "Kits include other ingredients" only where `outExceedsIn` (pounds out above pounds in).
- Radar footer: link and sentence.

### BFD-R7 links and labels

- `Added` takes `openTlc`; the link is `/seance?tlc=${encodeURIComponent(openTlc)}`. `lotToOpen(events)` (`lib/ui/session.ts` neighbour, `lib/ui/links.ts`) returns the first lot of the first event.
- `orderCandidates(tlcs, first)` in `lib/ui/links.ts` moves `first` to the front when present; the Radar page passes `SCENARIO_TLC` from `@lotzero/seed` as a prop.
- `GapGroups`: a message that matches `/no cool record/` gets a link "Add the cooling record" to `/seance/intake`.
- `lib/ui/labels.ts`: `providerLabel(raw)` and `crewModelLabel(raw)` map the server strings (exact literals, checked by a unit test against `SAMPLE_PROVIDER_LABEL` and `TEMPLATE_LABEL`); unknown strings pass through. Chat: "Read by: the built-in batch-card reader (a fixed parser, not a model) · simulated chat message". `setText('')` after a send.
- `LightsToggle`: `aria-label="Lights On"` (fixed name) and `aria-pressed`. The state word is generated CSS content after the label (`.lights-state::after { content: ": " attr(data-state) }`), so the DOM text is exactly "Lights On". Text in the button, even in an `aria-hidden` span, makes axe `label-content-name-mismatch` (serious) fail, because the visible text would be longer than the name.
- `CopyBlock`: `copyLabel(label)` lowercases the first letter only when the second letter is not upper case.
- `app/not-found.tsx`: themed, plain.

### BFD-R8 layout and polish

- `SupplyMap`: `fitView({ padding: '4%', minZoom })` (a plain number is read as pixels by @xyflow/react v13, which is why the old `0.08` left nodes flush) where `minZoom` is 0.6 when a store group is expanded (`expandedCount > 0` prop from Workspace), else 0.2; the fit key includes the wrapper's size from a `ResizeObserver`, so a resize refits; `ariaLabelConfig` overrides `node.a11yDescription.default`, `node.a11yDescription.keyboardDisabled` and `edge.a11yDescription.default`.
- `Workspace`: sidebar `md:items-start` becomes `md:items-stretch`; `lg:flex` column children stretch to equal width.
- `AffectedTable` and `PullTable`: `md:max-h-*` removed (overflow-x only). `GapGroups`: `max-h-48` removed.
- `SiteHeader`: `bg-bg lg:sticky lg:top-0 lg:z-40`. Measured header heights: 157 px at 375, 113 px at 768 (nav wraps), 61 px from 1024. Sticky only where it is one row; `html { scroll-padding-top: 5rem }` from 1024 px keeps in-page targets (Guide links) below it. Below 1024 px the header scrolls away, so no offset is needed (`scrollIntoView` of `#detail-title` is unaffected).
- `PullTable`: `h2` heading (`#pull-title`), the table labelled by it, columns Location, Type, Lots, Quantity to pull, Pounds to pull, and the pull note.

### Findings made while fixing

- `Intake.tsx` rendered the file-size alert (`note`) with an empty body; it now prints the message.
- Switching to another lot resets the clock and drops the previous lot's files (D-A). Files stay across Intake, Radar and About.
- The "does another record show this BOL?" check reads at most 5 records per route (`MapEdge.provenance.max(5)`); see R3 above.
- Detail panel lists (`max-h-72` store list, `max-h-80` shipments out) are still small scroll boxes: the finding named the trace table, hold list and gaps only.

## Changes for other owners

| File | Change | Why |
|------|--------|-----|
| `packages/trace/src/index.ts:90` | Message `No lot or event references TLC ${tlc}` → `No lot or event references ${tlc}` | The lot code already starts with `TLC-`, so "TLC TLC-NOPE-9999" doubles the word. The UI no longer prints this message for not-found lots, but the API, MCP server and Ghost Crew do |
| `packages/ingest/src/fax.ts:68` (`SAMPLE_PROVIDER_LABEL`) | None required; the UI maps it. A server-side wording change would also fix API consumers and the MCP tools | Optional |
| `apps/web/lib/crew/model.ts` `TEMPLATE_LABEL` | None required; asserted literally by `app/api/crew/investigate/route.test.ts` | Mapped at display time |
| `apps/web/app/kiro/page.tsx` | None required: the casing fix is in `CopyBlock`. If the page passes a label with a different leading acronym it is correct as is | — |
| README | "Chips on every edge" wording: chips show on hover and focus (docs worker already assigned) | judge finding |

## Existing assertions changed on purpose

| Test | Old | New | Reason |
|------|-----|-----|--------|
| `e2e/flow-b.spec.ts` after the CSV link | `toHaveURL(/\/seance$/)`; counts equal `apiCounts(request, undefined, session)` for the scenario lot | URL is `/seance?tlc=<first lot of the CSV rows>`; counts equal `apiCounts(request, thatTlc, session)`; the "locations and stores grew" and "gap closed" assertions then run on `/seance` after `page.goto('/seance')` (the "New ·" badge assertions stay before it) | BFD-R7 2.16 |
| `e2e/chat-intake.spec.ts` "See it on the map" | `toHaveURL(/\/seance$/)` | `toHaveURL(/\/seance\?tlc=TLC-/)` | BFD-R7 2.16 |
| `e2e/theme.spec.ts` | `getByRole('button', { name: 'Lights On' })` | unchanged (still found by the fixed name); the state word is asserted in `design-review.spec.ts` | BFD-R7 2.20 |

## Testing strategy

Bug-condition tests are written first and run against the unfixed build (`exploration-results.md`). Playwright covers A–D, links and labels, layout; vitest covers the clock store, `refMatchWarning`, `orderCandidates`, `lotToOpen`, `copyLabel`, `providerLabel`, `crewModelLabel`. Then the fix, rebuild and full run.

## Review round 3

- Sticky header and offset: BFD-R8 above. Export panel: in the discard branch `exorcise()` sets `run` idle (the panel is not remounted when only the session changes, because `key={tlc}`). Kits note: `outExceedsIn` in `lib/ui/format.ts`.
