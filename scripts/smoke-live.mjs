#!/usr/bin/env node
// Live smoke test of a deployed LOT ZERO (default https://lot-zero.onrender.com). No dependencies: Node 22+ fetch only.
// Expected values come from fixtures/golden/scenario-0412.json, fixtures/golden/scenario-0412.csv and the MCP tool
// registry in packages/mcp-server/src/index.ts, never from literals in this file. Exits 1 if any check fails.
//
//   node scripts/smoke-live.mjs [baseUrl]        (or SMOKE_URL=… node scripts/smoke-live.mjs)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.argv[2] ?? process.env.SMOKE_URL ?? 'https://lot-zero.onrender.com').replace(/\/+$/, '');
const LANDING_BUDGET_MS = 3000;
const TIMEOUT_MS = 30_000;

/** Number of CSV records after the header row (RFC 4180: quoted fields may hold commas, quotes and newlines). */
export function csvDataRows(text) {
  let records = 0;
  let inQuotes = false;
  let fieldChars = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') i++;
      else if (c === '"') inQuotes = false;
    } else if (c === '"') {
      inQuotes = true;
      fieldChars = true;
    } else if (c === '\n') {
      records++;
      fieldChars = false;
    } else if (c !== '\r') {
      fieldChars = true;
    }
  }
  if (fieldChars) records++; // last record without a trailing newline
  return Math.max(0, records - 1);
}

