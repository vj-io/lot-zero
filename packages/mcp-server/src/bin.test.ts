// Spawns the bundled stdio server exactly as Kiro does (`node packages/mcp-server/dist/index.js`).
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SCENARIO_TLC } from '@lotzero/seed';
import { FdaSheetResult, TOOL_NAMES, TraceSummary } from './index';

const pkgDir = fileURLToPath(new URL('..', import.meta.url));
const dist = fileURLToPath(new URL('../dist/index.js', import.meta.url));

describe('lotzero-mcp stdio bundle', () => {
  let client: Client;
  beforeAll(async () => {
    // build from the current source so the test never exercises a stale bundle
    execFileSync('pnpm', ['run', 'build'], { cwd: pkgDir, stdio: 'pipe' });
    client = new Client({ name: 'bin-test', version: '0.0.0' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [dist], stderr: 'pipe' }));
  }, 60_000);
  afterAll(async () => {
    await client?.close();
  });

  it('FX-10: initialize, tools/list and tools/call trace_lot over stdio', async () => {
    expect(client.getServerVersion()?.name).toBe('lotzero-mcp');
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    const r = await client.callTool({ name: 'trace_lot', arguments: { tlc: SCENARIO_TLC, direction: 'both' } });
    expect(r.isError).toBeFalsy();
    const s = TraceSummary.parse(r.structuredContent);
    expect(s.rootTlc).toBe(SCENARIO_TLC);
    expect(s.lots.length).toBeGreaterThan(1);
    console.info(`[bin.test] stdio trace_lot ${SCENARIO_TLC}: durationMs=${s.durationMs} lots=${s.lots.length} locations=${s.locations.length}`);
  });

  it('FX-10: the bundle carries exceljs (XLSX export over stdio)', async () => {
    const r = await client.callTool({ name: 'export_fda_sheet', arguments: { tlc: SCENARIO_TLC, format: 'xlsx' } });
    const msg = ((r.content as { text?: string }[] | undefined) ?? []).map((c) => c.text ?? '').join('');
    expect(r.isError, msg).toBeFalsy();
    const out = FdaSheetResult.parse(r.structuredContent);
    expect(out.rowCount).toBeGreaterThan(0);
    expect(out.byteLength).toBeGreaterThan(0);
  });
});
