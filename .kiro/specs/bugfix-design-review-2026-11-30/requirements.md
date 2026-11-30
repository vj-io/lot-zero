# Requirements Document

Bugfix spec (bug condition methodology). Stored as `requirements.md` at the user's request rather than `bugfix.md`; see `.config.kiro`. Precedent: `.kiro/specs/bugfix-reaudit-2026-11-30`.

## Introduction

This spec fixes the findings of the design judge's second review of the live web UI on 30 Nov 2026 (`judge-findings.md`) and the orchestrator's reproduction of bugs A–D (`reproduction-base.md`, commit `bd63952`). It covers five bugs (A–E), seven comprehension findings and a list of layout and polish findings. All changes are in the web UI layer. Engine maths, API routes and `packages/*` are not changed; what another owner has to change is listed in `design.md` under "Changes for other owners".

Requirement IDs are `BFD-R1` to `BFD-R8`. Each clause names its BFD requirement and the original requirement it relates to: `UI-R…` (`haunted-map-ui`), `RR-R…` (`recall-radar`), `FAX-R…` (`fax-ingest`), `CHAT-R…` (`chat-intake`), `RA-R…` (`recall-action-pack`), `GC-…` (`ghost-crew-agents`). Clauses use EARS wording: WHEN for event-driven, IF for unwanted conditions, WHERE for optional features, and unconditional SHALL for ubiquitous requirements.

| BFD ID | Finding | Relates to |
|--------|---------|------------|
| BFD-R1 | A. Stale "Exorcised" panel: the Doom Clock store is not keyed to the lot and session, and the files are lost on remount | UI-R4, RR-R3.1, CHAT-R10.6 |
| BFD-R2 | B. One distribution centre, three pound figures: two measures with one label | UI-R3, UI-R5, RA-R8 |
| BFD-R3 | C. A misread BOL number is accepted silently after a fax confirm | FAX-R3, FAX-R2.1, UI-R8 |
| BFD-R4 | D. An unknown lot starts the deadline and shows several errors | UI-R4, UI-R1.2, UI-R5 |
| BFD-R5 | E. Rounding: a DC's pounds differ by 1 lb from the sum of its stores | UI-R3, UI-R5 |
| BFD-R6 | Comprehension 1–4 and 7: plain-language copy, glossary hints, guide strip, radar footer | UI-R1, UI-R3, UI-R6, RR-R4, RA-R8 |
| BFD-R7 | Comprehension 5–6 and links and labels: lot just added, radar order, gap link, honest demo labels, Lights On toggle, copy-button name, 404, chat label | UI-R6.1, UI-R8, RR-R3.1, FAX-R3, CHAT-R10, GC-8 |
| BFD-R8 | Layout and polish: map zoom, padding, refit, edge description, card heights, nested scroll, sticky header (from 1024 px) and its in-page offset, pull-table heading | UI-R2, UI-R8, RA-R8 |

### Design decisions (taken before this spec; kept)

- **D-A** Key the Doom Clock store to the lot code and the session version. When either changes, reset and start a fresh request for the new lot. Keep the export files with the clock state so returning to the same lot and session still shows the downloads; revoke object URLs only when the files are replaced or the clock is reset.
- **D-B** No change to engine maths. Label the two measures honestly ("received here" in the trace table and on the map, "shipped here — pull this" in Who pulls what) with a one-line note on why they can differ.
- **D-C** A hint on the reference-number field. After a fax confirm, a warning in the neutral warning style (never red) when the reference number matches no other shipment record in the trace of the confirmed lot, using the existing trace API with the session. The fax image opens full size.
- **D-D** No clock for a lot that does not exist: the clock starts only once the trace has loaded. One clear not-found state with "Trace TLC-ROM-0412 instead". Scope, pull list and other panels show no errors or Retry buttons for a not-found lot. The doubled "TLC TLC-…" text comes from `packages/trace/src/index.ts:90`; the UI never shows it.
- **D-E** Fixed only if trivial in the UI (an honest rounding note).
- **D-L** Demo-mode labels stay honest and are mapped at display time. `SAMPLE_PROVIDER_LABEL` and `TEMPLATE_LABEL` keep their values.
- **D-T** The Lights On control is a WAI-ARIA toggle button with a fixed accessible name ("Lights On") and `aria-pressed`. The visible text contains the accessible name (WCAG 2.5.3) and shows the state ("Lights On: off" / "Lights On: on").

