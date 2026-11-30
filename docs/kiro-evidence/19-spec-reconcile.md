# Kiro session 19: spec task reconcile (2026-11-30)

Every `.kiro/specs/*/tasks.md` was checked against the code on branch `kiro-web/spec-reconcile`, cut from main at `bd63952`. The unticked `- [ ]` lines were fax-ingest FAX-4, FAX-6, FAX-8, FAX-10; haunted-map-ui UI-13; recall-action-pack 12 to 16; trace-engine SCAF-1 to SCAF-3. That is 13 tasks, and fax-ingest was not in the suspect list. Every other tasks.md had none.

## Auditor status

The `fda-auditor` agent (`.kiro/agents/fda-auditor.json`) could not run. The sub-agent registry in this session answered `Agent 'fda-auditor' not found in registry`, so the lotzero MCP tools could not be driven through it. `packages/mcp-server` was built (`pnpm --filter @lotzero/mcp-server build` succeeded) but nothing could call it as the auditor. Rule applied: a task that claims a trace or FDA export requirement and was not confirmed by the auditor stays unticked. Tasks treated as FSMA-claiming: RA 12, 13, 14 (hold list and pull table data derived from the trace; task 13 cites FX-R7.1) and SCAF-2 (TE-R2, TE-R3 unit and mass handling). The other tasks cite only UI, ingest, tooling or verification requirements.

## Table

