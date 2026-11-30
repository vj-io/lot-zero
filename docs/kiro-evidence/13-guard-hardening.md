# Kiro session 13 — golden guard covers the shell, agents lose free shell, MCP bin launcher (2026-11-30)

A judge review found three gaps: (a) the `guard-golden-fixtures` hook (matcher `write`) never blocked anything in
248 fires and never saw shell commands, although earlier sessions wrote files with `cat > file <<'EOF'`, `perl -pi`,
`sed -i` and Python rewrites; (b) the `edi-necromancer` and `costume-designer` agents had the `shell` tool, which
bypasses their `fs_write` path rules; (c) `pnpm install` printed "Failed to create bin … lotzero-mcp … dist/index.js
ENOENT" twice because `bin` pointed at the not-yet-built bundle.

Kiro CLI 3.7.1 (v3 engine), default agent, headless:
`kiro-cli chat --v3 --no-interactive --trust-workspace --trust-all-tools --output-format stream-json "<prompt>"`.
One session (`sess_511cef65-2316-4ff6-921b-d2d26c8dca00`) in three runs: the task, then two follow-ups resumed with
`--resume-id` after my review. Transcript: `sessions/13-guard-hardening.jsonl.gz` (all three runs).

## Prompts (verbatim)

Run 1:

```
Harden three guard rails in this repository. Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents. The files under fixtures/golden/ must not be changed by you in any way (requirement FX-R1, task FX-9: the golden snapshot is the reference). Cite the requirement IDs FX-R1 / FX-9 (golden guard), GC-R6 / FX-10 (the shared lotzero-mcp server) and EDI- / UI- (the two agents' scopes) in your summary and in test names where they apply. Do not commit, stash, or run git checkout/restore; I review and commit.

Change only these files: .kiro/hooks/guard-golden-fixtures.json (you may add one new file in .kiro/hooks/ if a second hook needs its own file), scripts/hooks/guard-golden.mjs, scripts/hooks/guard-golden.test.mjs, .kiro/agents/edi-necromancer.json, .kiro/agents/costume-designer.json, packages/mcp-server/package.json, and a new packages/mcp-server/bin/lotzero-mcp.mjs. Do not edit README.md, .kiro/README.md or any other doc; instead, list in your final message the exact lines in those docs that become stale.

1. Golden guard must also cover the shell tool (FX-R1). Today the PreToolUse hook .kiro/hooks/guard-golden-fixtures.json has matcher "write" and runs scripts/hooks/guard-golden.mjs, which reads a file path from the event JSON on stdin and exits 2 for paths under fixtures/golden/. It never blocked anything, and earlier sessions wrote files through shell commands (cat > file <<'EOF', perl -pi, sed -i, python rewrites), which the hook never sees. Hook format, matchers and the PreToolUse payload are in docs/build/kiro-facts.md lines 26-50. In earlier transcripts the shell tool's input was {"command": "...", "cwd": "...", "description": "...", "run_in_background": false} (cwd optional), the write tools' inputs were {"path", "text"}, {"path", "oldStr", "newStr"} and {"path"} for append, and the Delete File tool's input was {"targetFile", "explanation"}.
   a. Make the hook fire for the shell tool too (a second hook entry with matcher "shell", or whatever the documented matcher rules support), running the same script.
   b. Shell rule, an allow-list: a shell command that touches the golden folder is allowed only when the whole command is recognised as read-only, and is blocked (exit 2, a clear stderr message saying fixtures/golden/ is protected and what is allowed) otherwise. "Touches" means the command text contains a path segment named golden (fixtures/golden, ./fixtures/golden, an absolute path, or golden/... after a cd), or the tool's cwd is inside fixtures/golden. File names that only contain the word, such as golden.test.ts or guard-golden.mjs, do not count. "Read-only" means every simple command in it (split on |, &&, ||, ; and newlines) starts with one of: cat, head, tail, diff, cmp, grep, rg, wc, ls, stat, file, shasum, sha256sum, md5, or git diff / git show / git log / git status / git ls-files; and the command has no output redirection except 2>&1, >/dev/null and 2>/dev/null, no tee, no command substitution ($( ), backticks, <( )), no xargs, and no write flag such as --output. Everything else that touches golden is blocked, including > and >> redirections, tee, cp, mv, rm, touch, ln, sed -i, perl -i, python or node scripts, pnpm seed, git checkout, git restore, git apply and git stash. A shell command that does not touch golden is always allowed (pnpm test, tsc, etc. must keep working).
   c. Write rule: keep the path check, also read the Delete File tool's targetFile key, and compare case-insensitively (this Mac's file system is case-insensitive, so Fixtures/Golden/x.csv is the same file).
   d. Unit tests in scripts/hooks/guard-golden.test.mjs for both tools, with near-miss cases on both sides: allowed reads (cat, head -5, diff, git diff, a pipe into wc -l, 2>/dev/null) and blocked writes (> and >> redirection, tee, cp, mv, rm, sed -i, git checkout, git restore, cd fixtures && cp x golden/a.csv, cwd inside golden, an allowed command chained with a blocked one, cat with $( ) inside, git diff --output=...), plus commands that only mention golden.test.ts or guard-golden.mjs and must stay allowed. Also a CLI test that pipes a real shell PreToolUse JSON event on stdin and checks exit 2 plus the message. Run them with: pnpm vitest run scripts/hooks

2. Tighten the two custom agents' shell access (EDI- and UI- scopes). .kiro/agents/edi-necromancer.json and .kiro/agents/costume-designer.json have the shell tool, which bypasses their fs_write path rules. Add permissions.rules entries with capability "shell" that allow only the commands each agent needs and deny every other shell command. First check the rule format: docs/build/kiro-facts.md lines 57-100, and fetch https://kiro.dev/docs/custom-agents/configuration-reference.md to confirm how match patterns apply to shell commands (and how compound commands are matched). Derive what each agent needs from what it really ran: the shell commands in docs/kiro-evidence/sessions/07-edi-necromancer-997.jsonl.gz and 08-costume-designer-review.jsonl.gz (gzipped JSON lines; tool calls with kind "execute"). Do not allow commands that write files (perl -pi, sed -i, python rewrites, cat > file): edits must go through the write tool so the fs_write rules apply. Note that packages/x12 has no package.json scripts, so its tests run as pnpm vitest run packages/x12 and the typecheck as pnpm exec tsc -p tsconfig.json; the web app's are pnpm --filter @lotzero/web typecheck and pnpm --filter @lotzero/web lint. Allow git status and git diff for both.

3. pnpm install prints "Failed to create bin ... lotzero-mcp ... dist/index.js ENOENT" twice, because packages/mcp-server/package.json points bin at the not-yet-built bundle (GC-R6, FX-10). Add packages/mcp-server/bin/lotzero-mcp.mjs: a shebang plus a two-line launcher that imports ../dist/index.js and, if the bundle is missing, prints a clear error naming the build command (pnpm --filter @lotzero/mcp-server build) and exits 1. Point bin at it. Leave the build script and .kiro/settings/mcp.json as they are.

When done, run: pnpm vitest run scripts/hooks, pnpm exec tsc -p tsconfig.json, and pnpm install --frozen-lockfile (to show whether the bin warning is gone), and report their count lines. Your final message: what you changed per file, the shell permission format you confirmed (with the doc quote), the test counts, and the stale doc lines.
```

