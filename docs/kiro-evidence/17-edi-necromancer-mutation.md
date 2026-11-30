# Kiro session 17 — edi-necromancer mutation sweep of the X12 parser and asnToEvents (2026-11-30)

Custom agent `edi-necromancer` (`.kiro/agents/edi-necromancer.json`: tools read, write, shell; writes allowed only to `packages/x12/**`, `samples/**`, `docs/PBT_FINDINGS.md`), kiro-cli 3.7.1, v3 engine, `--agent edi-necromancer`, headless. Ran after the session 16 commit, so the sweep covers the fixed parser. Raw transcript: `sessions/17-edi-necromancer-mutation.jsonl.gz` (session `sess_35f99cad-67a9-4b26-a51b-65e0dbd17fa6`). Result: `docs/PBT_FINDINGS.md`, section "2026-11-30 — X12 856/850 parser and asnToEvents mutation sweep (Kiro session, edi-necromancer)".

From the transcript:

- Credits (`meteringUsage`): **39.72**. Turn duration 3,260,819 ms. Run status `success`, `end_turn`.
- Hooks fired: `fsma-vocab-inject` 1 (UserPromptSubmit), `guard-golden-fixtures` 5 (one per `Write File` call, none blocked), `pbt-on-parser-save` 4 (PostFileSave on the new files under `packages/x12/src`).
- Tool calls: 38 shell commands (2 ended with a non-zero exit after printing their output), 5 file writes. The mutants ran through a runner script the agent wrote under `packages/x12/.mutation/` (one mutant at a time on the real file; `perl -e 'alarm 180; exec @ARGV' pnpm vitest run packages/x12`, output to a file; restore with `git checkout -- <file>` and an abort unless `git diff --quiet` and a byte comparison both pass; a suite error is counted apart from a kill). The folder was deleted at the end.
- No `git stash`, `pkill` or `killall` command in the transcript (the prompt forbade them; the only matches are in the agent's final message saying it did not use them).

## Prompt (verbatim)

```text
Run a mutation sweep on the X12 856/850 parser and the 856-to-events mapping, then harden the property tests against every surviving mutant. You did the same for the 997 work (docs/PBT_FINDINGS.md, "X12 997 acknowledgment properties"); this time the target is the parser itself, which has just been changed by the bugfix spec .kiro/specs/bugfix-core-audit-2026-11-30 (read its requirements BFC-R1..R4, BFC-R9).

Files under test (the real files, not copies): packages/x12/src/delimiters.ts, tokenize.ts, envelope.ts, common.ts, asn856.ts, po850.ts, canonical.ts (asnToEvents), and parseX12 in index.ts. Tests: everything in packages/x12 (pnpm vitest run packages/x12).

Method:
1. Before the first mutant, run pnpm vitest run packages/x12 and record the pass count. It must be green.
2. Write at least 40 single, deliberate, non-trivial mutants across those files, each a realistic bug: an off-by-one in an ISA position or SE/CTT count, a flipped or dropped guard, a swapped field (SF and ST, BSN02 and BSN03, SN102 and SN103, HL01 and HL02), a constant changed (the 106-character ISA length, the 13-digit GLN rule, the UL qualifier, the -08:00 offset, a date bound), a skipped warning, the lot inheritance or extra-lot rule removed, the zero-quantity rule removed, the sender or ST02 dropped from the event id, tlc_source taken from ship-from again, and so on. Cover every requirement EDI-R1.1-R1.3, EDI-R2.1-R2.2, EDI-R3.1-R3.4, EDI-R4.1, EDI-R5.1-R5.2 and every BFC rule that lives in packages/x12.
3. Apply one mutant at a time to the real file, run pnpm vitest run packages/x12, record KILLED (a test failed) or SURVIVED, then restore the file exactly and confirm with git diff --quiet -- <file> before the next mutant. Never leave a mutant on disk, never run two at once. A mutant that would loop forever (a deleted loop increment) can hang the run; run each test command as perl -e 'alarm 180; exec @ARGV' pnpm vitest run packages/x12 and count a timeout as killed-by-hang. Do not pipe the test run through head or any filter that can exit early while a mutant is on disk; write its output to a file under packages/x12/.mutation/ (delete that folder at the end) and read the file.
4. For each survivor, decide whether it is equivalent (no input can tell it apart; argue it in one or two sentences) or a test gap. For every non-equivalent survivor, add a property with fast-check in packages/x12/src/x12.pbt.test.ts (or a new packages/x12/src/*.pbt.test.ts) that kills it. Prove it: re-apply that mutant and watch the new property fail, restore, watch it pass. Each property cites the EDI- or BFC- requirement it checks in its test name, and has a positive control (a counter or assertion that the interesting branch ran in a non-zero number of cases), so it cannot pass vacuously.
5. If a property finds a real bug in the shipped code, record the shrunk counterexample, fix the code (not the property), and say so.
6. Append the result to docs/PBT_FINDINGS.md under a new heading "## 2026-11-30 — X12 856/850 parser and asnToEvents mutation sweep (Kiro session, edi-necromancer)": the baseline count, a table of every mutant (file:line, the change, KILLED by which test or SURVIVED, equivalent or the new property that kills it), the new properties, any real counterexample, and an honest note on whether a unit test would have caught each gap. Append only; do not change earlier sections.
7. Finish with pnpm vitest run packages/x12 and git status --short. Only packages/x12/** and docs/PBT_FINDINGS.md may differ; every file under test must be byte-identical to its committed version unless you fixed a real bug in step 5.

Rules: your write permissions are packages/x12/**, samples/** and docs/PBT_FINDINGS.md; do not try to write anywhere else. Never run git stash or git stash pop (the stash stack is shared with other worktrees of this repository): to restore a file use git checkout -- <file> or copy it back from a copy you made under packages/x12/.mutation/. Never run pkill or killall, and do not start background jobs. fixtures/golden/ must never be changed. Never weaken an existing test or property. No git commit, no git push. Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents.
```

## Kiro's final message (unedited)

The mutation sweep found no bug in the shipped code. It did find 88 gaps in the tests, and I closed all of them with 37 new tests. `pnpm vitest run packages/x12` was green at the start (8 files, 114 tests) and is green now (11 files, 151 tests). The eight files under test are byte-identical to HEAD.

I ran 184 mutants plus one control (a string replaced by itself, which must survive and did). Only `packages/x12/**` and `docs/PBT_FINDINGS.md` were touched, plus a throwaway `.mutation/` folder that I deleted. `docs/kiro-evidence/15-fda-auditor-core-findings.md` also shows as modified in `git status`, but it was already modified before I started and I did not touch it.

| Outcome | Count |
|---|---|
| Killed by the existing tests | 89 |
| Survived, test gap, now killed by a new property | 88 |
| Survived, equivalent | 7 |

- **Gaps:** I re-applied each gap mutant against only the new test files and each one failed there.
- **Equivalent survivors:** D10, C09, K05, K07, K19, I09, I14. The argument for each is in the table. For K05 and K07 I also checked exhaustively that removing the day or month check never changes the result.
- **Hang:** no mutant hung. Removing the HL cycle check (A49) crashed the worker by exhausting the heap, which I counted as killed.
- **New tests:** three property files (`x12-mutation-env`, `x12-mutation-asn`, `x12-mutation-canonical`, all `.pbt.test.ts`) and a shared builder, `testing/mut-doc.ts`. Each test name cites an EDI- or BFC- requirement and has a positive control (the interesting branch must run in at least one case).
- **Weakest areas:** the envelope error positions, duplicate-segment rules, lot inheritance (including the BFC-R3 nearest-ancestor and extra-shipment cases), event-id sensitivity per field, and the date, product and GLN boundaries.
- **Flaky control, fixed:** one date-oracle control failed once in ten runs. I pinned one example per branch, and the new set then passed 40 runs in a row.
- **Not a bug:** `x12DateTime` rejects years 0000 to 0099, as a side effect of `Date.UTC`. The new calendar oracle pins that behaviour with a comment.

The appended section in `docs/PBT_FINDINGS.md` has the baseline count, all 185 mutants (file:line, change, KILLED by which test or SURVIVED with its resolution), the new properties, and a note on whether a unit test would have caught each gap. It is appended only; no earlier section changed.

I made no commit or push, left `fixtures/golden/` alone, and did not use `git stash` or any kirocrew agent.

---

## What the orchestrator checked (Claude Code, not Kiro)

1. **Nothing left mutated, nothing outside the allowed paths.** After the run, `git status` showed only `docs/PBT_FINDINGS.md` (264 lines added, 0 removed: append only), three new property files and one new test builder in `packages/x12/src`. The eight files under test are unchanged against the session 16 commit (no `M` entry), `packages/x12/.mutation/` is gone, `git stash list` is empty, and no vitest process was left running.
2. **Independent re-check of the "test gap" verdicts.** Seven of the 88 gap mutants (D02, T04, E13, A13, K15, K26, K40: one or more per file, including the BFC-R1, R2 and R3 rules) were rebuilt from the table and run with `verification-extras/scripts/mutation-sweep.py --mutant`, each twice: against the 8 test files that existed before the session, and against the 3 new property files only. All 7 survived the old files and were killed by the new ones (baseline green before each run; every file restored and its SHA-1 compared afterwards). The agent's runner also counted suite errors (a mutant that breaks compilation) apart from kills; its summary line reads `suiteErr 0`.
3. **Flakiness.** The three new property files ran 10 times with fresh random seeds (`fc.configureGlobal` sets only `numRuns`): 10 of 10 runs passed, 37 tests each.
4. **Gate** (logs in the worker's scratch folder): `pnpm typecheck` exit 0, `pnpm lint` exit 0, `pnpm test` exit 0 with **112 test files passed, 893 tests passed** (109 / 856 after session 16, plus the 3 files and 37 tests added here), `pnpm build` exit 0.