| Spec | Task | Result | Evidence or missing part | Auditor verdict |
|------|------|--------|--------------------------|-----------------|
| fax-ingest | FAX-4 | ticked | `apps/web/components/intake/Intake.tsx` `FaxCard`: `<img>` of the upload, `ReviewField` confidence chip and low-confidence flag (`apps/web/components/intake/ReviewField.tsx`), "Discard this extraction" button. Flag and correction are exercised by `apps/web/e2e/flow-b.spec.ts` test "FAX-R2.1, FAX-R3, EDI: 856 + corrected fax + CSV → new marks on the map and higher counts" (not run here). The fax discard button has no test of its own. | not asked (no FSMA claim) |
| fax-ingest | FAX-6 | gap | Rendered PNG exists (`samples/fax_coa_synthetic.png`, made by `packages/ingest/scripts/render-fax.mjs`). The "record one real extraction" half is missing: `fixtures/fax/sample-extraction.json` says in `_comment` it is "Hand-written ... NOT a recorded model output". | not asked |
| fax-ingest | FAX-8 | ticked | `apps/web/components/intake/Intake.tsx` `CsvCard`: column mapping table, preview of first rows, role=alert naming unmapped required fields, Confirm disabled while `missing.length > 0`. Tests: `apps/web/app/api/ingest/csv/route.test.ts` "FAX-R3.3: unmapped required field blocks confirmation and is named"; `packages/ingest/src/csv.test.ts` "FAX-R3.3: names missing required fields per CTE". | not asked |
| fax-ingest | FAX-10 | ticked | `packages/ingest/src/chat/signature.ts` (HMAC-SHA256, `timingSafeEqual`). Tests: `apps/web/app/api/ingest/chat/whatsapp/route.test.ts` "CHAT-R6.5: 401 BAD_SIGNATURE with the inbox unchanged"; `apps/web/app/api/ingest/chat/telegram/route.test.ts` "CHAT-R6.4: 401 BAD_SIGNATURE with the inbox still empty". | not asked |
| haunted-map-ui | UI-13 | gap | Deploy: `docs/kiro-evidence/12-live-smoke.md` (live run, all 8 checks pass at https://lot-zero.onrender.com). Keep-alive: `.github/workflows/keep-alive.yml` (curl every 10 minutes). First paint: **no evidence**. UI-R1.3 asks for first contentful paint under 3 s. `scripts/smoke-live.mjs` times the HTTP response of `GET /` (368 ms in that run), which is not first contentful paint, and no Playwright or Lighthouse test measures FCP. | not asked |
| recall-action-pack | 12 | gap | Code and tests exist (`apps/web/lib/ui/api.ts`; `apps/web/lib/ui/api.test.ts` "RA-R7.3: holds-csv GETs /api/export/holds with format=csv when there is no session" and the `getHoldLists` cases), subtasks 12.1 and 12.2 are `[x]`. Left unticked only because the auditor could not run. | not run: `fda-auditor` not in registry |
| recall-action-pack | 13 | gap | Code exists: `apps/web/components/seance/ExorcisePanel.tsx` (`HOLD_TITLE`, `HOLD_KINDS`, `Promise.all`), subtask 13.1 is `[x]`. Left unticked only because the auditor could not run (task cites FX-R7.1). | not run |
| recall-action-pack | 14 | gap | Code exists: `apps/web/components/seance/PullTable.tsx` (caption "Who pulls what", `scope="col"`, "pounds incomplete"), wired in `apps/web/components/seance/Workspace.tsx`; subtasks 14.1, 14.2 are `[x]`. Left unticked only because the auditor could not run. | not run |
| recall-action-pack | 15 | ticked | `apps/web/e2e/flow-a.spec.ts` (five export items, "Hold lists · per store (CSV + printable)", "Download printable hold lists" file check); `apps/web/e2e/a11y.spec.ts` test "RA-R9.7: workspace with the pull table and the hold lists card has no serious or critical violations" inside the per-theme `axe · <theme>` loop. Playwright was not run in this sandbox; the specs exist and assert the stated outcome. | not asked (accessibility and e2e) |
| recall-action-pack | 16 | ticked | Commands below: `pnpm typecheck` and `pnpm lint` exit 0 and `pnpm test` passes (the task's `vitest run`, `tsc -p tsconfig.json`, web typecheck and web lint). RA-R10.1: `git show 48d6eae --stat` and `git show 6843ae1 --stat` touch no `package.json` or `pnpm-lock.yaml`. RA-R10.2: no commit after `48d6eae~1` touches `fixtures/golden`. | not asked (verification) |
| trace-engine | SCAF-1 | ticked | `.kiro/steering/tech.md` pinned versions match `package.json` files (next 16.4.6, react 19.3.1, typescript 6.0.3, zod 4.6.7, fast-check 4.11.0, vitest 5.1.2, @playwright/test 1.64.1, and the rest). `tsconfig.base.json` has `strict` and `noUncheckedIndexedAccess`; `apps/web/eslint.config.mjs` loads jsx-a11y strict; `apps/web/playwright.config.ts`; `vitest.config.ts`. | not asked |
| trace-engine | SCAF-2 | gap | Code and tests exist: `packages/core/src/units.ts` and `packages/core/src/units.test.ts` ("converts LB, KG and OZ directly", "needs the product master for CA and EA", "rejects unknown units"), Zod schemas in `packages/core/src/model.ts`, `packages/core/src/result.ts`. Left unticked only because the auditor could not run (TE-R2, TE-R3). | not run |
| trace-engine | SCAF-3 | ticked | All four scripts exist in `scripts/hooks/` with tests: `guard-golden.test.mjs` "CLI exits 2 with the protection message on stderr"; `check-task-cites-requirement.test.mjs` "CLI exits 2 with no ID and 0 with one"; `run-pbt-for-file.test.mjs` "finds only *.pbt.test.ts, recursively"; `append-ledger.test.mjs` "builds an ISO UTC row with unique requirement IDs". They are wired in `.kiro/hooks/*.json`. | not asked |

## Known gaps

1. fax-ingest FAX-6: no recorded real model extraction; the fixture is hand-written.
2. haunted-map-ui UI-13: no first contentful paint measurement against the 3 s budget (UI-R1.3). Deploy and keep-alive parts have evidence.
3. recall-action-pack 12, 13, 14: implemented and tested, but not confirmed by `fda-auditor` (could not run). Rerun the auditor, then tick.
4. trace-engine SCAF-2: implemented and tested, not confirmed by `fda-auditor`.

## Commands run

```
git checkout -b kiro-web/spec-reconcile
corepack enable && pnpm install --frozen-lockfile
  -> ENOENT mkdir '/root/.local/share/pnpm/store/v10' (default store not creatable)
pnpm install --frozen-lockfile --store-dir /tmp/pnpm-store      -> Done in 4.4s
pnpm --filter @lotzero/mcp-server build                        -> ok
pnpm typecheck                                                  -> exit 0
pnpm lint                                                       -> exit 0
pnpm test                                                       -> exit 0
   Test Files  94 passed (94)
        Tests  774 passed (774)
pnpm build                                                      -> exit 1 (see below)
```

`pnpm build` failed in `next build`: the sandbox cannot reach `https://fonts.googleapis.com` (Bodoni Moda, IBM Plex Mono, IBM Plex Sans via `next/font/google` in `apps/web/app/layout.tsx`), reported as "Turbopack build failed with 3 errors". The `@lotzero/mcp-server` half of the build succeeded. No product code was changed.
