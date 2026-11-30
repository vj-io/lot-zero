# Implementation Plan

Bugfix plan for the design judge's findings of 2026-11-30 (`judge-findings.md`, `reproduction-base.md`). Requirements: `requirements.md` (used in place of `bugfix.md`). Design: `design.md`.

Constraints that apply to every task:

- Write only in the owned paths: `apps/web/components/**`, `apps/web/app/**` except `app/api/**` and `app/kiro/**`, `apps/web/app/not-found.tsx`, `apps/web/app/globals.css`, `apps/web/lib/ui/**`, `apps/web/lib/crew/**` (labels only), `apps/web/e2e/**`, this spec folder. Anything else goes under "Changes for other owners" in `design.md`.
- Never edit `fixtures/golden/` and never work around the hook that blocks it. No new dependencies. No git commit, push or deploy.
- Never delete or weaken an existing assertion. Assertions that name a label or URL changed on purpose are listed in `design.md` and changed to the new value.
- Red means affected only; 44 px targets; both themes define every token used; `prefers-reduced-motion` respected; plain term beside themed term; empty and error states plain; numbers come from the API.
- Test names carry the BFD ID and the original ID, e.g. `BFD-R1 / UI-R4: …`.
- Port 3453 only. After any code change: rebuild (`pnpm --filter @lotzero/web build`), restart the server, then run Playwright. Stop every server started.
- Every task is required. None is optional.

- [x] 1. Write bug condition exploration tests (BEFORE the fix) (BFD-R1 … BFD-R8 · UI-R2, UI-R4, UI-R6.1, UI-R8, RR-R3.1, FAX-R3, CHAT-R10, GC-8)
  - **Property 1: Bug Condition** - A–D, the link and label findings and the layout findings reproduce on the unfixed build
  - **CRITICAL**: These tests MUST FAIL on the unfixed code. If a test passes, it does not reproduce the bug: fix the test, not the code
  - Playwright `apps/web/e2e/design-review.spec.ts`: BFD-R1 (export, open another lot from Radar, clock running with Exorcise and no stale frozen text; returning to the same lot keeps the downloads), BFD-R2 (labels "received here" and "shipped here — pull this" with the note), BFD-R3 (hint on the reference field; warning after confirming the sample fax; full-size image link), BFD-R4 (`/seance?tlc=TLC-NOPE-9999`: no running timer, one not-found state with "Trace TLC-ROM-0412 instead", no Retry buttons, no "TLC TLC-"), BFD-R6 (landing sentence, guide strip, radar footer link), BFD-R7 ("See it on the map" opens the lot just added; Radar order; gap link; demo labels; Lights On toggle state; MCP copy name; themed 404; chat box cleared), BFD-R8 (min zoom with an expanded group, padding, refit on resize, edge description, equal card width and row height, no nested scroll box, sticky header, pull-table heading)
  - Vitest: `lib/ui/clock.test.ts` (key change resets; same key keeps; files kept and revoked on replace and reset), `lib/ui/links.test.ts` (`orderCandidates`, `lotToOpen`), `lib/ui/refcheck.test.ts`, `lib/ui/labels.test.ts`, `lib/ui/format.test.ts` additions (`copyLabel`)
  - Build the unfixed code, serve on 3453, run: `LZ_E2E_BASE_URL=http://localhost:3453 pnpm --filter @lotzero/web exec playwright test e2e/design-review.spec.ts --output <scratch>/pw-1`; run the vitest files
  - Record each observed failure in `exploration-results.md`
  - _Requirements: 1.1–1.24 · BFD-R1 … BFD-R8_

- [x] 2. Write preservation checks (BEFORE the fix) (BFD-R1, BFD-R4, BFD-R7, BFD-R8 · UI-R4, UI-R6.1, UI-R2, UI-R8)
  - **Property 2: Preservation** - existing behaviour outside the bug conditions
  - Run the existing 45 Playwright tests and the whole vitest suite on the unfixed build; record the result in `exploration-results.md`
  - Tests added in `design-review.spec.ts` that must PASS on unfixed code: same lot re-bound keeps running clock (no restart), theme toggle still found by name "Lights On" and persists, a not-found `API` failure other than NOT_FOUND still shows Retry (route-mocked 500 for scope), 375 px has no sideways scroll
  - _Requirements: 3.1–3.11_

