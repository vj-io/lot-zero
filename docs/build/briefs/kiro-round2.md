# Brief — Kiro round 2 workers (judge-review fixes, done by Kiro)

You orchestrate one or more **real Kiro CLI sessions** that do a piece of product work, verify what Kiro did, and
commit it. The work itself is Kiro's: you write the prompt, launch Kiro, read its transcript, check the result, and
only fix by hand what Kiro could not (say so). The point is legitimate, high-impact use of the hackathon's Kiro credits
with full evidence. Your final message is your report.

## Your checkout

- You get a git worktree that the orchestrator created for you at a pinned base commit (your prompt names the path,
  branch and base SHA). First step: `git -C <wt> rev-parse HEAD` must equal the base SHA; if not, stop and report.
- Work only inside your worktree. Never touch `/Users/mac/Documents/Projects/kiro/lot-zero` (the main checkout) or
  another worker's worktree. Run `pnpm install --frozen-lockfile` in your worktree once (its own `node_modules`; never
  link or copy another checkout's). Build the MCP bundle before any Kiro session that uses MCP:
  `pnpm --filter @lotzero/mcp-server build`.
- You own only the paths your prompt lists. A change Kiro makes outside them: revert it and report it.

## Running Kiro (kiro-cli 3.7.1, v3 engine)

```bash
cd <wt>
kiro-cli chat --v3 --no-interactive --trust-workspace --trust-all-tools [--agent <name>] [--mode spec] \
  --output-format stream-json "<prompt>" < /dev/null > <scratch>/<NN>-<name>.jsonl 2> <scratch>/<NN>-<name>.err
```

- Start it with the Bash tool's `run_in_background`; you are notified when it exits. Check once soon after that the
  `.jsonl` grows. Do not poll in a loop.
- `--agent` selects the mode and wins over `--mode`. Spec mode pauses after requirements even headless: resume with
  `kiro-cli chat --v3 --no-interactive --trust-workspace --trust-all-tools --resume-id <sessionId> --output-format
  stream-json "Requirements approved. Continue: design, then tasks, then implement every task." < /dev/null >> ...`
  (the session id is in the `.jsonl`). Repeat until the tasks are done.
- Every prompt says: "Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task
  sub-agents." (Crew agents are installed globally on this machine; delegating to them failed before and leaves no
  transcript.)
- Every prompt names the requirement IDs to cite (the `spec-drift-check` hook blocks tasks without one) and says that
  `fixtures/golden/` must not be changed by the agent.
- Ports: never use 3412, 3413, 3430 or 5476. If Kiro or you run Playwright, start your own `next start -p <your port>`
  and set `LZ_E2E_BASE_URL=http://localhost:<your port>`. Stop every server you start.
- Kiro credits: spend for real work only. No retries of a session that already succeeded, no exploratory chats.

## Evidence

- Save every transcript as `docs/kiro-evidence/sessions/<NN>-<name>.jsonl.gz` (gzip the `.jsonl`) using the session
  numbers your prompt assigns. A resumed session appends to the same file.
- Write a short evidence note `docs/kiro-evidence/<NN>-<name>.md`: the prompt (verbatim), what Kiro did (quote the
  transcript: tool calls, hook fires, blocks, findings), the credits it reported (`meteringUsage` in the `"type":"metadata"`
  line), and what you checked. Numbers come from the files, never typed from memory.
- Commit with explicit paths (never `git add -A`/`.`), message `kiro(<agent or mode>): <what>` and the trailers
  `Built-with: Kiro CLI` and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push; the orchestrator
  merges and pushes.

## Verification before you report

In your worktree: `pnpm typecheck`, `pnpm lint`, `pnpm test` (read the count lines: files and tests passed/failed), and
`pnpm build`. If you touched UI, also Playwright against your own port. Write each command's full output to a log file
in your scratch folder and filter the file afterwards. A failing gate is fixed (by Kiro if possible) before you report.

## Report (your final message)

Commits (hash + subject), sessions run (file, agent/mode, credits, outcome), what Kiro found or changed, what you had
to do by hand and why, gate count lines, anything not done, and any background process still running (there should be
none).
