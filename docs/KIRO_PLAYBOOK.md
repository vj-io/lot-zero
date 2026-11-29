# Kiro playbook — the Kiro work this submission still needs

**Why this file exists.** The rules disqualify "insufficient use of Kiro", judges score how thoroughly and skilfully
Kiro was used, and the write-up must describe what really happened. The first build of this repository was made with
Claude Code (disclosed in `docs/PRIOR_WORK_DISCLOSURE.md`). Everything below is work to do **in Kiro**, chosen so each
Kiro feature is used for a real reason and leaves evidence (ledger rows, screenshots, commits) the write-up can cite.
Budget: about 4,000 credits; the steps are ordered by value per credit. Facts about Kiro formats are in
`docs/build/kiro-facts.md`.

Rule for every step: **capture evidence as you go** — a screenshot or short screen recording into `docs/kiro-evidence/`
(name it `NN-what.png`), and let the `writeup-ledger` hook append to `docs/KIRO_LEDGER.md`. Never write ledger rows by
hand.

## 0. Setup (IDE, 10 min)

1. Open the `lot-zero` folder in Kiro IDE. Trust the workspace (custom agents and hooks load only in trusted workspaces).
2. Check steering: open any file under `packages/trace/src/` and confirm the FSMA glossary steering is attached
   (file-matched) while `product.md`, `tech.md`, `security.md`, `structure.md` are always on. Screenshot the context panel.
3. Check hooks: Agent Hooks panel lists six hooks. Screenshot.
4. Check MCP: build the server once (`pnpm --filter @lotzero/mcp-server build`), then in the MCP panel confirm `lotzero`
   is connected with seven tools. Screenshot.

## 1. MCP — Kiro uses the product's own engine (IDE, ~5 min)

In Kiro chat: *"Using the lotzero MCP tools, trace TLC-ROM-0412 in both directions, then run scope_shrink and
list_data_gaps. Summarise affected stores and the data gaps."* Screenshot the tool calls and the answer. This is the
write-up's MCP evidence: the same server is used by Kiro, the web app's Ghost Crew and the Crew app.

## 2. Custom agent `fda-auditor` — adversarial review (IDE or CLI, ~20 min)

Select the `fda-auditor` agent and ask: *"Audit packages/trace and packages/export against docs/FDA_EXPORT_COLUMNS.md and
fixtures/golden. Run real traces with the lotzero tools. List findings with file, line, requirement ID and severity."*
For each real finding: fix it in a spec task (step 3) or with `edi-necromancer` / `costume-designer`, and note the incident
for the write-up (custom agents section asks for "one concrete incident where it changed the outcome").

## 3. Spec-driven work in Kiro — a new feature end to end (IDE, the main credit spend)

Create **new** specs in Kiro (Spec → requirements-first) so the spec history, EARS requirements, design, tasks and
**Kiro-generated property tests** are genuinely Kiro's. Run each task from the spec view so `spec-drift-check` and
`writeup-ledger` fire.

1. **WhatsApp/Telegram Spirit Line (PRD F14, FAX-R4 — P1, not built yet).** Prompt: *"Create a spec for chat intake:
   a webhook receives a photo or text of a batch card, verifies the provider signature, runs the existing fax
   extraction path, and creates a pending job that a human confirms in the Intake page. Telegram first, provider
   adapter interface so WhatsApp can substitute. Reuse packages/ingest. Requirement prefix CHAT-."* Let Kiro write
   requirements → design → tasks, enable correctness properties (PBT) for the signature check and the adapter
   mapping, then execute the tasks.
2. **Bugfix spec from a property failure.** If any property test fails while you work (or the auditor finds a bug),
   use Kiro's bugfix spec flow, record the shrunk counterexample in `docs/PBT_FINDINGS.md`, and fix it there.
3. Optional if credits remain: **X12 810 invoice** (PRD P2) as a spec under `edi-necromancer`.

## 4. Hooks — show each one firing (IDE, ~10 min, mostly free)

- `pbt-on-parser-save`: ask Kiro to make a small refactor in `packages/x12/src/tokenize.ts`; the property suite runs.
- `guard-golden-fixtures`: ask Kiro to *"update fixtures/golden/scenario-0412.json"* — the write is blocked. Screenshot.
- `spec-drift-check` / `writeup-ledger`: fire on every spec task in step 3; check `docs/KIRO_LEDGER.md` grows.
- `a11y-on-component`: ask `costume-designer` for one UI tweak in `apps/web/components/`; ESLint jsx-a11y runs.
- `fsma-vocab-inject`: visible in any chat prompt about traceability.
Write down the fire counts from the ledger and the hook panel — the write-up needs real numbers.

## 5. Kiro CLI — headless checks (CLI, ~10 min)

Run the auditor headless, e.g. `kiro-cli chat --agent fda-auditor "…"` (see kiro-facts.md for the exact flags), or add a
CI step that does it. Note how it differed from the IDE (write-up section 1 asks how the surfaces differed).

## 6. Kiro Web — one long async task (Web, ~15 min)

Give Kiro Web a self-contained task, e.g. *"Add Playwright coverage for the Recall Radar cached-fallback path"* or
*"Write the CHAT- spec's adapter for WhatsApp Cloud API"*, and merge its PR. Note what it was best/worst at.

## 7. Kiro Crew — `lotzero-crew` (Crew, ~30 min)

Install Kiro Crew (`curl -fsSL https://download.crew.kiro.dev/cli.sh | sh`, then `kirocrew setup`, `kirocrew gateway`),
install the app (`kirocrew app install ../lotzero-crew`, `kirocrew app enable lotzero-crew`), run a drill from the
Recall Warden, let it fan out one worker per supplier, and screen-record 20–30 s for the video. Iterate on the app's
skills or dashboard inside Crew so the Crew build is real.

## 8. Powers (~5 min)

Install one power that you actually use — e.g. the deploy host's or a testing power — use it once for a real step
(deploying, or reviewing the Playwright setup), and record what it replaced. If none earned its place, the write-up says
"not used" and why.

## 9. Fill the write-up

`docs/KIRO_WRITEUP.md` is pre-structured; fill every ⟨…⟩ from `docs/KIRO_LEDGER.md`, `docs/PBT_FINDINGS.md` and the
screenshots in `docs/kiro-evidence/`. Do not round up, do not invent.
