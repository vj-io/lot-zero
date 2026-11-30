# Verification results — bugfix-rescore-2026-11-30 (BFS-R1 to BFS-R10)

Run on 2026-11-30 on the working tree of this worktree (nothing committed). Production build, own server on port 3455 only.

## Final checks

| Check | Command | Result |
|-------|---------|--------|
| Types | `pnpm typecheck` | exit 0, no errors |
| Lint | `pnpm lint` | exit 0, no warnings (`--max-warnings 0`) |
| Unit and property tests | `pnpm test` | `Test Files  1 failed \| 127 passed (128)` · `Tests  1 failed \| 1061 passed (1062)` |
| Build | `pnpm build` | exit 0 (one Turbopack warning from `lib/server/kiro-evidence.ts`, already present before this work) |
| Browser tests | `LZ_E2E_BASE_URL=http://localhost:3455 pnpm --filter @lotzero/web test:e2e` | `112 passed (1.2m)`, 0 failed |

**The only failing test is the expected golden failure:** `packages/export/src/golden.test.ts` › "FX-R1: fresh export equals fixtures/golden/scenario-0412.csv". It fails only because the golden CSV still says `Block 12` for TLC-ROM-0412 (BFS-R3). It was not edited, loosened or skipped.
`packages/seed/src/golden.test.ts` passes: `scenario-0412.json` holds no field name, so its golden output did not change.

**Golden patch:** `docs/kiro-evidence/25-golden-patch.diff`. Patch not applied; apply from the repo root with `git apply docs/kiro-evidence/25-golden-patch.diff`. It changes only `fixtures/golden/scenario-0412.csv` (line 2, `Block 12` → `Block 7`). The file has CRLF line endings, so the patch is a git binary patch (base85, ASCII only) and reproduces the regenerated file byte for byte: applied to a `git archive HEAD` copy under /tmp it gives sha1 `68e75a02fa42d176f732b1316564bbed0d860776`, identical to the regenerated CSV. After applying it, `packages/export/src/golden.test.ts` compares against exactly that file.

`git status --short fixtures/golden README.md docs` shows only `?? docs/kiro-evidence/25-golden-patch.diff`.

## Red before green

Unit tests: each finding's new Vitest tests were run before its fix and failed for the stated reason (missing location fields, `Block 12`, absent `exportHeadline` / `groupView` / `formatShrinkPct` / `afterTrace` / `categoryLeads` / `heraldDrafts`, ids and unseparated pounds in sentences), then passed after it.

Browser tests: all ten `apps/web/e2e/rescore-r*.spec.ts` files were written first and run against a production build of the unfixed code (the BFS-R1 ingest change was undone with the replace tool for that build and restored after): `15 failed, 1 passed`. The one pass is the BFS-R8 preservation test (a known lot still requests scope and hold lists). After the fixes: `16 passed`.

| Finding | Failure on the unfixed build |
|---------|------------------------------|
| BFS-R1 | Data gaps contained "receive event evt-csv-… at Lantern Market #07 is missing ship_to" (six such) |
| BFS-R2 | Tile label "Pounds in lot-level scope" |
| BFS-R3 | FDA CSV after the fax contained `Block 12` |
| BFS-R4 | No "Six files generated in …" headline |
| BFS-R5 | Detail heading at y=713 with no scroll; reduced-motion run made no scroll; "Collapse stores" bottom at 1,569 px, below the pane (1,186 px) |
| BFS-R6 | "(ev-04243)" in a gap sentence; `/about` step I had no chat; "CSK products" shown while lots loaded |
| BFS-R7 | No "Page trace request" label |
| BFS-R8 | `GET /api/scope` and `GET /api/export/holds` requested for TLC-NOPE-9999 |
| BFS-R9 | No "Category leads" section |
| BFS-R10 | No "Drafts for N locations — not sent" |

## Earlier assertions changed by design

Edited only where the finding changes the visible text or behaviour: "Exported in" (flow-a, design-review → `export-headline`); id-bearing gap sentences in `trace.test.ts`; the two BFC gap digests in `bfc-core-audit.preservation.test.ts`, now pinning every gap field except `message`. Those structural digests were computed on HEAD's engine extracted to /tmp; its full digest reproduced the old pin `d5a4236644563085`. Also changed: the Tracer mass-balance sentence in `agents.test.ts`, the Auditor note and the Herald assertions in `run.test.ts`, and `shownCounts` in `e2e/helpers.ts`, which now waits for the pounds tile because scope follows the trace (BFS-R8).