Run 2 (after I reproduced two gaps by piping PreToolUse events into the script):

```
Review of your guard change found two gaps. I reproduced both by piping PreToolUse JSON events into node scripts/hooks/guard-golden.mjs from the repo root. Fix them in scripts/hooks/guard-golden.mjs and add a test for each in scripts/hooks/guard-golden.test.mjs (FX-R1, FX-9). Same rules as before: do not use any kirocrew agent or tool; do not change fixtures/golden/; do not commit; change only those two files. Make the edits with your write tool, not through shell scripts.

1. The seed CLI writes the golden file without naming it. tool_input {"command": "pnpm seed -- --force"} and {"command": "node --import tsx packages/seed/src/cli.ts --force"} both exit 0, yet packages/seed/src/cli.ts:46 writes fixtures/golden/scenario-0412.json (always with --force, and without it when the file is absent). The block message even tells the reader to run pnpm seed -- --force. Treat any shell command that runs the seed CLI (pnpm seed, pnpm run seed, or a path to packages/seed/src/cli) as touching golden, so it is blocked like any other non-read-only command. Reword the message so it says a human regenerates golden with pnpm seed -- --force and the agent must not. Commands that only mention the seed package for reading or testing (cat packages/seed/src/cli.ts, pnpm vitest run packages/seed) must stay allowed.

2. A tool_input that has both a string "command" and a path is routed only to the shell branch, so the path is never checked: {"command": "create", "path": "fixtures/golden/scenario-0412.csv", "file_text": "x"} and {"command": "str_replace", "path": "fixtures/golden/scenario-0412.json", "old_str": "a", "new_str": "b"} exit 0 (that is the older fs_write input shape). Block when either check blocks: the path check on any path key, and the shell rule on the command.

Then run pnpm vitest run scripts/hooks and pnpm exec tsc -p tsconfig.json and report the count lines and what you changed.
```

