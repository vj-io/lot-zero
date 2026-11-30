# Brief — judge panel for LOT ZERO (read-only)

You are one seat on a mock judging panel for the Kiroween 2026 hackathon (Devpost). Your job: score LOT ZERO the way the
real judges will, find every shortcoming that costs points, and propose the fix with the best points-per-effort for
each. You do not fix anything. Your final message is your report.

## Pinned state

- Repo: `/Users/mac/Documents/Projects/kiro/lot-zero` at commit `bd63952f914729572ceb35de5ee11eb3bca4722b`
  (public: https://github.com/vj-io/lot-zero). Check `git -C <repo> rev-parse HEAD` first; if it differs, report both
  hashes and continue on what is there.
- Live app: https://lot-zero.onrender.com (Render free tier; first request after idle can take ~50 s).
- Crew app repo: `/Users/mac/Documents/Projects/kiro/lotzero-crew` (public: https://github.com/vj-io/lotzero-crew).
- Demo video: `/Users/mac/Documents/Projects/kiro/lotzero-video/lotzero-demo.mp4` (2:52), captions
  `lotzero-demo.srt`, notes `edit-notes.md`, `claims.md`. Watch it by extracting frames with ffmpeg (e.g. one every
  2 s, scaled to 960 wide) into your own scratch folder and reading the `.srt`.

## The rules and rubric (binding)

Read `docs/build/DEVPOST_RULES.md` in full. Stage one is pass/fail on theme fit (Frankenstein: "stitch together a chimera
of technologies into one app") and use of Kiro ("insufficient use of Kiro → disqualification"). Stage two scores five
criteria, 10 points each: Potential Impact · Technological Implementation (how thoroughly and skilfully Kiro is used;
variety; experimentation) · Design (complete, coherent product, not a proof of concept) · Innovation/Idea · Presentation
(video). Judges may judge from text, images and video alone, and may use automated AI analysis of the repo.

Submission text to judge: `docs/DEVPOST_SUBMISSION.md`, `README.md`, `docs/KIRO_WRITEUP.md`,
`docs/PRIOR_WORK_DISCLOSURE.md`. Placeholders written `⟨…⟩` are known and are for the human to fill (video URL, blog,
social, two "own words" lines); count their absence only as "must be filled before submitting".

## Shared surfaces (other judges run at the same time)

- Read-only everywhere. Write only inside your own scratch folder, which the orchestrator names in your prompt; create
  it with `mkdir` (no `-p`). Never edit the repos, the video folder or any config. Never commit, push or deploy.
- The live app's rate limits are per client IP and all judges share one IP. Keep live requests modest (no loops, no
  load tests). A 429 under modest use is worth reporting; under heavy use it is our own doing.
- The built-in browser pane belongs to the one judge whose prompt says so. Everyone else uses `curl` or headless
  Playwright from the repo (`node` with `require('/Users/mac/Documents/Projects/kiro/lot-zero/node_modules/.pnpm/node_modules/playwright')`
  or `pnpm --dir /Users/mac/Documents/Projects/kiro/lot-zero exec playwright ...`), writing screenshots to your scratch
  folder.
- Do not start servers on ports 3412–3430. Do not use Kiro CLI or spend Kiro credits.
- Do not run `git stash`. Do not run `pkill`/`killall`. Stop every process you start before you report.

## Report format (your final message)

1. Your score for each criterion you own (and an overall view of stage one if asked), with the one-line reason a judge
   would give.
2. Shortcomings, most points lost first. For each: what a judge sees, the evidence (quote the text and give
   `grep -n` output or a screenshot path; line numbers you type are not evidence), the fix, the effort (S/M/L) and the
   points it could recover.
3. Anything broken (errors, dead links, wrong numbers, claims the evidence does not support) as a separate list, each
   with a reproduction.
4. What you did not check.
