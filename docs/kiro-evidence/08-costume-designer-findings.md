# Kiro session 08 — costume-designer design and accessibility review (2026-11-30)

Kiro CLI 3.7.1, engine v3, custom agent `costume-designer` (writes limited to the UI layer), model claude-opus-5.5. It built and served the app, screenshotted every route at 375/768/1280 in both themes and with reduced motion, fixed what it found, and kept the Playwright suite green. Selected before/after screenshots (resized) are in `08-design-review/`; the raw transcript is `sessions/08-costume-designer-review.jsonl.gz`. The findings below are the agent's final message, unedited.

---

Now the capture script with measurements (overflow, small targets, axe contrast, themed-term pairing).Now the component edits for red misuse.Now intake files and ReviewField.Now the workspace: tabs, timing text, table, map controls.Add the `.tab-on` style, then the table fixes.Now define `PoundsText` (splits only at the existing " · " separator so each figure stays on one line).Make the first download (FDA sortable spreadsheet) the single primary after export.Now the Ghost Crew capture.Rebuild and recapture everything.Now the mobile and intake "after" captures.I fixed 18 real issues across the app, and every check passes: Playwright **41 passed, 0 failed**, typecheck clean, lint clean (0 warnings). One issue on the map is left open because fixing it in the map itself would hurt the layout (see the end).

**How I reviewed it:** I built once and served on 3440. A Playwright script in my temp directory captured every route at 375, 768 and 1280 px, in Haunted and Lights On, with motion on and with reduced motion. I added these states to your list:
- after an export finishes;
- after a Ghost Crew run;
- the workspace while loading and after a failed trace;
- Recall Radar after a failed request.

On every capture the script ran axe (WCAG 2.2 AA, which includes contrast), measured horizontal scroll and found tap targets under 44 px. For the new colour pairs, which axe cannot measure on its own, I computed the contrast ratios directly. My review server on 3440 is stopped. Nothing was committed.

**Before the fixes:** axe found one violation, on the Ghost Crew draft. There was 1 px of horizontal scroll at 375 on the intake page. Workspace tap targets were too small, and red was used in places where nothing was affected.

**After the fixes:** axe reports nothing, there is no horizontal scroll anywhere, and no page throws errors.

Screenshot paths below are relative to `/var/folders/tm/0m008b4d4l94lzr7md9m9kvh0000gn/T/lz-review/`. The Before and After columns give the file name inside `before/` (or `before-extra/` where marked) and `after/`.