Run 3 (after a mutation sweep):

```
A mutation sweep over the changed lines of scripts/hooks/guard-golden.mjs (each line deleted alone, then pnpm exec vitest run scripts/hooks/guard-golden.test.mjs) found mutants that no test kills and that would open the guard. The code is right today; the tests do not pin it. Add tests to scripts/hooks/guard-golden.test.mjs that kill each of these, and make the one code change in item 5 (FX-R1, FX-9). Same rules as before: do not use any kirocrew agent or tool; do not change fixtures/golden/; do not commit; change only those two files; edit with your write tool.

1. Line 73 (parts.push(cur) in splitSimple): with it deleted only the last simple command is checked. Kill with a blocked write before an allowed read, e.g. rm fixtures/golden/a.csv && ls, and cp x fixtures/golden/a.csv; cat y.
2. Lines 89 and 91 (unquotedText): with the single-quote close deleted, a command substitution after a single-quoted argument is not seen. Kill with cat 'a' $(cp x fixtures/golden/b) (blocked) and an allowed read with a single-quoted pattern, grep 'x' fixtures/golden/a.csv (allowed).
3. Lines 105 and 107 (bareText): with the quote close deleted, a redirection after a quoted argument is not seen. Kill with grep "x" fixtures/golden/a.csv > fixtures/golden/b.csv and grep 'x' fixtures/golden/a.csv > out.txt (both blocked).
4. Lines 77 and 119 (unbalanced quotes): kill with cp x fixtures/golden/a.csv ' and cat "fixtures/golden/a.csv (both blocked).
5. Fail closed: if the script throws for any reason, node exits 1, and Kiro treats a non-2 exit as a warning, not a block. Wrap the CLI entry so that an unexpected exception writes the message plus the error to stderr and exits 2. Add a CLI test that would fail without it (for example, export the entry as a function that takes the decision function as a parameter, or any other way that makes the throw path reachable from a test without changing the guard's rules).

Then run pnpm vitest run scripts/hooks and pnpm exec tsc -p tsconfig.json and report the count lines.
```

## Credits and activity (from the transcript)

