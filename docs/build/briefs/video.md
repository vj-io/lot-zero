# Brief — worker `video`: the LOT ZERO demo video (brag-scaled)

Goal: the Kiroween 2026 demo video. It is judged under **Presentation (20%)** and the **Best Demo** bonus: "Does the video
clearly demonstrate the project working end-to-end? Does the pitch communicate what problem is solved, who it's for, and
why it matters? Is the presentation easy to follow, creative and memorable?" Hard rules (`docs/build/DEVPOST_RULES.md`):
**under 3:00 (target 2:45–2:52, never over 2:55)**, shows the project working on the device it was built for (a laptop
browser), public on YouTube (the user uploads), **no third-party trademarks or logos, no copyrighted music**, English.
Stage-one judges decide pass/fail on theme fit in the first 20 seconds: Frankenstein (dead formats stitched into one app)
and the product must be obvious by 0:20.

## Skills to load first (in this order) and follow

`brag-scaled:brag-slim` (the pipeline; use its demo mode for the app footage), `brag-scaled-extras` (field rules —
binding), `brag-scaled:motion-kit`, `brag-scaled:brag-styles`, `brag-scaled:fast-render`, `brag-scaled:narrate`,
`brag-scaled:apple-design` (review every app screen shown). For each skill, run the task-observer per-skill check from the
user's CLAUDE.md (grep open observations naming it in `/Users/mac/.claude/skill-observations/observation-log/`) and apply
what applies to this film. Environment (from the user's CLAUDE.md, verified 2026-11-20): run brag-scaled Python with
`~/.claude/brag-scaled-venv/bin/python` and prefix every brag-scaled Python command with
`PLAYWRIGHT_BROWSERS_PATH=~/.cache/brag-scaled/ms-playwright`; plugin dir
`~/.claude/plugins/cache/brag-scaled/brag-scaled/0.9.1-plus/`; run `fastrender.py --doctor` once before building.

## Style — decided: Opuscar `visual-investigation`

Read **only** `skills/brag-styles/opuscar/styles/visual-investigation/STYLE.md` (its demo page has a script error per
`opuscar-renders.md`; use the STYLE.md as the brief, do not depend on its demo). Why it fits: the product's core idea is
independent sources (X12, fax, CSV, chat) meeting at one moment (Patient Zero) on one clock (the FDA's 24 hours) — the
style's own grammar. It also matches the app's UI identity (dark ground, bone text, **red only points**, mono source
tags, drawn uncertainty), so app footage and designed scenes read as one piece. Map the app's tokens onto the style's
palette (`#0B0A10` ground, `#E8E2D0` bone, `#FF3B3B` possession red as the one accent, brass `#B08D57` sparingly, paper
cards `#E4E0D4`/`#1D1D1B`). Keep the style's motion rules (cut in, draw only what is drawn, the clock read in the
picture, no dissolves, no bounce). Fonts from the style/app: Bodoni Moda (display), IBM Plex Sans, IBM Plex Mono.

## The app to film — your own frozen copy

The main repo is `/Users/mac/Documents/Projects/kiro/lot-zero`; other workers are editing it right now. Do **not** run
anything inside it except read-only commands. Make a frozen snapshot: `git -C /Users/mac/Documents/Projects/kiro/lot-zero
archive HEAD | tar -x -C <your work dir>/app` (or film the live deployment https://lot-zero.onrender.com if it is on the same commit — check /api/network answers and the footer/commit you expect), record `git rev-parse HEAD` beside every result, `pnpm install
--frozen-lockfile` and `pnpm build` inside the snapshot, then serve it with `pnpm --filter @lotzero/web exec next start -p
3430` started via the Bash tool's `run_in_background` (port 3430 is yours; never touch 3412/3413/3414/3421; stop it by its
task id or PID when done). Work dir: `/Users/mac/Documents/Projects/kiro/lotzero-video/` (create it; deliverables go
there, never into the repo). Desktop 1920×1080 capture at browser zoom ~110–125% (brag-slim demo mode decides the frame).

## Story (≈ 2:50) — adapt `docs/DEMO_SCRIPT.md`; every number is read from your take

| Time | Beat |
|---|---|
| 0:00–0:12 | Black; a pendulum tick; the Doom Clock reads 24:00:00 and starts. VO: the FDA just called — 24 hours to name every store that received one lot of lettuce. |
| 0:12–0:20 | Title: LOT ZERO — Find Patient Zero. "Kiroween 2026 · Frankenstein". The Frankenstein claim must land here: 1970s EDI + fax + chat + CSV stitched into one EPCIS 2.0 graph. |
| 0:20–0:38 | The dead formats as evidence frames (the real sample X12 856 text, the fax image `samples/fax_coa_synthetic.png`, the CSV log, a chat batch card drawn as the app's landing card does); red sync lines converge on `TLC-ROM-0412`. One line of stakes with source and year on screen (CDC 2011 estimates: 48 million ill a year in the US). |
| 0:38–1:05 | Séance Intake in the real app: drop the 856 → 3 shipment events and a 997 acknowledgement draft; the fax → fields with confidence, the flagged BOL (a letter O where a zero belongs, 0.62) corrected, confirm; a Spirit Line chat batch card; the CSV. New records marked on the map; the missing-shipment data gap disappears. |
| 1:05–1:40 | The magic moment: the workspace possession spread tier by tier; counts; Exorcise → three files (CSV/XLSX 78-ish rows, EPCIS events) and the frozen clock with the measured time; a glimpse of FDA's template workbook (one tab per CTE) rendered from the downloaded file's real rows — not a third-party spreadsheet app with its logo. |
| 1:40–1:52 | Scope Shrink (real numbers from the take), then Lights On for two seconds and back: "the costume is not a wall". |
| 1:52–2:10 | Who pulls what: the hold lists card and one printable "Hold and segregate" sheet; then Ghost Crew run in the app (Tracer, Scribe, Herald, Auditor; the audit agrees; the Herald draft labelled "Draft — not sent"; the template label visible), plus 3–5 s of the Kiro Crew Recall Warden drill report from `/Users/mac/Documents/Projects/kiro/lotzero-crew` (`node scripts/drill.mjs --server <snapshot>/packages/mcp-server/dist/index.js --lot TLC-ROM-0412` — real output, shown as a terminal/document frame). |
| 2:10–2:42 | How Kiro built it — **from the real Kiro CLI sessions only** (`docs/kiro-evidence/`: `SUMMARY.md`, the session transcripts `sessions/*.jsonl.gz`, `01-fda-auditor-findings.md`, `10-fda-auditor-reaudit.md`, `05-power-verification.md`, `08-design-review/` before/after shots, `credits-2026-11-30.png`, `docs/KIRO_LEDGER.md`). Beats: the read-only `fda-auditor` custom agent calling `@lotzero/trace_lot` and finding that transform inputs were missing from the FDA sheet → Kiro spec mode writing EARS requirements and running spec tasks (a real requirement line + the hook counts from SUMMARY.md: golden-file guard, property tests on save, requirement-ID check) → the re-audit confirming the fixes → the LOT ZERO power installed with `kiro-cli powers install` and tracing a lot from an empty folder → the `/kiro` page numbers. Render terminal/transcript excerpts as typeset terminal frames labelled "Kiro CLI session, 30 Nov 2026" with real text copied from the files; credits as shown in the saved screenshot (crop without the email). **Do not fake Kiro IDE footage.** Leave timecodes in edit notes so the user can swap in their own captures. |
| 2:42–2:52 | End card: "Open source · MIT" · `github.com/vj-io/lot-zero` · "Try it — no login (link below)" · "Find Patient Zero." |

Voice: offline Kokoro via `brag-scaled:narrate`, calm and flat (the style suggests `am_michael`); first person plural
("we"), never claims to be a specific person. Captions burned in **and** an `.srt`. Music and foley made in code per the
style's sound palette (no samples, no copyrighted music); duck under voice per narrate.

## Honesty (claims table — brag-scaled-extras)

Keep a `claims.md` in the work dir: every number or factual claim spoken or shown, with where it came from (the take's
screenshot/HTTP response, a log line, a doc with source and year). Nothing invented. Synthetic data is labelled synthetic
once on screen. The fax extraction is the bundled sample (no model key) — do not call it AI-read; say "the fax's fields,
each with a confidence" and keep the provider label visible if it appears. Ghost Crew runs in template mode — keep its
label visible.

## Checks before delivering

`fastrender.py --audit` (no slideshow stretches), `--readcheck` (every line on screen long enough), the
brag-scaled-extras layout/uncut-label and jump-cut checks, a transcription of the final mix (`narrate` transcribe) compared
word-for-word with the script (fix mispronunciations: "Séance", "TLC", "EPCIS", "Kiro", "X12"), duration check
(< 2:55.0), loudness per narrate (≈ −14 LUFS, true peak ≤ −1 dBTP), and an apple-design pass over every app screen shown.

## Deliverables (in `/Users/mac/Documents/Projects/kiro/lotzero-video/`)

`lotzero-demo.mp4` (1920×1080, H.264, AAC), `lotzero-demo.srt`, `thumbnail.png` (1280×720, no third-party marks),
`youtube.md` (title, description with chapters and the two repo links + app URL placeholder, tags), `claims.md`,
`edit-notes.md` (timecodes of each beat, which segments the user may replace with their own Kiro captures), and the build
sources (scene HTML, script, build script) so it can be re-rendered. Do not upload anything anywhere. Do not spawn
subagents. Stop every background process you started. Your final message is your report: deliverable paths, duration,
check results, the claims table summary, and anything you could not do.
