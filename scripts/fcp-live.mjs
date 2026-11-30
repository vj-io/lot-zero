#!/usr/bin/env node
// First contentful paint of the deployed LOT ZERO landing page and /seance (UI-R1.3: FCP under 3 seconds).
// Playwright is a devDependency of apps/web only, so it is loaded from there. Exits 1 if any warm median misses the budget.
//
//   node scripts/fcp-live.mjs [baseUrl]     (or FCP_URL=… FCP_RUNS=5 node scripts/fcp-live.mjs)
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BUDGET_MS = 3000; // UI-R1.3
const WARMUP_SLOW_MS = 10_000;

/** Median of a list of numbers (mean of the middle two for an even count). NaN for an empty list. */
export function median(values) {
  if (!values.length) return Number.NaN;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** PASS only when the median is a number strictly under the budget (UI-R1.3). */
export function verdict(medianMs, budgetMs = BUDGET_MS) {
  return Number.isFinite(medianMs) && medianMs < budgetMs ? 'PASS' : 'FAIL';
}

async function readFcp(page) {
  return page.evaluate(
    () =>
      new Promise((resolve) => {
        const find = () => performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint');
        const hit = find();
        if (hit) return resolve(hit.startTime);
        setTimeout(() => resolve(find()?.startTime ?? null), 5000);
      }),
  );
}

async function measure(browser, url, cpuRate) {
  const context = await browser.newContext(); // fresh context: empty cache
  try {
    const page = await context.newPage();
    if (cpuRate > 1) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    }
    await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
    return await readFcp(page);
  } finally {
    await context.close();
  }
}

async function main() {
  const BASE = (process.argv[2] ?? process.env.FCP_URL ?? 'https://lot-zero.onrender.com').replace(/\/+$/, '');
  const RUNS = Math.max(1, Number(process.env.FCP_RUNS ?? 5) || 5);
  const require = createRequire(path.join(ROOT, 'apps/web/package.json'));
  const { chromium } = require('@playwright/test');

  console.log(`LOT ZERO first contentful paint: ${BASE} (UI-R1.3, budget ${BUDGET_MS} ms)`);
  console.log(`Date: ${new Date().toISOString()}`);
  console.log(`Machine: ${os.cpus()[0]?.model ?? 'unknown'}, ${os.cpus().length} cores, ${os.platform()} ${os.arch()}, node ${process.version}`);

  const t0 = performance.now();
  const warm = await fetch(`${BASE}/api/network`, { signal: AbortSignal.timeout(120_000) }).catch(() => undefined);
  const warmMs = Math.round(performance.now() - t0);
  console.log(`Warm-up GET /api/network: HTTP ${warm?.status ?? 'error'} in ${warmMs} ms${warmMs > WARMUP_SLOW_MS ? ' (COLD START: over 10 s)' : ''}`);

  const browser = await chromium.launch();
  let failed = false;
  try {
    const first = await measure(browser, `${BASE}/`, 1);
    console.log(`first visit (may be cold) /: FCP ${first === null ? 'none' : `${Math.round(first)} ms`}`);

    const profiles = [
      { name: 'no CPU throttle', rate: 1 },
      { name: 'CPU 4x', rate: 4 },
    ];
    for (const route of ['/', '/seance']) {
      for (const p of profiles) {
        const vals = [];
        for (let i = 0; i < RUNS; i++) {
          const v = await measure(browser, `${BASE}${route}`, p.rate);
          if (v !== null) vals.push(Math.round(v));
        }
        const med = median(vals);
        const v = verdict(med);
        if (v === 'FAIL') failed = true;
        console.log(`warm ${route} [${p.name}]: runs ${vals.join(', ') || 'none'} ms; median ${Number.isNaN(med) ? 'n/a' : `${med} ms`}; ${v} (budget ${BUDGET_MS} ms)`);
      }
    }
  } finally {
    await browser.close();
  }
  console.log(failed ? 'RESULT: FAIL' : 'RESULT: PASS');
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
