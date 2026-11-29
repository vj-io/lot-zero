# Brief — worker `hooks`: helper scripts for the Kiro hooks

Read `docs/build/CONTRACT.md` first (binding). Read `.kiro/README.md` (hook intent table) and every file
in `.kiro/hooks/`. You own `scripts/hooks/**` only (do **not** edit `.kiro/` in this task).

Write four dependency-free Node ESM scripts (Node ≥ 22, no npm packages), each with a Vitest test file
beside it (`scripts/hooks/<name>.test.mjs`, run with `pnpm vitest run scripts/hooks`):

1. `guard-golden.mjs` — blocks writes under `fixtures/golden/`. The hook input format is not verified,
   so accept the target path from any of: `argv[2]`; a JSON object on stdin with a path under any of the
   keys `path`, `file_path`, `filePath`, `file`, `target`, or nested in `tool_input`/`input`/`args`/
   `toolInput`; or env `KIRO_FILE`. Normalise (`path.resolve` against `process.cwd()`), and if the resolved
   path is inside `<repo>/fixtures/golden/` (repo = the directory containing this script's `../..`),
   print `Blocked: fixtures/golden/ is protected (golden reference outputs). Regenerate with pnpm seed -- --force by hand.`
   to stderr and exit **2**; else exit 0. Must not be fooled by `..` segments, `./` or a trailing slash.
   Empty/garbage stdin → exit 0 (nothing to guard).
2. `check-task-cites-requirement.mjs` — reads the task text (argv joined, else stdin, else env
   `KIRO_TASK`) and exits 2 with a clear message unless it contains a requirement ID matching
   `/\b(TE|EDI|FAX|FX|UI|RR|GC|SCAF|SEED)-R?\d+(\.\d+)?\b/`; exit 0 otherwise.
3. `run-pbt-for-file.mjs <file>` — maps `packages/<pkg>/src/...` to `pnpm vitest run packages/<pkg> -t ''`
   restricted to that package's `*.pbt.test.ts` files (use `pnpm vitest run packages/<pkg>/src --dir . pbt`
   or an equivalent filter you have verified works with Vitest 5.1.2), streams output, exits with Vitest's
   exit code; files outside x12/trace/export → print "no property suite for <file>" and exit 0. Test it by
   asserting the command it would build (export a `buildCommand(file)` function and guard the spawn with
   an `import.meta.url` main check) rather than spawning Vitest inside Vitest.
4. `append-ledger.mjs` — appends one Markdown table row to `docs/KIRO_LEDGER.md`: date (ISO, UTC), spec,
   task, requirement IDs found in the task text, tests added count. Inputs from argv flags
   (`--spec --task --tests`) or a JSON object on stdin with the same keys. Creates the file with a header
   (`| Date | Spec | Task | Requirement IDs | Tests added | Notes |`) if absent. The test must write to a
   temporary copy via an env override (`LEDGER_PATH`), never the real ledger.

Each test file covers the exit codes and edge cases above (including `fixtures/golden/../golden/x.json`,
`fixtures/goldenX/a.json` → allowed, a path outside the repo → allowed). Keep each script under ~80
lines. When done, run `pnpm vitest run scripts/hooks` and report per the contract.