Counted by a script over the `.jsonl` (runs split at `runStarted`; credits = `meteringUsage` in each
`"type":"metadata"` line; "blocked" = a failed tool result whose text says the tool was "intercepted by PreToolUse
hooks before execution"):

```
run 1: session sess_511cef65-2316-4ff6-921b-d2d26c8dca00 credits 5.57 (5.569243044941957) duration 166.9 s, tool calls 11, failed tool results 2, blocked by a PreToolUse hook 0, hook fires {"fsma-vocab-inject":1,"guard-golden-fixtures":1,"guard-golden-fixtures-shell":2}
run 2: session sess_511cef65-2316-4ff6-921b-d2d26c8dca00 credits 3.14 (3.1428701797678276) duration 66.7 s, tool calls 7, failed tool results 1, blocked by a PreToolUse hook 1, hook fires {"fsma-vocab-inject":1,"guard-golden-fixtures-shell":4,"guard-golden-fixtures":4}
run 3: session sess_511cef65-2316-4ff6-921b-d2d26c8dca00 credits 2.82 (2.821076288557214) duration 89.7 s, tool calls 5, failed tool results 0, blocked by a PreToolUse hook 0, hook fires {"fsma-vocab-inject":1,"guard-golden-fixtures-shell":2,"guard-golden-fixtures":3}
total credits 11.53 (11.533189513266999)
```

## What Kiro did

**Run 1.** Read the hook, the script, `docs/kiro-evidence/sessions/07-*.jsonl.gz` and `08-*.jsonl.gz` (to list the
shell commands each agent really ran) and fetched `https://kiro.dev/docs/custom-agents/configuration-reference.md` and
`https://kiro.dev/docs/permissions.md`. It quoted from the permissions page: shell patterns use `*` only ("`**`, `?`,
and character classes are not supported"), compound commands "are split and each sub-command is evaluated
independently", and the order is "deny > ask > allow". Then:

- `.kiro/hooks/guard-golden-fixtures.json`: a second PreToolUse hook `guard-golden-fixtures-shell` with matcher
  `shell`, running the same script. Kiro loads hook files mid-session: the new shell hook fired twice in run 1 after
  the file was written.
- `scripts/hooks/guard-golden.mjs`: the write check also reads `targetFile` (the Delete File tool's key) and compares
  paths case-insensitively (APFS is case-insensitive). The shell rule is an allow-list: a command "touches golden" if
  it has a path segment named `golden`, a glob under `fixtures/`, or a tool `cwd` inside `fixtures/golden`; such a
  command passes only if every simple command (split on `|`, `&&`, `||`, `;`, `&`, newline, quote-aware) starts with
  `cat`, `head`, `tail`, `diff`, `cmp`, `grep`, `rg`, `wc`, `ls`, `stat`, `file`, `shasum`, `sha256sum`, `md5` or
  `git diff/show/log/status/ls-files`, with no redirection except `2>&1`, `>/dev/null`, `2>/dev/null`, and no `$( )`,
  backticks, `<( )`, `--output` or `--pre`. Exit 2 and a message otherwise.
- Both agents: three `shell` rules each, an allow list, a deny of risky patterns (`*>*`, `*$(*`, backtick, `*<(*`,
  `*--output*`, `*--update*`, `-u`), and a deny of `*` whose `exclude` is the allow list (needed because deny beats
  allow). edi-necromancer may run `cd`, `ls`, `cat`, `head`, `tail`, `grep`, `wc`, `git status`, `git diff`,
  `date +%F`, `pnpm vitest run packages/x12*`, `pnpm exec tsc -p tsconfig.json*`; costume-designer the same read
  commands plus `pnpm --filter @lotzero/web typecheck|lint|build*` and `pnpm --filter @lotzero/web exec playwright
  test*`. Kiro left out `perl`, `sed`, `python`, `node`, `curl` and `next start`, which session 07/08 used, because
  they write files or run scripts.
- `packages/mcp-server/bin/lotzero-mcp.mjs` (shebang + existence check + `await import('../dist/index.js')`; three
  lines, Kiro's call) and `bin` pointed at it.
- Run 1 edited the agent JSON and part of the guard through `python3 - <<'EOF'` heredocs, the very pattern the
  judge flagged (allowed: none of it touched `fixtures/golden`).

**Run 2** fixed two gaps I had reproduced (see "What I checked"): a command that runs the seed CLI (`pnpm seed`,
`pnpm run seed`, a path to `packages/seed/src/cli`) now counts as touching golden, and the block message says a human
regenerates golden and "the agent must not"; a `tool_input` that has both a string `command` and a path now gets both
checks. The new shell hook blocked Kiro's own first attempt to append the tests with a heredoc, because the text
contained `fixtures/golden` and `>>`. Tool result (`sessions/13-guard-hardening.jsonl.gz`, run 2):

```
Tool "execute_bash" was intercepted by PreToolUse hooks before execution.

Each <HOOK_INSTRUCTION> block below is a separate request that you must address:

Blocked: fixtures/golden/ is protected (golden reference outputs, FX-R1 / FX-9). Shell commands that touch it must be read-only: …
```

Kiro then made the edit with its write tool, as asked.

**Run 3** added tests that kill the guard-opening mutants from my sweep, and made the CLI fail closed: an exception
in the decision now writes the message plus the error and exits 2 (`main(argv, stdin, env, decide = run, write)`),
because Kiro treats a non-2 exit as a warning, not a block. Kiro also did its own spot check of seven deleted lines.

Kiro changed only the seven owned paths. `fixtures/golden/` is unchanged (`git status --short fixtures` empty).

## What I checked

- **Guard, real CLI.** A probe script fed 14 PreToolUse events (`{hook_event_name, cwd, session_id, tool_name,
  tool_input}` on stdin, `node scripts/hooks/guard-golden.mjs` from the repo root, as the hook runs it). After run 1,
  4 of 14 were wrong: `pnpm seed -- --force` and `node --import tsx packages/seed/src/cli.ts --force` exited 0
  although `packages/seed/src/cli.ts:46` writes `fixtures/golden/scenario-0412.json` (and the block message itself
  recommended `pnpm seed -- --force`), and two write inputs carrying both `command` and `path`
  (`{command: "create", path: "fixtures/golden/…"}`, the older fs_write shape) exited 0 because only the shell branch
  ran. Run 2 fixed both; after runs 2 and 3 the probe gave 14 of 14 as expected (10 blocked writes, 4 allowed reads
  and unrelated commands, among them `pnpm vitest run packages/export/src/golden.test.ts`).
- **Mutation sweep** (`verification-extras/scripts/mutation-sweep.py`, each changed line of
  `scripts/hooks/guard-golden.mjs` deleted alone or its condition flipped, then
  `pnpm exec vitest run scripts/hooks/guard-golden.test.mjs`). After run 2: 98 mutants run, 75 killed, 23 survived.
  Among the survivors were real openings: with `parts.push(cur)` deleted only the last simple command was checked
  (`rm fixtures/golden/a.csv && ls` would pass), with a quote-close deleted a `$( )` or `>` after a quoted argument
  was hidden, and a throw inside the check made node exit 1, which Kiro does not treat as a block. Run 3 added the
  tests and the fail-closed entry. After run 3: 108 run, 89 killed, 19 survived, 0 errors (51 deletions did not
  parse and were not run). The 19: 9 comment or message-text lines (13-15, 45, 53, 82, 97, 132, 189), 2 equivalent
  lines (161 `event = undefined` in a catch, 142 a read-only shortcut that the later read-only check repeats), 1 dead
  fallback (206, the exit code is already 2), 4 quote-copying lines whose deletion only makes the check stricter
  (61, 64, 68, 71), and 3 that a test could still pin: 91 and 107 (a backslash-escaped quote such as
  `cat \' $(cp x fixtures/golden/b) \'` would hide what follows; the current code blocks it) and 125 (`file -C`
  writes a compiled magic file). Left as is: contrived inputs, code correct today.
- **Install warning.** Base commit, fresh `node_modules`, no bundle: `pnpm install --frozen-lockfile` printed
  "Failed to create bin … lotzero-mcp … ENOENT" 2 times. After the change, same state (all `node_modules` removed,
  `packages/mcp-server/dist/` removed): 0 times, and `apps/web/node_modules/.bin/lotzero-mcp` exists. Kiro's own
  install check in run 1 said "Already up to date", so it proved nothing; this one did.
- **Launcher.** With the bundle missing, `apps/web/node_modules/.bin/lotzero-mcp` printed
  `lotzero-mcp: dist/index.js is missing. Build it first: pnpm --filter @lotzero/mcp-server build` and exited 1.
  After `pnpm --filter @lotzero/mcp-server build`, an MCP `initialize` sent through the same shim returned
  `"serverInfo":{"name":"lotzero-mcp","version":"0.1.0"}`.
- **Agents.** The four changed JSON files parse. Whether Kiro enforces the new shell rules is session 14's job
  (`14-guard-probe.md`).
- **Gates** (full logs in the worker's scratch folder): `pnpm typecheck` exit 0, `pnpm lint` exit 0 (eslint `--max-warnings 0`), `pnpm build` exit 0 ("Compiled successfully", 27/27 static pages), `pnpm test` exit 0 with "Test Files  94 passed (94)" and "Tests  852 passed (852)". At the base commit the same suite gave 94 files and 774 tests; the difference, 78, is exactly the growth of `scripts/hooks/guard-golden.test.mjs` from 10 to 88 tests (run alone: "Tests  88 passed (88)").

## Known limits (not fixed, by decision)

The shell rule reads the command text; it cannot see what a program does. These still pass the hook:

- indirection: a script written elsewhere and then run (`node --import tsx /tmp/regen.ts`) that writes golden;
- other ways to start the seed CLI: `pnpm exec tsx packages/seed/src/cli.ts --force`, `pnpm dlx tsx …`,
  `pnpm --filter @lotzero/seed exec tsx src/cli.ts --force`, `cd packages/seed && node --import tsx src/cli.ts --force`
  (all exit 0 from `shellDecision`, checked);
- spellings the shell assembles: `gold""en`, `$'\x67'olden`, `$D/…`.

A structural backstop for these would sit outside the owned paths: the seed CLI refusing `--force` without a TTY,
or a PostToolUse shell hook that fails when `git diff --quiet -- fixtures/golden` does.