### Bug conditions

```pascal
FUNCTION isBugCondition_A(clock, lot, sessionVersion)    // the Workspace mounts or its key changes
  RETURN clock.phase <> 'idle' AND clock.key <> (lot, sessionVersion)
      OR (clock.phase = 'frozen' AND the export files are not held with the clock)
END FUNCTION

FUNCTION isBugCondition_B(dc)                            // a DC with receipts and shipments of different size
  RETURN trace table pounds(dc) <> pull table pounds(dc) AND both are labelled only "Pounds"
END FUNCTION

FUNCTION isBugCondition_C(fax)                           // a confirmed fax or scan
  RETURN fax.refDocNumber is not equal to any other reference number on the traced lot's routes
     AND the page shows no warning
END FUNCTION

FUNCTION isBugCondition_D(tlc)
  RETURN no lot or event references tlc AND (the clock is running OR a panel other than the not-found state shows an error or Retry)
END FUNCTION

FUNCTION isBugCondition_E(dc)
  RETURN round(pounds(dc)) <> sum(round(pounds(store)) for stores of dc) AND the page gives no reason
END FUNCTION
```

Fix checking: for every input where `isBugCondition_X` holds, the fixed UI satisfies the clauses 2.x of the same BFD ID. Preservation checking: for inputs where no bug condition holds, the behaviour in the 3.x clauses is unchanged.

### Concrete counterexamples (from `reproduction-base.md`)

- A: `/seance` → Generate FDA export (6 files) → Recall Radar → "Trace matching lots": the panel for TLC-ROM-3284 reads "Exported in 1.59 s … Start a new FDA request", with 0 download links and no Exorcise button.
- B: Reset demo → Upload records → X12 856 sample → add → `/seance`: Northgate DC 1,149 lb in the trace table, 3,429 lb in "Who pulls what".
- C: Faxed cooling record → Confirm without editing → reference number `BOL-CH-22O417` (letter O) is saved, with no warning and no way to open the fax at full size.
- D: `/seance?tlc=TLC-NOPE-9999`: the clock is `running`; the page also says "No lot or event references TLC TLC-NOPE-9999" twice, with "Retry the pull list" and "Retry" buttons.

## Glossary

- **Clock key**: the string `<lot code>|<session version>` the clock state belongs to. The session version is `<session id>:<events>:<lots>:<locations>`, or `none`.
- **Received here**: a location's `quantityLb` from the trace (`TraceLocation.quantityLb`).
- **Shipped here**: a Hold List's `totals.lb` (`/api/export/holds`), which also counts shipments to the site with no receipt.
- **Not-found lot**: a lot code for which `GET /api/trace/{tlc}` answers `NOT_FOUND`.
- **Demo mode**: no model key or vision model is configured; the server uses the bundled sample extraction and templates.

## Requirements

### Bug Analysis

#### Current Behavior (Defect)

1.1 [BFD-R1 · UI-R4] WHEN the user has exported (clock frozen) and then opens another lot or returns after the session changed THEN the Doom Clock panel still reads "Exported in …" for the new lot, because `startClock` is a no-op unless the phase is `idle` and the store is not keyed (`lib/ui/clock.ts`)

1.2 [BFD-R1 · UI-R4] WHEN the Workspace remounts after an export THEN the download cards are gone and the Exorcise button is hidden, because the files are React state of `ExorcisePanel`

1.3 [BFD-R1 · RR-R3.1] WHEN the user follows "Trace matching lots" from Recall Radar, or "See it on the map" from Upload records, after an export THEN the stale frozen panel shows for the opened lot (counterexample A)

1.4 [BFD-R2 · UI-R3, RA-R8] WHEN a DC both received some of its traced lots and was shipped more THEN the trace table and map show the received pounds and Who pulls what shows the shipped pounds, both labelled "Pounds", with no note (counterexample B)

1.5 [BFD-R3 · FAX-R3] WHEN a fax field is a misread such as `BOL-CH-22O417` THEN the reference-number field has no hint, and confirming adds the event with no check against the other records for the lot

1.6 [BFD-R3 · FAX-R3] WHEN the fax image is shown THEN it cannot be opened at full size

1.7 [BFD-R4 · UI-R4] WHEN the workspace opens for a lot that does not exist THEN the Doom Clock starts (`data-phase="running"`), because `startClock()` runs on mount