- [x] 3. Fix the findings (BFD-R1 … BFD-R8 · UI-R2, UI-R3, UI-R4, UI-R6, UI-R8, RR-R3.1, RR-R4, FAX-R3, CHAT-R10, GC-8, RA-R8)

  - [x] 3.1 Key the Doom Clock to lot and session and keep the files with it (BFD-R1 · UI-R4, RR-R3.1)
    - `lib/ui/clock.ts`: `key`, `files`, `bindClock`, `setClockFiles`, URL revocation; `ExorcisePanel` reads files from the store; `Workspace` binds `${tlc}|${sessionKey}` after the trace loaded; remove `startClock()` on mount
    - _Requirements: 2.1, 2.2, 2.3, 2.9, 3.1, 3.2 · BFD-R1 · UI-R4_

  - [x] 3.2 Label the two pound measures (BFD-R2, BFD-R5 · UI-R3, RA-R8)
    - Table header, map node label, detail text, pull table heading, columns and note; rounding note
    - _Requirements: 2.4, 2.10, 3.3 · BFD-R2, BFD-R5 · UI-R3, RA-R8_

  - [x] 3.3 Reference hint, post-confirm warning, full-size fax (BFD-R3 · FAX-R3)
    - `ReviewField` `hint`; `lib/ui/refcheck.ts`; fax card calls `getTrace`; image link
    - _Requirements: 2.5, 2.6, 2.7, 3.4 · BFD-R3 · FAX-R3_

  - [x] 3.4 One not-found state, no clock (BFD-R4 · UI-R4, UI-R1.2)
    - Workspace `notFound` layout; no engine message on the page
    - _Requirements: 2.8, 2.9, 3.5 · BFD-R4 · UI-R4_

  - [x] 3.5 Comprehension copy (BFD-R6 · UI-R1, UI-R3, UI-R2, RR-R4)
    - Landing sentence, `Guide`, `Abbr` and glossary, scope wording, node note, radar footer
    - _Requirements: 2.11–2.15, 3.6 · BFD-R6_

  - [x] 3.6 Links and labels (BFD-R7 · UI-R6.1, RR-R3.1, FAX-R3, CHAT-R10, GC-8)
    - `lotToOpen`, `orderCandidates`, gap link, `labels.ts` mapping, chat label and cleared box, toggle, `copyLabel`, `not-found.tsx`
    - _Requirements: 2.16–2.22, 3.7, 3.8 · BFD-R7_

  - [x] 3.7 Layout and polish (BFD-R8 · UI-R2, UI-R8, RA-R8)
    - Map min zoom, padding, refit, edge description; sidebar stretch; no nested scroll; sticky header
    - _Requirements: 2.23–2.25, 3.9 · BFD-R8_

  - [x] 3.8 Update the assertions listed in `design.md` and re-run exploration tests: all pass
    - _Requirements: 3.10_

- [x] 4. Checkpoint (BFD-R1 … BFD-R8)
  - `pnpm typecheck`, `pnpm lint`, `pnpm test`; rebuild; full Playwright suite on port 3453 (45 existing plus new); both themes pass axe on the changed pages; record results in `exploration-results.md`; stop servers
  - _Requirements: 3.1–3.11_

- [x] 5. Sticky header and in-page targets (BFD-R8 · UI-R8)
  - Test first (fails on the current build): `design-review.spec.ts` "BFD-R8 in-page targets and the sticky header": the Guide's "Generate the FDA export" link and the `#lot-form` link leave their target at or below the header's bottom edge; at 375 and 768 px the header is not sticky and scrolls away
  - Fix: `SiteHeader` `lg:sticky lg:top-0 lg:z-40`; `globals.css` `html { scroll-padding-top: 5rem }` from 1024 px (the header is 61 px on one row there; 157 px at 375 and 113 px at 768 wrapped)
  - _Requirements: 1.25, 2.26, 3.12 · BFD-R8 · UI-R8_

- [x] 6. Export panel returns to idle when its result is discarded (BFD-R1 · UI-R4)
  - Test first (fails on the current build): export delayed by a route, session id changed from a second tab of the same context; afterwards "Generating the CSV…" is gone, the Exorcise button is enabled and the clock runs
  - Fix: `ExorcisePanel.exorcise()` sets `run` to idle in the early-return branch
  - _Requirements: 1.26, 2.27 · BFD-R1 · UI-R4_

- [x] 7. Kits note only where pounds out exceed pounds in (BFD-R6 · UI-R2)
  - Test first (fail on the current code): `format.test.ts` `outExceedsIn`; Playwright with the trace and network responses routed so in and out are swapped: no node text and no table note says "Kits include other ingredients"; a preservation test on the unmodified data still shows both
  - Fix: `outExceedsIn()` in `lib/ui/format.ts` used by `SupplyMap`, the table note and the location detail
  - _Requirements: 1.27, 2.28, 3.13 · BFD-R6 · UI-R2_

- [x] 8. Checkpoint after review round 3 (BFD-R1, BFD-R6, BFD-R8)
  - `pnpm typecheck`, `pnpm lint`, `pnpm test`; rebuild; full Playwright suite on port 3453; results below in `exploration-results.md`; stop servers
  - _Requirements: 3.1–3.13_
