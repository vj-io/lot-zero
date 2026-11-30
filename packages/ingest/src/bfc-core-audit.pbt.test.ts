import fc from 'fast-check';
import { describe, it } from 'vitest';
import { parseClock, toIso } from './common';
import { applyMapping, parseCsv, proposeMapping } from './csv';
import { extractionToEvents, type ConfirmedFields } from './fax';
import { testDataset } from './testing/dataset';

// Properties for the BFC core-audit fixes (Properties 2, 9 and 10 of design.md).

const ds = testDataset();
const p2 = (n: number) => String(n).padStart(2, '0');

describe('BFC-R10 property: CSV times (FAX-R3)', () => {
  it('BFC-R10: H:mm, HH:mm and h:mm AM/PM read to the same 24-hour ISO time (FAX-R3)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }), fc.boolean(), (h, m, spaced) => {
        const iso = `2026-11-27T${p2(h)}:${p2(m)}:00-08:00`;
        const h12 = h % 12 === 0 ? 12 : h % 12;
        const ampm = `${h12}:${p2(m)}${spaced ? ' ' : ''}${h < 12 ? 'AM' : 'pm'}`;
        const a = toIso('2026-11-27', `${h}:${p2(m)}`);
        const b = toIso('2026-11-27', ampm);
        return a.ok && b.ok && a.value === iso && b.value === iso;
      }),
    );
  });
  it('BFC-R10: text that is not one of the three forms is an error, never midnight (FAX-R3)', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 12 }).filter((t) => t.trim() !== '' && !/^\s*\d{1,2}:\d{2}\s*([AaPp][Mm])?\s*$/.test(t)), (t) => !parseClock(t).ok && !toIso('2026-11-27', t).ok),
    );
  });
});

describe('BFC-R11 property: CSV headers (FAX-R3.1)', () => {
  it('BFC-R11: with both date columns, the CTE picks its own whatever the order (FAX-R3.1)', () => {
    fc.assert(
      fc.property(fc.shuffledSubarray(['Date Shipped', 'Date Received', 'Lot', 'Qty', 'Unit'], { minLength: 5, maxLength: 5 }), (headers) => {
        const r = proposeMapping(headers, { cte: 'receive' }).mapping.eventDate === 'Date Received';
        const s = proposeMapping(headers, { cte: 'ship' }).mapping.eventDate === 'Date Shipped';
        return r && s;
      }),
    );
  });
  it('BFC-R11: repeated headers keep every column and the mapped value is the first column of that name (FAX-R3.1)', () => {
    fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[a-z0-9]{1,5}$/), { minLength: 3, maxLength: 3 }), (vals) => {
        const p = parseCsv(`Lot,Lot,Lot\n${vals.join(',')}\n`);
        if (!p.ok) return false;
        const m = proposeMapping(p.value.headers, { duplicates: p.value.duplicates });
        return new Set(p.value.headers).size === 3 && p.value.rows[0]?.[m.mapping.tlc ?? ''] === vals[0] && m.ambiguous.length === 1;
      }),
    );
  });
});

describe('BFC-R2 property: fax ship ids (FAX-R2.1)', () => {
  it('BFC-R2: ids differ with the destination and repeat for the same page (FAX-R2.1)', () => {
    const stores = ds.locations.filter((l) => l.type === 'store').map((l) => l.name);
    const f = (value: string) => ({ value, confidence: 1, edited: true });
    const id = (to: string) => {
      const fields: ConfirmedFields = { tlc: f('TLC-CSK-0931'), quantity: f('10'), uom: f('CA'), fromLocation: f('Northgate DC'), toLocation: f(to), shipDate: f('2026-11-27') };
      const r = extractionToEvents(fields, { documentType: 'bol', dataset: ds, tenantId: 'sess_x', jobId: 'job_1' });
      return r.ok ? r.value.delta.events[0]?.id : undefined;
    };
    fc.assert(fc.property(fc.constantFrom(...stores), fc.constantFrom(...stores), (a, b) => id(a) !== undefined && id(a) === id(a) && (a === b) === (id(a) === id(b))));
  });
});

describe('BFC-R5 property: CSV TLC Source (FAX-R3)', () => {
  it('BFC-R5: a known lot gets its source location, an unknown lot none (FAX-R3)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ds.lots.map((l) => l.tlc), 'TLC-NEW-0001'), (tlc) => {
        const p = parseCsv(`Date,Store,Supplier,Lot,Qty,Unit\n2026-11-27,Lantern Market #07,Northgate DC,${tlc},5,LB\n`);
        if (!p.ok) return false;
        const r = applyMapping(p.value.rows, proposeMapping(p.value.headers).mapping, { cte: 'receive', dataset: ds, tenantId: 's', fileName: 'f.csv' })[0];
        const src = ds.lots.find((l) => l.tlc === tlc)?.sourceLocationId;
        return r?.ok === true && r.value.event.kdes.tlc_source === src;
      }),
    );
  });
});