| Screen | Width | Theme | Issue | Fix (UI-) | Before | After |
|---|---|---|---|---|---|---|
| /seance/intake | 375 | Haunted | The "Send to Spirit Line · Send chat message" button ran 1 px past the screen and caused sideways scroll. | The button may now wrap and never grows wider than its container. | intake-375-haunted-motion.png | same name |
| /seance/intake (chat review) | all | both | Two filled primary buttons on screen while reviewing: Send and Confirm. | Send is now a secondary button, so Confirm is the one primary action. | intake-chat-1280-haunted-motion.png | same name |
| /seance/intake (chat, fax, CSV review) | all | both | Red was used for low-confidence fields, "check this" notes, field errors and row errors. Red should only mean affected. | New `.mark-warn` and `.field-check` styles use body colour and the uncertain token, plus a ≈ / ✕ / ⚠ icon. Invalid fields get a 2 px text-colour border. | intake-chat-1280-haunted-motion.png | same name |
| /seance/intake | all | both | Uploaded file reviews appeared below the chat panel, far from "Add a file". The rounded-2xl chat box did not match the 4 px radius used everywhere else. | File reviews now sit directly under "Add a file" and render only when a file is added. The chat box uses `rounded-md`. | intake-1280-haunted-motion.png | same name |
| /seance, intake, Ghost Crew, export | all | both | Error boxes had red borders, so errors looked like affected lots. | New neutral `.alert` style: control-colour border with a 4 px text-colour left bar, measured 3.4–16:1. | seance-error-1280-haunted-motion.png | same name |
| /seance (Ghost Crew) | all | both | "Failed", "did not finish" and "Auditor disagrees" were shown in red. | Switched to `.mark-warn` with the existing ✕ / ⚠ icons. | before-extra/seance-crew-1280-haunted-motion.png | seance-crew-1280-haunted-motion.png |
| /seance (Ghost Crew) | all | both | axe `scrollable-region-focusable`: the scrolling draft notice could not be reached by keyboard. | Added `tabIndex={0}`, as the Who pulls what table already does. | before-extra/seance-crew-1280-haunted-motion.png | seance-crew-1280-haunted-motion.png |
| /seance | 375 | both | The active Table/Map tab was a filled primary button, so it competed with "Generate FDA export". | The tab is now an outlined button marked selected by an accent border and underline (`.tab-on`), measured 5.6:1. | seance-375-lights-reduced.png | same name |
| /seance table | 768, 1280 | both | The Type and Lots sort buttons were 42 px and 38 px wide, under the 44 px target. | Added `min-w-11` to the sort buttons. | seance-1280-haunted-motion.png | same name |
| /seance table | 375, 1280 | both | "4,200 lb in · 4,824 lb out" was clipped at 375, and Sources tags (CSV, FAX, CHAT) were cut off at 1280. | The pounds line now breaks only at the "·". The Sources column wraps its tags and has a minimum width. | seance-375-lights-reduced.png, seance-1280-haunted-motion.png | same names |
| /seance map | 768, 1280 | both | The zoom controls (+, −, fit) covered the "Show 16 stores" button. | Controls run horizontally along the bottom, and the map leaves a little more space around its edges. | seance-1280-haunted-motion.png | same name |
| /seance | all | both | "Traced in 12  ms" showed the gap a monospace digit leaves before its unit. | Only the number is monospace now: "Traced in 13 ms". The value still comes from the API. | seance-1280-haunted-motion.png | same name |
| Who pulls what | 375 | both | Four columns squeezed store names into three lines each. | The Type column is hidden under 640 px, as the table twin already does. | seance-375-lights-reduced.png | same name |
| Header (all routes) | 768 | both | The Lights On button wrapped onto its own row. | Tighter nav gaps at md, so the header fits on one row from 768. | seance-768-lights-motion.png | same name |
| /seance export | all | both | After exporting, the panel had seven equal secondary buttons and nothing marked the main file. | "Download CSV" (the FDA sortable spreadsheet) is the one primary. "Start a new FDA request" now lines up with the left edge. | before-extra/seance-export-1280-lights-motion.png | seance-export-1280-lights-motion.png |
| /kiro | all | both | Every Copy button looked the same, so the page had no primary action. | The first install command's Copy button is now primary. | kiro-1280-haunted-motion.png | same name |
| /kiro | all | Haunted | The page reused "Plate V", which Recall Radar already uses. | Renumbered to "Plate VI · The Bindings". | kiro-375-haunted-motion.png | same name |

These checks passed with no changes needed:
- **Themed terms:** every themed term has its plain term beside it. The only exceptions are the decorative plate labels, which are hidden from screen readers and from Lights On.
- **Lights On:** it removes the costume and keeps the layout.
- **Reduced motion:** it shows the step counter.
- **Empty, loading and error states:** they are plain.
- **Landing, Recall Radar and /about:** I found nothing to fix on these pages.

**Left open:** at 1280 the map is drawn at about 0.75× zoom so it fits its panel. That makes the "Show n stores" buttons render 29–33 px tall, and edge hover areas are smaller still. Forcing full size inside the map would push nodes out of the panel. The same locations and actions are reachable at full size through the table, the location detail panel and the zoom buttons. If this needs fixing, I'd make the expand toggle larger in node units so it is still about 44 px after zooming out.