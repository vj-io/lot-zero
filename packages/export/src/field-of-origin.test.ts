import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateSeed, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';
// relative import: @lotzero/export does not depend on @lotzero/ingest; the fax sample is only test input here
import { extractionToEvents, SampleProvider, type ConfirmedFields } from '../../ingest/src/fax';
import { buildRows } from './index';

// BFS-R3: the FDA sortable spreadsheet exported after the faxed cooling record names one field of origin for
// TLC-ROM-0412 (Block 7), where it named both "Block 12" (seed harvest) and "Block 7" (fax).

const SESSION = 'sess_00000000-0000-4000-8000-000000000000';

async function withFax() {
  const seed = generateSeed(412);
  const png = new Uint8Array(readFileSync(new URL('../../../samples/fax_coa_synthetic.png', import.meta.url)));
  const r = await new SampleProvider().extract({ bytes: png, mediaType: 'image/png' });
  if (!r.ok) throw new Error(r.error.message);
  const fields: ConfirmedFields = {};
  for (const [k, v] of Object.entries(r.value)) if (typeof v === 'object' && !Array.isArray(v)) fields[k as keyof ConfirmedFields] = { ...v, edited: false };
  const d = extractionToEvents(fields, { documentType: 'cooling_record', dataset: seed, tenantId: SESSION, jobId: 'job_1' });
  if (!d.ok) throw new Error(d.error.message);
  return { ...seed, events: [...seed.events, ...d.value.delta.events], lots: [...seed.lots, ...d.value.delta.lots], locations: [...seed.locations, ...d.value.delta.locations] };
}

describe('BFS-R3 FDA CSV field of origin after the fax', () => {
  it('BFS-R3 / 2.6: every Farm / Field Name of TLC-ROM-0412 names Block 7, none Block 12', async () => {
    const g = buildGraph(await withFax());
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error(t.error.message);
    const fields = buildRows(t.value, g.dataset)
      .filter((r) => r['Traceability Lot Code'] === SCENARIO_TLC)
      .map((r) => r['Farm / Field Name'])
      .filter((f): f is string => Boolean(f));
    expect(fields.length).toBeGreaterThanOrEqual(2);
    for (const f of fields) expect(f).toMatch(/Block 7$/);
    expect(fields.some((f) => /Block 12/.test(f))).toBe(false);
  });
});