1.8 [BFD-R4 · UI-R5] WHEN the trace answers `NOT_FOUND` THEN the scope panel and the pull list each show an error with their own Retry button, repeating the engine message with the doubled "TLC TLC-…" text, and the Exorcise panel, Ghost Crew and counts strip still show

1.9 [BFD-R5 · UI-R3] WHEN a DC's pounds and the sum of its stores' pounds differ by 1 lb THEN nothing says that each location's pounds are rounded separately

1.10 [BFD-R6 · UI-R1] WHEN the landing page loads THEN the only text under the heading is the deadline line, so a reader who knows nothing about food safety cannot tell what the product does

1.11 [BFD-R6 · UI-R3] WHEN the workspace loads THEN it has no in-page guide to the next steps (Trace, Exorcise, Add the fax, Radar)

1.12 [BFD-R6 · UI-R3, UI-R6] WHEN terms such as DC, TLC, CTE, KDE, EPCIS 2.0, 997 acknowledgement, X12 856, BOL, "SKU and date-range recall" and "Mass balance outside tolerance" appear THEN none is explained, and the scope text lists product codes ("every CSK, GDK and SRM lot")

1.13 [BFD-R6 · UI-R2] WHEN the map shows a processor with "4,200 lb in · 4,824 lb out" THEN nothing says kits include other ingredients, so out exceeds in without explanation

1.14 [BFD-R6 · RR-R4] WHEN the Radar footer says "openFDA · public FDA data" THEN there is no link to the openFDA terms and no statement that the data does not imply FDA endorsement

1.15 [BFD-R7 · UI-R6.1] WHEN "See it on the map" is followed after adding records THEN it opens `/seance` with the default lot, not the lot just added

1.16 [BFD-R7 · RR-R3.1] WHEN "Trace matching lots" opens a radar match THEN the first candidate lot is the first in the engine's order, even when Patient Zero (TLC-ROM-0412) is among the candidates

1.17 [BFD-R7 · GC-8] WHEN a data gap reads "no cool record … exists" THEN it has no link to where the record can be added

1.18 [BFD-R7 · FAX-R3, GC-2] WHEN demo mode is active THEN the page says "Bundled sample extraction — no vision model configured" and "Narrative and draft written by: template (no model key configured)", which read as "switched off", and the simulated chat says "Read by: batch-card-parser · telegram"; the chat message box keeps its text after sending

1.19 [BFD-R7 · UI-R6.1] WHEN the theme toggle is shown THEN its text is "Lights On" in both states, so the visible text does not show the current state

1.20 [BFD-R7 · UI-R8] WHEN the MCP config copy button is read by a screen reader THEN its accessible name is "Copy mCP config …"

1.21 [BFD-R7 · UI-R8] WHEN a route does not exist THEN Next.js shows its default black 404 page, unthemed

1.22 [BFD-R8 · UI-R2] WHEN a store group is expanded THEN the map zooms out to about 0.3 and its labels are about 4 px high; nodes touch the frame despite the fit padding; the map does not refit when the window is resized

1.23 [BFD-R8 · UI-R8] WHEN a focused map edge is read THEN React Flow's description says that pressing delete removes it, although Delete does nothing

1.24 [BFD-R8 · UI-R8, RA-R8] WHEN the workspace is read THEN the "Affected lots" card is shorter or narrower than its siblings, the trace table, hold list and data gap lists are nested scroll boxes that catch the mouse wheel, the header scrolls away on a long page, and "Who pulls what" is a small caption over a table that repeats the trace table