/** Tool names registered with `server.registerTool('name', …)` in the MCP server source. */
export function registeredTools(source) {
  return [...source.matchAll(/registerTool\(\s*['"]([a-z_]+)['"]/g)].map((m) => m[1]);
}

function loadExpected() {
  const golden = JSON.parse(readFileSync(path.join(ROOT, 'fixtures/golden/scenario-0412.json'), 'utf8'));
  const csv = readFileSync(path.join(ROOT, 'fixtures/golden/scenario-0412.csv'), 'utf8');
  const tools = registeredTools(readFileSync(path.join(ROOT, 'packages/mcp-server/src/index.ts'), 'utf8'));
  return {
    tlc: golden.patientZero.tlc,
    lots: [...golden.affectedLots].sort(),
    storeIds: golden.affectedStores.map((s) => s.id).sort(),
    dcIds: golden.affectedDcs.map((d) => d.id).sort(),
    csvRows: csvDataRows(csv),
    tools: [...tools].sort(),
  };
}

async function get(url, init = {}) {
  const t0 = performance.now();
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { res, bytes, ms: Math.round(performance.now() - t0), text: () => new TextDecoder().decode(bytes), json: () => JSON.parse(new TextDecoder().decode(bytes)) };
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const diff = (want, got) => {
  const missing = want.filter((x) => !got.includes(x));
  const extra = got.filter((x) => !want.includes(x));
  return [missing.length ? `missing ${missing.join(' ')}` : '', extra.length ? `extra ${extra.join(' ')}` : ''].filter(Boolean).join('; ');
};

async function main() {
  const exp = loadExpected();
  const q = encodeURIComponent(exp.tlc);
  const rows = [];
  const check = async (name, expected, fn) => {
    const t0 = performance.now();
    try {
      const { actual, ok, note = '' } = await fn();
      rows.push({ name, expected, actual, ok, note, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      rows.push({ name, expected, actual: 'error', ok: false, note: e instanceof Error ? e.message : String(e), ms: Math.round(performance.now() - t0) });
    }
  };

  // Wake a sleeping free-tier instance first so the landing budget measures the app, not a cold start.
  await get(`${BASE}/api/network`).catch(() => undefined);

  await check('GET / (landing)', `200 in < ${LANDING_BUDGET_MS} ms`, async () => {
    const r = await get(`${BASE}/`);
    return { actual: `${r.res.status} in ${r.ms} ms`, ok: r.res.status === 200 && r.ms < LANDING_BUDGET_MS };
  });

  await check(`GET /api/trace/${exp.tlc}`, `${exp.lots.length} lots, ${exp.storeIds.length} affected stores`, async () => {
    const r = await get(`${BASE}/api/trace/${q}`);
    if (r.res.status !== 200) return { actual: `HTTP ${r.res.status}`, ok: false };
    const j = r.json();
    const lots = j.lots.map((l) => l.tlc).sort();
    const stores = j.locations.filter((l) => l.type === 'store').map((l) => l.locationId).sort();
    const note = [diff(exp.lots, lots), diff(exp.storeIds, stores)].filter(Boolean).join('; ');
    return { actual: `${lots.length} lots, ${stores.length} affected stores`, ok: same(lots, exp.lots) && same(stores, exp.storeIds), note };
  });

  await check('GET /api/export/fda (csv) X-Row-Count', `${exp.csvRows} (golden CSV data rows)`, async () => {
    const r = await get(`${BASE}/api/export/fda?tlc=${q}&format=csv`);
    const header = r.res.headers.get('x-row-count');
    const bodyRows = csvDataRows(r.text());
    const ok = r.res.status === 200 && Number(header) === exp.csvRows && bodyRows === exp.csvRows;
    return { actual: `HTTP ${r.res.status}, header ${header}, body ${bodyRows} rows`, ok };
  });

  await check('GET /api/export/fda?format=fda-template', 'XLSX (PK\\x03\\x04)', async () => {
    const r = await get(`${BASE}/api/export/fda?tlc=${q}&format=fda-template`);
    const sig = [...r.bytes.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    const ok = r.res.status === 200 && sig === '50 4b 03 04' && (r.res.headers.get('content-type') ?? '').includes('spreadsheetml');
    return { actual: `HTTP ${r.res.status}, ${r.bytes.length} bytes, starts ${sig}`, ok };
  });

  await check('GET /api/export/holds?format=json', `${exp.storeIds.length} golden stores + ${exp.dcIds.length} DCs`, async () => {
    const r = await get(`${BASE}/api/export/holds?tlc=${q}&format=json`);
    if (r.res.status !== 200) return { actual: `HTTP ${r.res.status}`, ok: false };
    const lists = r.json().lists;
    const stores = lists.filter((l) => l.type === 'store').map((l) => l.locationId).sort();
    const dcs = lists.filter((l) => l.type === 'dc').map((l) => l.locationId).sort();
    const note = [diff(exp.storeIds, stores), diff(exp.dcIds, dcs)].filter(Boolean).join('; ');
    return { actual: `${stores.length} stores + ${dcs.length} DCs`, ok: same(stores, exp.storeIds) && same(dcs, exp.dcIds), note };
  });

  await check('GET /api/scope lotLevel.stores', `${exp.storeIds.length}`, async () => {
    const r = await get(`${BASE}/api/scope?tlc=${q}`);
    if (r.res.status !== 200) return { actual: `HTTP ${r.res.status}`, ok: false };
    const lot = r.json().lotLevel;
    const ids = [...(lot.storeIds ?? [])].sort();
    return { actual: `${lot.stores}`, ok: lot.stores === exp.storeIds.length && same(ids, exp.storeIds), note: diff(exp.storeIds, ids) };
  });

  await check('GET /api/radar', '200, source live or cached', async () => {
    const r = await get(`${BASE}/api/radar`);
    if (r.res.status !== 200) return { actual: `HTTP ${r.res.status}`, ok: false, note: r.text().slice(0, 120) };
    const j = r.json();
    const n = (j.matches?.length ?? 0) + (j.others?.length ?? 0);
    return { actual: `200, ${j.source}, ${n} reports`, ok: j.source === 'live' || j.source === 'cached' };
  });

  await check('POST /api/mcp tools/list', `${exp.tools.length} tools`, async () => {
    const r = await get(`${BASE}/api/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    if (r.res.status !== 200) return { actual: `HTTP ${r.res.status}`, ok: false };
    const names = r.json().result.tools.map((t) => t.name).sort();
    return { actual: `${names.length} tools`, ok: same(names, exp.tools), note: diff(exp.tools, names) };
  });

  const head = ['Result', 'Check', 'Expected', 'Actual', 'ms', 'Note'];
  const body = rows.map((r) => [r.ok ? 'PASS' : 'FAIL', r.name, r.expected, r.actual, String(r.ms), r.note]);
  const width = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
  const line = (cells) => `| ${cells.map((c, i) => c.padEnd(width[i])).join(' | ')} |`;
  console.log(`LOT ZERO live smoke: ${BASE} at ${new Date().toISOString()}`);
  console.log(line(head));
  console.log(`|${width.map((w) => '-'.repeat(w + 2)).join('|')}|`);
  for (const b of body) console.log(line(b));
  const failed = rows.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed} of ${rows.length} checks FAILED` : `\nAll ${rows.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
