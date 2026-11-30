# Kiro session 18r — costume-designer design review, round 2 (2026-11-30)

Kiro CLI 3.7.1, engine v3, custom agent `costume-designer` (`.kiro/agents/costume-designer.json`), headless. One session,
`sess_723641a4-2257-4022-ba8a-0c89de43f798`, run twice: the review (18r) and a resume for two polish items the
orchestrator found in its captures. It ran after the bugfix spec of session 18 was committed (`3d3d08d`). Raw transcript:
`sessions/18r-costume-designer-review.jsonl.gz`. Screenshots (resized to 720 px wide JPEG) are in
`18-design-review-round2/before/` and `18-design-review-round2/after/`; the full-size captures, the capture script and the
per-capture reports (`report-before.json`, `report-after.json`) stayed in the orchestrator's scratch folder.

## Credits (from the `"type":"metadata"` lines)

| Run | `meteringUsage` | Turn duration |
|---|---|---|
| 18r | 16.73828349286899 credits | 1,015,483 ms |
| 18r resumed | 3.5296361321724707 credits | 271,754 ms |
| Total | 20.27 credits | |

## Prompts (verbatim)

### Review

```text
Design review, round 2, of the LOT ZERO web app after the bugfix spec `bugfix-design-review-2026-11-30` (just committed). Follow `.kiro/steering/haunted-ux.md`.

Do not use any kirocrew agent or tool; do the work yourself.

1. Build once: `pnpm --filter @lotzero/web build`, then serve it: `pnpm --filter @lotzero/web exec next start -p 3453`. Use port 3453 only; never 3412, 3413, 3430 or 5476. Stop every server you start (by its PID or the listener on 3453 only). After any code change, rebuild and restart before capturing again.
2. Write a Playwright capture script (Node, `@playwright/test` from `apps/web/node_modules`) in `/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/w-ui/kiro-18r/` (not in the repo). Capture these screens at 1440 and 768 px wide, in Haunted and in Lights On:
   - `/`
   - `/seance` fresh (after the trace and the spread finish)
   - `/seance` after Exorcise (Generate FDA export) has finished
   - `/seance` after "Show 24 stores" on the map
   - `/seance/intake` with the faxed cooling record sample in review
   - `/seance/radar`
   - `/about`
   - a 404 (for example `/no-such-page`)
   Settle before each capture: wait for the content you need, then finish finite animations (`document.getAnimations()`, `finish()` on those whose end time is finite). Capture the viewport, scrolling to each section, rather than relying on full-page captures of animated content. On every capture also run axe (`@axe-core/playwright`, WCAG 2.2 AA), measure horizontal overflow (`max(documentElement.scrollWidth, body.scrollWidth) - documentElement.clientWidth`) and list interactive targets smaller than 44 × 44 px. Save the "before" captures to `kiro-18r/before/` and the "after" captures to `kiro-18r/after/` with names like `seance-export-1440-lights.png`.
3. Fix what breaks the steering rules: red only means affected; never colour alone; plain term beside themed term; one primary action per panel; 44 px targets; every token defined in both themes with AA contrast; Lights On keeps the layout; `prefers-reduced-motion` respected; empty, error and not-found states plain. Fix only in the UI layer you may write (`apps/web/components/**`, `apps/web/app/**` except `app/api/**` and `app/kiro/**`, `apps/web/lib/ui/**`, `apps/web/app/globals.css`). Use design tokens; never hardcode colours. Numbers come from the API. Copy stays honest: demo-mode labels must not imply that a model ran.
4. Keep the whole Playwright suite green: `LZ_E2E_BASE_URL=http://localhost:3453 pnpm --filter @lotzero/web exec playwright test --output /private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/w-ui/kiro-18r/pw-<n>`, output written to a file you then read. Also `pnpm typecheck` and `pnpm lint`. You cannot edit `apps/web/e2e/**`: if a fix would need a test change, do not make that fix; report it instead.
5. Never change `fixtures/golden/`, `packages/**`, API routes or specs. No new dependencies. No git commit, push or deploy.

End with your findings as a table: screen, width, theme, issue, fix (cite UI- requirement IDs, e.g. UI-R2, UI-R6, UI-R8), before capture file, after capture file. Then list what passed without changes and anything left open, with the reason. Give the axe, overflow and small-target results before and after as counts.
```

### Resume

```text
Two more things from the review of your captures. Same rules as before (UI layer only, port 3453 only, rebuild and restart before capturing, stop the servers you start, no test edits, no commit). Do not use any kirocrew agent or tool.

1. The header toggle reads "Lights On : off" with a space before the colon (see `after/seance-fresh-1440-haunted-1.png`): the `.lights-state::after` generated content is a flex item, so the `.btn` gap (0.5rem) separates it from the label. Make it read "Lights On: off" / "Lights On: on" in both themes. Keep the accessible name "Lights On", `aria-pressed`, and the button's text content "Lights On" (tests assert all three).
2. The fax review line reads "Read by: Demo mode: bundled sample extraction. Connect a vision model to read your own faxes." The "Read by: " prefix is in `components/intake/Intake.tsx` (around line 340), outside the `fax-provider` span whose text the tests assert (it must contain the demo sentence; another test asserts it is not empty). When the demo label is shown, drop or rephrase the prefix so the line reads as one honest sentence; keep "Read by: <provider>" for a real provider.

Then recapture the screens these change (any page's header at 1440 and 768 in both themes; `/seance/intake` with the fax in review) into `kiro-18r/after/` under the same names, run the full Playwright suite against 3453 with the output written to a file, `pnpm typecheck` and `pnpm lint`, and report the counts.
```

## What Kiro did (from the transcript)

- **Tool calls.** Review: 46 (`Run Command` 34, `Read File` 12, the Read File calls including its own captures). Resume: 6
  (`Run Command` 5, `Read File` 1). No MCP calls.
- **Hooks.** `fsma-vocab-inject` (UserPromptSubmit) fired once per run. As in session 18, every write went through the
  shell (9 heredoc or `python3` replace commands in the review, 2 in the resume; one `sed -i` attempt failed on BSD sed and
  Kiro noticed that its rebuild had run on unchanged code, then redid the edit with `python3`), so the write-tool hooks
  (`guard-golden-fixtures`, `a11y-on-component`) did not fire and the agent's `fs_write` permission rules were not what
  kept it in the UI layer. `git status` after both runs: only `apps/web/app/about/page.tsx`, `apps/web/app/globals.css`,
  `apps/web/components/SiteHeader.tsx`, `apps/web/components/intake/Intake.tsx`, `apps/web/components/radar/Radar.tsx`,
  `apps/web/components/seance/SupplyMap.tsx` and `apps/web/lib/ui/graph.ts` changed.
- **Captures.** 32 combinations (8 screens × 1440/768 × Haunted/Lights On), one viewport image per scroll section, before
  and after. Its intermediate fix (store rows at 44 px) made axe report `target-size` (serious) where the map's zoom
  controls overlapped two store rows; Kiro moved the controls and the final run has 0 violations.
- **Its own gates.** Playwright 96 passed after the review (`pw-1.txt`) and 96 passed after the resume (`pw-2.txt`);
  typecheck and lint clean.

## Findings (Kiro's table, with the evidence files)

Fix IDs from `haunted-map-ui`. "Before" files are in `18-design-review-round2/before/`, "after" files in
`18-design-review-round2/after/`.

| Screen | Width | Theme | Issue | Fix | Before | After |
|---|---|---|---|---|---|---|
| `/seance` and every page with the copperplate plate label; `/` (heading rule) | 1440, 768 | Lights On | Lights On removed the plate label and heading rule, so content sat 20–40 px higher than in Haunted (clock panel, counts, map): the layout was not identical (UI-R6.1, UI-R6.3) | Label and rule keep their space but are hidden in Lights On (`visibility: hidden`, `globals.css`); both are decorative and `aria-hidden` | `seance-fresh-1440-lights-1.jpg` | `seance-fresh-1440-lights-1.jpg` |
| All pages | all | both | The header logo's red dot appears on every page, including Radar, About and the 404, where nothing is affected (UI-R1, UI-R2) | The dot uses `--accent` (`SiteHeader.tsx`) | `404-768-haunted-1.jpg` | `404-768-haunted-1.jpg` |
| `/seance` after "Show 24 stores" | 1440, 768 | both | Expanded store rows rendered about 110 × 26 px at the 0.6 map zoom; the "Show n stores" / "Collapse stores" toggles rendered 43 px high (UI-R2) | Store rows size by the fit zoom like the group toggle; `STORE_ROW_H` 76 → 84, toggle clamp 72 → 74 (`SupplyMap.tsx`, `lib/ui/graph.ts`) | `seance-stores-768-haunted-2.jpg`, `seance-stores-1440-haunted-2.jpg` | same names |
| `/seance` after "Show 24 stores" | 768 | both | The map's zoom controls (bottom-right) covered Lantern Market #20 and #21 | Controls moved to the top-left, where the map leaves free space (`SupplyMap.tsx`) | `seance-stores-768-haunted-2.jpg`, `seance-stores-768-lights-2.jpg` | same names |
| `/about`, `/seance/radar` | 1440, 768 | both | "Open the workspace" and "openFDA terms" were inline links 18–20 px high (UI-R8) | `min-h-11 inline-flex items-center` (`about/page.tsx`, `Radar.tsx`) | `about-1440-haunted-3.jpg`, `radar-1440-haunted-1.jpg` | `about-1440-haunted-3.jpg`, `radar-1440-haunted-1.jpg` |
| Header (resume) | 1440, 768 | both | The toggle read "Lights On : off": the generated state word is a flex item, so the button gap separated the colon | `margin-inline-start: -0.5rem` on `.lights-state::after`; name, `aria-pressed` and text content unchanged | `seance-fresh-1440-haunted-1.jpg` | `seance-fresh-1440-haunted-1.jpg` |
| `/seance/intake` fax review (resume) | 1440, 768 | both | "Read by: Demo mode: bundled sample extraction…" read as two labels run together | The "Read by:" prefix is dropped only when the demo sentence is shown; a real provider keeps "Read by: <provider>" (`Intake.tsx`) | `intake-fax-1440-haunted-2.jpg` | `intake-fax-1440-haunted-2.jpg` |

`after/` also holds the first viewport of every screen at both widths in both themes (`<screen>-<width>-<theme>-1.jpg`, 32
files), plus the expanded-map and fax-review sections.

### Counts (32 captures; tallied by the orchestrator from `report-before.json` and `report-after.json`)

| | Before | After |
|---|---|---|
| axe violations (WCAG 2.2 AA) | 0 | 0 |
| Captures with horizontal overflow | 0 | 0 |
| Targets under 44 × 44 px, raw | 320 | 208 |
| Targets under 44 × 44 px, excluding the off-screen skip link and SVG edge groups | 112 | 0 |

The 112 were mostly the 24-store rows and the group toggles in the expanded-map captures, plus the two inline links. The
excluded entries are the "Skip to content" link (1 px wide until focused) and map edges measured by their path box; the
edge hit area is the stroke, which `workspace.spec.ts` already checks at 44 px or more.

### Passed without changes (Kiro)

Every token defined in both themes, no hardcoded colours in `components`, `app` or `lib`; affected state always has an icon
and the word "Affected"; plain term beside themed term on Exorcise, Possess, the guide strip and the intake heading; the map
has its sortable table twin; one primary action per panel (Exorcise panel, file cards after export, fax review, 404,
Radar); demo copy honest ("Demo mode: bundled sample extraction…", "No model ran…"); plain empty, error and 404 states;
reduced motion covered by the existing `flow-a` test.

### Left open (Kiro)

- With all 24 stores open the map holds its 0.6 minimum zoom and the user pans; below that zoom the 44 px rows would not
  fit their slots. The table twin and the zoom buttons are the full-size route. 375 px was not captured in this review.

## What the orchestrator checked

- Looked at the captures: Lights On before/after (content now at the same height as Haunted, accent dot, "Lights On: on"),
  the expanded map at 768 before/after (controls no longer over the store rows), the fax review after the resume, and the
  fresh workspace at 1440 (controls top-left clear of the farm column). The two resume items came from this look.
- Recounted the capture reports (table above): 32 captures each, axe 0 → 0, overflow 0 → 0, real small targets 112 → 0.
- Gates on the final tree: `pnpm typecheck` exit 0; `pnpm lint` exit 0; `pnpm test` — Test Files 98 passed (98), Tests 793
  passed (793); `pnpm build` exit 0; full Playwright suite against a fresh `next start -p 3453` of that build (served CSS
  checked for the resume's `margin-inline-start` rule first): **96 passed**.

## Decisions (orchestrator, unattended)

- Kiro wrote captures to the scratch folder; the orchestrator copied a selection into `docs/kiro-evidence/` (resized), as
  for session 08, so the agent never needed write access outside the UI layer.
- The two polish items went back to the same Kiro session (resume) instead of being fixed by hand.
- The header logo dot moving from red to the accent colour was accepted: the steering rule is "red means affected".
