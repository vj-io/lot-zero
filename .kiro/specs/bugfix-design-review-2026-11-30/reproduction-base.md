# Reproduction of bugs A–D on the unfixed code (orchestrator, before session 18)

Build: `pnpm --filter @lotzero/web build` of commit `bd63952f914729572ceb35de5ee11eb3bca4722b`, served with `next start -p 3453`,
driven by a Playwright (Chromium, 1440 × 1000) script outside the repo. Each case ran in a fresh browser context.
The judge's screenshots for these findings are in
`/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/judge/design/`
(read-only input).

| Bug | Steps | Observed |
|---|---|---|
| A | `/seance` → Generate FDA export (6 download links) → nav "Recall Radar" → first "Trace matching lots" (`/seance?tlc=TLC-ROM-3284&lots=TLC-ROM-3284,TLC-ROM-6731,…,TLC-ROM-0412,…`) | Clock panel for TLC-ROM-3284: "23:59:59 Exorcised · Exported in 1.59 s … Start a new FDA request", **0 download links**, no Exorcise button. Reproduced. |
| B | `/seance/intake` → X12 856 sample → Add → `/seance` | Northgate DC: trace table row **1,149 lb**; "Who pulls what" row **3,429 lb**. Reproduced. |
| C | `/seance/intake` → Faxed cooling record → Confirm fields and add (no edits) | Reference number field value `BOL-CH-22O417` (letter O; flagged "Check this field ≈ 0.62"); confirm succeeds with "Added to this browser's session: 2 events, 0 new lots, 0 new locations. See it on the map" and **no warning**; the fax image has no full-size link. Provider label shown: "Bundled sample extraction — no vision model configured". Reproduced. |
| D | `/seance?tlc=TLC-NOPE-9999` | Not-found box shown, but the clock is **running** (`data-phase="running"`); the page also shows "The pull list could not be loaded: No lot or event references TLC TLC-NOPE-9999" and "The scope comparison could not be loaded: No lot or event references TLC TLC-NOPE-9999" with buttons "Retry the pull list" and "Retry". Reproduced. |

Not reproduced by the orchestrator (left to the spec's exploration): E (Southmere DC rounding), the comprehension items and
the layout/polish items.
