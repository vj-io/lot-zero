# Kiro session 24: first paint budget on the deployed demo (UI-R1.3)

UI-R1.3: "THE landing page SHALL reach first contentful paint in under 3 seconds on a mid-range laptop." Task UI-13: deploy to production, verify the first paint budget, set keep-alive.

## Deploy confirmation

The production deploy is `https://lot-zero.onrender.com` (Render free tier). Its live smoke test is recorded in `docs/kiro-evidence/12-live-smoke.md` (all 8 checks passed). Re-checked for this task with `curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" --max-time 90 https://lot-zero.onrender.com/api/network`, which printed `200 1.213767`.

## Keep-alive

`.github/workflows/keep-alive.yml` runs on cron `*/10 * * * *` and on `workflow_dispatch`. On `ubuntu-latest`, with a 3 minute job timeout, it runs `curl -fsS --max-time 90` against `https://lot-zero.onrender.com/api/network`. Render's free tier spins a web service down after 15 minutes without traffic, so a ping every 10 minutes keeps the instance warm and visitors should not meet a cold start. GitHub scheduled workflows can be delayed, so this lowers the cold-start risk and does not remove it.

## Measurement

`scripts/fcp-live.mjs` (plain Node ESM, Playwright 1.64.1 loaded from `apps/web`). Budget 3000 ms. After a warm-up request and one first visit, it makes 5 runs per page and profile (`FCP_RUNS` to change). Each run uses a fresh browser context with an empty cache and reads `first-contentful-paint` from `performance.getEntriesByType('paint')` after load. Profiles: no CPU throttle, and CPU 4x through CDP `Emulation.setCPUThrottlingRate {rate: 4}`. The pure part (`median`, `verdict`) is tested in `scripts/fcp-live.test.mjs` (2 tests passed with the repo's vitest).

Command: `node scripts/fcp-live.mjs`. Output, unedited:

```
LOT ZERO first contentful paint: https://lot-zero.onrender.com (UI-R1.3, budget 3000 ms)
Date: 2026-11-30T11:16:22.926Z
Machine: Intel(R) Core(TM) i9-9880H CPU @ 2.30GHz, 16 cores, darwin x64, node v26.7.0
Warm-up GET /api/network: HTTP 200 in 536 ms
first visit (may be cold) /: FCP 1004 ms
warm / [no CPU throttle]: runs 956, 1116, 840, 1164, 936 ms; median 956 ms; PASS (budget 3000 ms)
warm / [CPU 4x]: runs 1316, 1252, 1300, 1152, 968 ms; median 1252 ms; PASS (budget 3000 ms)
warm /seance [no CPU throttle]: runs 1032, 1012, 1052, 1028, 1420 ms; median 1032 ms; PASS (budget 3000 ms)
warm /seance [CPU 4x]: runs 1636, 1228, 1664, 1240, 1108 ms; median 1240 ms; PASS (budget 3000 ms)
RESULT: PASS
```

The warm-up took under 10 s and the first visit did not show a cold start (the instance was already warm), so there are no separate cold numbers to report.

## Caveats

- This machine is not a mid-range laptop: it is the 16-core i9 listed above. CPU 4x throttling is a conservative stand-in, not a measurement on real mid-range hardware.
- The network path to Render is from this machine and its connection, at the time shown. Visitors on other networks will see different numbers.
- The result is one run of the script on one day. The keep-alive keeps the instance warm; a cold start after idle is not covered by these numbers.

## Verdict for UI-R1.3

PASS. Every warm median for `/` and `/seance` is under 3000 ms in both profiles; in the CPU 4x profile they are 1252 ms and 1240 ms. UI-13 is ticked.

## Session record (written by the orchestrator after the session)

Default agent, `--mode spec`, kiro-cli 3.7.1, v3 engine, headless, local, on the existing `haunted-map-ui` spec. Raw transcript: `sessions/24-first-paint.jsonl.gz` (session `sess_3de8ad1c-8adb-4258-b4f9-3ecd374171d0`). Everything above this section was written by Kiro.

From the transcript:

- Credits (`meteringUsage`, `"type":"metadata"` line): **5.95** (5.9450904444444435). Turn duration 151,122 ms. One run, no resume needed (spec mode went straight to task execution because requirements, design and tasks already existed). Stderr empty.
- Spec workflow: `task_status`, then one `Sub-agent: spec-task-execution` for UI-13, which marked the task `[-]` in progress, wrote `scripts/fcp-live.mjs`, `scripts/fcp-live.test.mjs` and this file, ran the test and the script, and replaced the line with `[x] ... (evidence: docs/kiro-evidence/24-first-paint.md)`.
- Hooks fired: `guard-golden-fixtures` 4, `guard-golden-fixtures-shell` 4, `spec-drift-check` 1, all status `completed`, none blocked. `writeup-ledger` (PostTaskExec) did not fire, as in earlier sessions; the ledger row was added after the session with `scripts/hooks/append-ledger.mjs`.
- Kiro's run command was `node scripts/fcp-live.mjs 2>&1 | tee /tmp/fcp-out.txt; echo "exit ${PIPESTATUS[0]}"`; the shell is zsh, where `PIPESTATUS` is empty, so its exit code printed blank (Kiro said so). The orchestrator's re-run below records the exit code.
- Outside the four paths it was given, Kiro left two files: `/tmp/fcp-out.txt` (the tee copy of the output above, same `Date:` line) and `.kiro/specs/haunted-map-ui/tasks.meta.json` (written by the spec task tool; Kiro reported it). Both were removed. The meta file's content, for the record:

```json
{
  "pbtResults": {},
  "executionHistory": {
    "UI-13 Deploy to production; verify first paint budget; set keep-alive. _(UI-R1.3)_": [
      {
        "executionId": "575bcf0a-aa47-476c-8cf9-cf0704906a4e",
        "chatSessionId": "sess_3de8ad1c-8adb-4258-b4f9-3ecd374171d0",
        "timestamp": 1796037345452
      }
    ]
  }
}
```

### Orchestrator's checks

- Script read in full: it loads `@playwright/test` from `apps/web` with `createRequire`, applies the CDP CPU throttle before `page.goto`, opens a fresh context per run, and reads `first-contentful-paint` from the paint timeline. No dependency was added. Positive controls: all 20 measured runs plus the first visit produced a number (a run with no paint entry would be dropped and an all-empty cell is `FAIL`); the CPU 4x median is higher than the unthrottled one for both pages in both runs (Kiro's and the re-run below), which fits the throttle reaching the page, though the gap for `/seance` in the re-run (1244 vs 1284 ms) is within run-to-run noise; `scripts/fcp-live.test.mjs` asserts `verdict(3000)` is `FAIL`, so the verdict can fail.
- Independent re-run by the orchestrator, about two minutes after Kiro's, with the machine load recorded (other agents were running on this machine). `{ uptime; node scripts/fcp-live.mjs; echo "exit=$?"; uptime; }`, output unedited:

```
load before: 16:48  up 3 days,  5:04, 1 user, load averages: 6.00 6.07 5.67
LOT ZERO first contentful paint: https://lot-zero.onrender.com (UI-R1.3, budget 3000 ms)
Date: 2026-11-30T11:18:11.426Z
Machine: Intel(R) Core(TM) i9-9880H CPU @ 2.30GHz, 16 cores, darwin x64, node v26.7.0
Warm-up GET /api/network: HTTP 200 in 1246 ms
first visit (may be cold) /: FCP 1352 ms
warm / [no CPU throttle]: runs 1524, 2372, 1152, 932, 1064 ms; median 1152 ms; PASS (budget 3000 ms)
warm / [CPU 4x]: runs 1068, 1132, 1752, 1532, 1476 ms; median 1476 ms; PASS (budget 3000 ms)
warm /seance [no CPU throttle]: runs 1508, 1244, 984, 1360, 1036 ms; median 1244 ms; PASS (budget 3000 ms)
warm /seance [CPU 4x]: runs 992, 1044, 1284, 1404, 1564 ms; median 1284 ms; PASS (budget 3000 ms)
RESULT: PASS
exit=0
load after: 16:48  up 3 days,  5:05, 1 user, load averages: 4.90 5.78 5.58
```

- Cold start: neither run met one (warm-up 536 ms and 1246 ms, both under the 10 s cold threshold); the instance was already up (the keep-alive pings it every 10 minutes). A cold first paint after 15 minutes idle was not measured, so these numbers say nothing about it.
- Not checked: real mid-range laptop hardware (the 4x throttle is the stand-in), other networks, whether the GitHub keep-alive schedule actually ran on time (only the workflow file was read), and transferred bytes per run (the script does not record them; the empty cache rests on each new Playwright browser context starting with its own empty cache).
- Decision: UI-13 stays ticked. Both runs pass UI-R1.3 in both profiles, the highest median being 1476 ms (`/`, CPU 4x, re-run) against the 3000 ms budget.

### Prompt (verbatim)

```text
Session 24. Execute task UI-13 of the existing spec .kiro/specs/haunted-map-ui through the spec workflow: "Deploy to production; verify first paint budget; set keep-alive. (UI-R1.3)". The requirements and design are already approved; do not rewrite them. Cite UI-R1.3 in every task you add or tick.

UI-R1.3 (.kiro/specs/haunted-map-ui/requirements.md line 12): "THE landing page SHALL reach first contentful paint in under 3 seconds on a mid-range laptop."

State of the three parts:
1. Deploy: the app is live at https://lot-zero.onrender.com (evidence: docs/kiro-evidence/12-live-smoke.md). Confirm it answers.
2. Keep-alive: .github/workflows/keep-alive.yml exists. Read it and state what it pings and how often.
3. First paint: no measurement exists. scripts/smoke-live.mjs only times the HTTP response, which is not first contentful paint.

Do this for part 3:
- Add scripts/fcp-live.mjs (plain Node ESM, like scripts/smoke-live.mjs). @playwright/test 1.64.1 is a devDependency of apps/web only and pnpm does not hoist it, so load it with createRequire from apps/web/package.json. Do not add or change any dependency. The Chromium build for that version is already installed.
- Base URL from argv[2] or FCP_URL, default https://lot-zero.onrender.com. Budget 3000 ms, taken from UI-R1.3.
- First a warm-up: GET /api/network once and record its total time. Then measure the first browser visit to / on its own and label it "first visit (may be cold)".
- Then, on the warm instance, N runs (default 5) for each of / and /seance, each run in a fresh browser context (empty cache). Read first-contentful-paint from performance.getEntriesByType('paint') after the page loads. Do two profiles: no CPU throttle, and CPU 4x slower through a CDP session (Emulation.setCPUThrottlingRate rate 4), because this machine is not a mid-range laptop and 4x is the conservative stand-in.
- Print, per page and profile, every run's FCP, the median, and PASS or FAIL against the budget; also print the warm-up time, the first-visit FCP, the machine (os.cpus()[0].model, core count) and the date. Exit 1 if any median misses the budget. Keep the pure part (median and verdict) exported and add a small scripts/fcp-live.test.mjs for it (vitest picks up scripts/**/*.test.mjs).
- Run it once: node scripts/fcp-live.mjs. If the warm-up or the first visit shows a cold start (warm-up over 10 s), say so and report both the cold and the warm numbers.
- Write the result into docs/kiro-evidence/24-first-paint.md: the command, the full printed output, the machine and network caveat, and the verdict for UI-R1.3. Numbers come from the output only, never typed from memory.
- Tick UI-13 in .kiro/specs/haunted-map-ui/tasks.md only if every warm median for / and /seance in the CPU-4x profile is under 3000 ms; append " (evidence: docs/kiro-evidence/24-first-paint.md)" to the line. If the budget is missed, leave it unticked and say why in the evidence file.

Write only these paths: scripts/fcp-live.mjs, scripts/fcp-live.test.mjs, docs/kiro-evidence/24-first-paint.md, .kiro/specs/haunted-map-ui/tasks.md. fixtures/golden/ must not be changed. Do not commit, push or deploy. Never run git stash in any form. Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
```
