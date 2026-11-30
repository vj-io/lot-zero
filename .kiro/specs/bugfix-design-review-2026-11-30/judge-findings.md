# Judge-panel findings for the web UI (UI worker input)

From the design judge (live app, 30 Nov) and the impact/presentation judge. Screenshots named below are in
`/private/tmp/claude-501/-Users-mac--claude-spares-spare-XErp0Z/f038f1db-c44d-46a9-bf78-41aecb9ec01a/scratchpad/judge/design/`.
Treat each as a lead: reproduce it before fixing.

## Bugs (reproductions)
A. Stale "Exorcised" panel. `/seance` → Exorcise (6 download cards) → nav Recall Radar → "Trace matching lots": workspace
   shows TLC-ROM-3284 but the clock panel still says "Exorcised · Exported in 13.86 s" with no downloads. Same after
   intake confirm → "See it on the map". Cause (judge): `lib/ui/clock.ts` is a module-level store not keyed to the lot
   ("No-op while already running or frozen"); the files are React state in `ExorcisePanel`, lost on remount. Fix: key the
   clock to lot code + session version and reset when either changes (or keep the files in the store).
B. One DC, three pound figures after the X12 sample: Reset demo → `/seance/intake` → X12 856 sample → add → `/seance`:
   Northgate DC 1,149 lb on map/table, 3,429 lb in "Who pulls what". The trace counts receive events; the hold list also
   counts ship-to events (the 2,280 lb gap = the ASN's 120 CA + 80 CA + 600 LB). Fix in the UI: label the two measures
   honestly ("received here" vs "shipped here — pull this"), with a one-line note; do not change engine maths.
C. Wrong BOL accepted silently: Faxed cooling record → Confirm without editing → `BOL-CH-22O417` (letter O) saved, no
   warning. Fix: field hint "O and 0 are easy to misread — compare with the BOL on the fax"; after confirm, warn when the
   reference matches no known shipment; let the fax image open full size.
D. Unknown lot starts the deadline: `/seance?tlc=TLC-NOPE-9999` starts the Doom Clock; scope shows "No lot or event
   references TLC TLC-NOPE-9999" (TLC doubled) and a Retry that cannot succeed. Fix: no clock for a lot that does not
   exist; one clear not-found state with "Trace TLC-ROM-0412 instead"; fix the doubled word wherever the string lives
   (if it lives under `packages/` or `apps/web/app/api/`, that is another worker's — list it instead).
E. Rounding: Southmere DC 1,395 lb vs its 12 stores summing to 1,396 lb. Low priority; fix only if trivial in the UI.

## Comprehension (a judge who knows nothing about food safety)
1. Landing: under the h1 add one plain sentence, e.g. "LOT ZERO traces one contaminated lot from the farm to every
   store, using the ship notices, faxes, spreadsheets and chat messages you already have, and writes the FDA's
   24-hour spreadsheet." (`app/page.tsx`).
2. Workspace has no in-page links. Add a short 4-step guide strip: Trace → Exorcise → Add the fax → Radar; link the
   "no cool record … exists" data gap to `/seance/intake`.
3. Jargon: DC, TLC, CTE, KDE, EPCIS 2.0 · JSON-LD, "997 acknowledgement", X12 856, BOL, "SKU and date-range recall",
   "Mass balance outside tolerance" — add `<abbr title>` or one-line captions; scope text "every CSK, GDK and SRM lot"
   → plain words ("every Caesar kit, garden kit and shredded romaine lot shipped in the same 3 days").
4. Processor node "4,200 lb in · 4,824 lb out" (and carrot "532 in · 3,578 out") looks wrong without context: a short
   "kits include other ingredients" note on the node.
5. "See it on the map" (`components/intake/Intake.tsx` ~510) always goes to `/seance`: pass `?tlc=` for the lot just
   added. Radar "Trace matching lots" opens TLC-ROM-3284: list Patient Zero TLC-ROM-0412 first.
6. AI labels on the live app read as "switched off": "Read by: Bundled sample extraction — no vision model configured",
   "Narrative and draft written by: template (no model key configured)" (`lib/crew/model.ts` TEMPLATE_LABEL). Keep them
   honest but in product language, e.g. "Demo mode: bundled sample extraction. Connect a vision model to read your own
   faxes." Do not pretend a model ran.
7. Radar footer: link the openFDA terms (https://open.fda.gov/terms/) next to "openFDA · public FDA data", and say the
   data does not imply FDA endorsement.

## Layout and polish
- "Show 24 stores" drops map zoom to ~0.3 (labels ~4 px; `36-show-24-stores-unreadable-map.jpg`): keep a minimum zoom
  (~0.6) and let the user pan, or show expanded stores as a grid/side list.
- "Affected lots" card 389 px vs siblings 448 px (`Workspace.tsx` ~323 `md:items-start … lg:flex` → stretch).
- Map nodes flush against the frame despite `fitViewOptions padding 0.08`; map does not refit on window resize.
- Nested scroll boxes catch the wheel (trace table `md:max-h-[560px]`, hold list 420 px, gaps `max-h-48`).
- Header not sticky on a 2,121 px page (theme toggle and nav off screen).
- "Who pulls what" is a small grey caption over a table that repeats the trace table — give it a real heading and the
  pull-specific columns.
- No `app/not-found.tsx` (default black Next.js 404) — add a themed one.
- Simulated chat: label "Read by: batch-card-parser · telegram" → plain words; clear the textarea after sending.
- Lights On button label is "Lights On" in both states — label the action (Lights On / Lights Off) with `aria-pressed`.
- React Flow's default edge description says "press delete to remove it" (Delete does nothing) — override the
  aria description.
- An accessible name reads "Copy mCP config …" — fix the casing.
- Chips on edges show only on hover/focus; README says "on every edge" (docs worker fixes the README; nothing to do).
