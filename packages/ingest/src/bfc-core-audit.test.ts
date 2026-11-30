import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dataGaps } from '@lotzero/trace';
import { applyMapping, parseCsv, proposeMapping } from './csv';
import { toIso } from './common';
import { extractionToEvents, SampleProvider, type ConfirmedFields } from './fax';
import { testDataset } from './testing/dataset';

// Bug-condition tests for the core audit (docs/kiro-evidence/15-fda-auditor-core-findings.md). Written before the fix.

const ds = testDataset();
const png = new Uint8Array(readFileSync(new URL('../../../samples/fax_coa_synthetic.png', import.meta.url)));
const sample = readFileSync(new URL('../../../samples/receiving_log_synthetic.csv', import.meta.url), 'utf8');
const opts = { cte: 'receive' as const, dataset: ds, tenantId: 'sess_x', fileName: 'receiving_log_synthetic.csv' };
const f = (value: string) => ({ value, confidence: 1, edited: true });

async function sampleFields(): Promise<ConfirmedFields> {
  const r = await new SampleProvider().extract({ bytes: png, mediaType: 'image/png' });
  if (!r.ok) throw new Error(r.error.message);
  const out: ConfirmedFields = {};
  for (const [k, v] of Object.entries(r.value)) if (typeof v === 'object' && !Array.isArray(v)) out[k as keyof ConfirmedFields] = { ...v, edited: false };
  return out;
}

describe('BFC-R5: CSV events carry tlc_source of a known lot (FAX-R3)', () => {
  it('BFC-R5: a known lot gets its source location, an unknown lot gets none (FAX-R3)', () => {
    const p = parseCsv(sample);
    if (!p.ok) throw new Error(p.error);
    const out = applyMapping(p.value.rows, proposeMapping(p.value.headers).mapping, opts);
    const events = out.flatMap((r) => (r.ok ? [r.value.event] : []));
    expect(events[0]?.kdes.tlc_source).toBe('loc-hollow-creek-plant-1');
    expect(events[5]?.lots[0]?.tlc).toBe('TLC-GDK-0999');
    expect(events[5]?.kdes.tlc_source).toBeUndefined();
  });
});

describe('BFC-R6: a fax cooling record sets harvest_location (FAX-R2)', () => {
  it('BFC-R6: harvest_location is the field name and no missing_kde gap names it (FAX-R2)', async () => {
    const r = extractionToEvents(await sampleFields(), { documentType: 'cooling_record', dataset: ds, tenantId: 'sess_x', jobId: 'job_1' });
    if (!r.ok) throw new Error(r.error.message);
    const cool = r.value.delta.events.find((e) => e.cteType === 'cool');
    expect(cool?.kdes.harvest_location).toBe('Marrow Field, Block 7');
    const merged = { ...ds, events: [...ds.events, ...(cool ? [cool] : [])] };
    expect(dataGaps(merged).filter((g) => g.kind === 'missing_kde' && g.message.includes('harvest_location'))).toEqual([]);
  });
});

describe('BFC-R2: fax ship ids identify the real event (FAX-R2.1)', () => {
  it('BFC-R2: one lot, day and origin, two destinations give two ids, and the same page the same id (FAX-R2.1)', () => {
    const base: ConfirmedFields = { tlc: f('TLC-CSK-0931'), quantity: f('10'), uom: f('CA'), fromLocation: f('Northgate DC'), shipDate: f('2026-11-27') };
    const ship = (to: string) => {
      const r = extractionToEvents({ ...base, toLocation: f(to) }, { documentType: 'bol', dataset: ds, tenantId: 'sess_x', jobId: 'job_1' });
      if (!r.ok) throw new Error(r.error.message);
      return r.value.delta.events[0]?.id;
    };
    const a = ship('Lantern Market #07');
    const b = ship('Lantern Market #12');
    expect(a).toBeDefined();
    expect(a).not.toBe(b);
    expect(ship('Lantern Market #07')).toBe(a);
  });
});

describe('BFC-R10: an unreadable CSV time is an error, never midnight (FAX-R3)', () => {
  const run = (time: string) => {
    const header = 'Date,Time,Store,Supplier,Lot,Qty,Unit';
    const p = parseCsv(`${header}\n2026-11-27,${time},Lantern Market #07,Northgate DC,TLC-CSK-0931,5,CA\n`);
    if (!p.ok) throw new Error(p.error);
    return applyMapping(p.value.rows, proposeMapping(p.value.headers).mapping, opts)[0];
  };
  it('BFC-R10: 07:15 PM and 7:15 pm read as 19:15 (FAX-R3)', () => {
    for (const t of ['07:15 PM', '7:15 pm']) {
      const r = run(t);
      expect(r?.ok && r.value.event.eventTime).toBe('2026-11-27T19:15:00-08:00');
    }
  });
  it('BFC-R10: unreadable text is a BAD_VALUE row error on eventTime; an empty time keeps 00:00 (FAX-R3)', () => {
    const r = run('quarter past seven');
    expect(r?.ok).toBe(false);
    if (r && !r.ok) expect(r.error).toMatchObject({ row: 1, code: 'BAD_VALUE', field: 'eventTime' });
    const empty = run('');
    expect(empty?.ok && empty.value.event.eventTime).toBe('2026-11-27T00:00:00-08:00');
  });
  it('BFC-R10: toIso with an unreadable timeText is an error (FAX-R3)', () => {
    expect(toIso('2026-11-27', 'soonish').ok).toBe(false);
    expect(toIso('2026-11-27', '07:15 PM')).toEqual({ ok: true, value: '2026-11-27T19:15:00-08:00' });
  });
});

describe('BFC-R11: CSV mapping follows the CTE and keeps every column (FAX-R3.1)', () => {
  it('BFC-R11: a receiving log with Date Shipped before Date Received maps the received date (FAX-R3.1)', () => {
    const headers = ['Date Shipped', 'Date Received', 'Lot', 'Qty'];
    const m = proposeMapping(headers, { cte: 'receive' });
    expect(m.mapping.eventDate).toBe('Date Received');
    const s = proposeMapping(headers, { cte: 'ship' });
    expect(s.mapping.eventDate).toBe('Date Shipped');
  });
  it('BFC-R11: duplicate headers keep both columns and the mapped value is the mapped column (FAX-R3.1)', () => {
    const p = parseCsv('Lot,Lot,Qty\nA-1,B-2,3\n');
    if (!p.ok) throw new Error(p.error);
    expect(new Set(p.value.headers).size).toBe(3);
    const m = proposeMapping(p.value.headers, { duplicates: p.value.duplicates });
    expect(p.value.rows[0]?.[m.mapping.tlc ?? '']).toBe('A-1');
    expect(m.ambiguous).toEqual(['Lot']);
  });
});
