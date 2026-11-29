import fc from 'fast-check';

// 200 runs locally, 2,000 in the nightly soak (`pnpm test:soak`), per docs/PBT_PLAN.md.
fc.configureGlobal({ numRuns: Number(process.env.FC_NUM_RUNS ?? 200) });