1.25 [BFD-R8 · UI-R8] WHEN an in-page link is followed (the Guide's "Generate the FDA export" and "Trace a lot", or `#detail-title` on narrow screens) THEN the target scrolls to the top edge of the viewport, under the sticky header, because the header is sticky at every width and nothing offsets in-page targets; at 375 and 768 px the header wraps onto 2–3 rows (157 and 113 px) and would take a large part of the screen

1.26 [BFD-R1 · UI-R4] WHEN the session changes while the export files are being made and the lot stays the same THEN `exorcise()` returns early without resetting `run`, and since the panel is not remounted the Exorcise button stays disabled and "Generating…" stays on screen

1.27 [BFD-R6 · UI-R2] WHEN a processor node, the location detail or the table note shows pounds in and out THEN the note "Kits include other ingredients" shows whether or not pounds out exceed pounds in, although it says "can exceed"

#### Expected Behavior (Correct)

2.1 [BFD-R1 · UI-R4] THE Doom Clock store SHALL hold a key. WHEN the Workspace binds a key that differs from the stored key THEN the store SHALL reset to idle (revoking any held object URLs) and, once the trace for that key has loaded, start a fresh request

2.2 [BFD-R1 · UI-R4] THE store SHALL hold the export files with the clock state. WHEN the Workspace remounts for the same key THEN the download cards SHALL show again and the clock SHALL stay frozen. Object URLs SHALL be revoked only when the files are replaced or the clock is reset

2.3 [BFD-R1 · RR-R3.1, CHAT-R10.6] WHEN the user opens a different lot from Radar or Upload records after an export THEN the clock panel SHALL show a running clock and the Exorcise button for the new lot

2.4 [BFD-R2 · UI-R3, RA-R8] THE trace table, the map nodes of DCs and stores and the location detail SHALL label their pounds "received here". Who pulls what SHALL label its pounds "shipped here — pull this". A one-line note next to both SHALL say that the two can differ because a shipment can have no receiving record. The engine and API values SHALL NOT change

2.5 [BFD-R3 · FAX-R3] THE reference-number field of a fax review SHALL carry a visible hint: "O and 0 are easy to misread — compare with the BOL on the fax"

2.6 [BFD-R3 · FAX-R3] WHEN a fax is confirmed and its reference number matches no other reference number on the routes of the confirmed lot's trace THEN the page SHALL show a warning in the neutral warning style (never the affected red) naming the number and the lot. A matching number SHALL show no warning

2.7 [BFD-R3 · FAX-R3] THE fax image SHALL link to its full-size image, opening in a new tab

2.8 [BFD-R4 · UI-R4] WHEN the trace answers `NOT_FOUND` THEN the clock SHALL NOT start. The page SHALL show one not-found state with "Trace TLC-ROM-0412 instead" (the scenario lot from the server page) and no scope, pull list, Exorcise, counts or Ghost Crew panel, no error text from the engine, and no Retry button for them

2.9 [BFD-R4 · UI-R4] THE clock SHALL start only after the trace for the current key has loaded successfully

2.10 [BFD-R5 · UI-R3] THE trace table SHALL carry a note that each location's pounds are rounded on their own, so a sum of rows can differ by a pound

2.11 [BFD-R6 · UI-R1] THE landing page SHALL show one plain sentence under the heading saying what LOT ZERO does

2.12 [BFD-R6 · UI-R3] THE workspace SHALL show a four-step guide (Trace, Exorcise, Add the fax, Radar) with links to the routes

2.13 [BFD-R6 · UI-R3] THE terms DC, TLC, CTE, KDE, EPCIS 2.0, 997 acknowledgement, X12 856, BOL, SKU and mass balance SHALL be explained by `<abbr title>` or a one-line caption where they appear, and the scope text SHALL name products in plain words, from the lot list, never code letters alone

2.14 [BFD-R6 · UI-R2] A processor node whose pounds are shown as in and out SHALL carry a note that kits include other ingredients

2.15 [BFD-R6 · RR-R4] THE Radar footer SHALL link the openFDA terms (https://open.fda.gov/terms/) and say the data does not imply FDA endorsement

2.16 [BFD-R7 · UI-R6.1] "See it on the map" SHALL open `/seance?tlc=` with the first lot of the records just added

2.17 [BFD-R7 · RR-R3.1] "Trace matching lots" SHALL list Patient Zero (the scenario lot) first when it is among the candidates; the order of the others SHALL stay

2.18 [BFD-R7 · GC-8] THE "no cool record … exists" gap SHALL link to `/seance/intake`

2.19 [BFD-R7 · FAX-R3, GC-2] THE demo-mode labels SHALL be mapped at display time to product language that does not imply a model ran: "Demo mode: bundled sample extraction. Connect a vision model to read your own faxes."; for a Ghost Crew template run, a template wrote the narrative and no model ran. The simulated chat SHALL say in plain words who read the message. The chat message box SHALL clear after sending

2.20 [BFD-R7 · UI-R6.1] THE Lights On control SHALL be a toggle button with the fixed accessible name "Lights On", `aria-pressed`, and a visible state word, so the visible text contains the accessible name

2.21 [BFD-R7 · UI-R8] THE MCP config copy button SHALL be named "Copy MCP config …"; the copy-label casing SHALL keep an acronym's capitals

2.22 [BFD-R7 · UI-R8] THE app SHALL have a themed `not-found.tsx` with a plain message and links back to the workspace and the landing page

2.23 [BFD-R8 · UI-R2] WHEN a store group is expanded THEN the map SHALL keep a zoom of at least 0.55 and let the user pan; the fit SHALL leave real padding between nodes and the frame, and SHALL refit when the map's size changes

2.24 [BFD-R8 · UI-R8] THE map SHALL override React Flow's edge description so it does not mention deleting

2.25 [BFD-R8 · UI-R8, RA-R8] THE cards of one sidebar row SHALL have equal height. The trace table, the pull table and the data gap lists SHALL NOT be nested scroll boxes at desktop width. THE header SHALL stay at the top while the page scrolls. "Who pulls what" SHALL have a real heading and pull-specific columns (location, type, lots, pounds to pull, pull note)

2.26 [BFD-R8 · UI-R8] THE header SHALL be sticky only from 1024 px, where it fits on one row (61 px); below that it scrolls with the page. From 1024 px the document SHALL keep `scroll-padding-top` of at least the header's height, so in-page targets land below it

2.27 [BFD-R1 · UI-R4] WHEN the export result is discarded because the lot or session changed THEN `run` SHALL return to idle, so the Exorcise button is enabled and no "Generating…" text remains

2.28 [BFD-R6 · UI-R2] THE note "Kits include other ingredients" SHALL show on a node, in the location detail and in the table note only where pounds out exceed pounds in (`outExceedsIn`)

#### Unchanged Behavior (Regression Prevention)

3.1 [BFD-R1 · UI-R4] WHEN the same lot and session are shown again THEN the running clock SHALL continue (not restart) and the frozen clock and downloads SHALL stay

3.2 [BFD-R1 · UI-R4] THE clock SHALL still count down from 24:00:00 in `role="timer"`, freeze on export with the measured browser time, and "Start a new FDA request" SHALL still start a new request

3.3 [BFD-R2 · UI-R3] THE pounds in the trace table, on the map and in the pull table SHALL still come from the API responses; `TraceLocation.quantityLb`, `HoldList.totals.lb` and the formatting functions SHALL not change

3.4 [BFD-R3 · FAX-R3] THE fax confirm request, its response and the events it adds SHALL not change; the low-confidence flag SHALL stay; confirming an unedited field SHALL still add it

3.5 [BFD-R4 · UI-R4] WHEN the lot exists THEN the trace, scope, pull list, counts, Exorcise and Ghost Crew panels SHALL behave as today, and an API failure other than `NOT_FOUND` SHALL still show its plain error with Retry

3.6 [BFD-R6 · UI-R6.2] BOTH themes SHALL define every token used and keep AA contrast; new copy SHALL use existing tokens

3.7 [BFD-R7 · FAX-R3, CHAT-R10.3] THE `data-testid` values `fax-provider` and `chat-provider` SHALL stay and shall not be empty; `SAMPLE_PROVIDER_LABEL` and `TEMPLATE_LABEL` SHALL keep their values

3.8 [BFD-R7 · UI-R6.1] THE theme SHALL still switch with the toggle and persist across reload; `getByRole('button', { name: 'Lights On' })` SHALL still find the toggle

3.9 [BFD-R8 · UI-R2] THE store-group toggles and edge hit areas SHALL still render at least 44 px at fit zoom at 1280 px wide and take a real pointer tap; at 375 px there SHALL be no sideways scroll

3.10 [BFD-R8 · UI-R8] THE existing 45 Playwright tests and the whole vitest suite SHALL stay green. No existing assertion is deleted or weakened. The assertions that name a label or URL changed on purpose are listed in `design.md` under "Existing assertions changed on purpose" and are changed to the new value, never removed

3.11 [ALL · UI-R6.3] THE themed term SHALL still appear beside the plain term, and Lights On SHALL still hide the themed copy

3.12 [BFD-R8 · UI-R8] FROM 1024 px THE header SHALL stay at the top of the viewport while the page scrolls (2.25 still holds there)

3.13 [BFD-R6 · UI-R2] WHERE pounds out exceed pounds in THE node and the table note SHALL still show the kits note
