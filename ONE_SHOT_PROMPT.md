# One-shot build prompt

Open the repo in **Kiro** (so the specs, hooks, steering and agents are exercised and logged), then paste the block below. Run the specs in the order given; each spec's `tasks.md` is the unit of work.

---

```
You are building LOT ZERO for the Kiroween 2026 hackathon (Frankenstein category).

Read first, in order: GOAL.md, PRD.md, docs/ARCHITECTURE.md, then every file in
.kiro/steering/. They are binding. Where they conflict, GOAL.md wins.

Build order — complete and verify each before starting the next:
  1. Scaffold: pnpm monorepo per docs/ARCHITECTURE.md "Repo layout". TypeScript strict.
     Pin current stable versions and record them in .kiro/steering/tech.md.
  2. packages/core — types and Zod schemas for the canonical event model.
  3. Apply supabase/migrations/0001_init.sql. Build packages/seed per
     docs/SEED_DATA_SPEC.md (deterministic, seed 412).
  4. Spec: .kiro/specs/trace-engine
  5. Spec: .kiro/specs/edi-ingest
  6. Spec: .kiro/specs/fda-export
  7. packages/mcp-server (lotzero-mcp) per docs/ARCHITECTURE.md.
  8. Spec: .kiro/specs/haunted-map-ui      ← deploy to production after this
  9. Spec: .kiro/specs/fax-ingest (includes CSV mapper)
 10. Spec: .kiro/specs/recall-radar
 11. Spec: .kiro/specs/ghost-crew-agents
 12. Playwright e2e for PRD flows A, B, C. README per the outline in docs/.

Rules:
- Every task must cite the requirement ID it satisfies (e.g. TE-R3).
- Implement the property-based tests in docs/PBT_PLAN.md with fast-check alongside
  the code they cover. When a property fails, DO NOT weaken the property. Record the
  shrunk counterexample in docs/PBT_FINDINGS.md, open a bugfix spec, fix the code.
- Never modify files under fixtures/golden/.
- Synthetic data only. No real company, supplier or person names.
- Never hardcode demo outcomes. Affected-store counts, trace duration and scope-shrink
  numbers are computed and displayed as measured.
- Model output (fax/WhatsApp extraction) is validated with Zod and held as pending
  until a human confirms.
- The deterministic trace engine is the source of truth. Agents call it; they do not
  compute affected sets themselves.
- Spooky styling must encode meaning and must be fully removable via Lights On.
  WCAG AA in both themes. Respect prefers-reduced-motion.
- Do not add .kiro or any subfolder of it to .gitignore.
- After each task append a line to docs/KIRO_LEDGER.md: date, spec, task, requirement
  IDs, tests added, anything a hook or PBT caught.

Stop and report when the Definition of Done in GOAL.md items 1–4 are met, listing
anything not met and why.
```

---

## After the one-shot

1. Human review of the Haunted Map on a laptop and a phone. Design and Presentation are 40% of the score.
2. Build `lotzero-crew` in its own repo (`docs/CREW_APP.md`).
3. Record real numbers for the video and write-up from `docs/KIRO_LEDGER.md` and `docs/PBT_FINDINGS.md`.
