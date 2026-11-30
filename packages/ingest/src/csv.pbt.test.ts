import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { applyMapping, type CsvCte } from './csv';
import { testDataset } from './testing/dataset';

// BFS-R1 / 3.1: for any CSV row, the event's own location is one end of the hop and the mapped counterpart the other.
const ds = testDataset();
const places = ds.locations.map((l) => l.name);
const mapping = { tlc: 'lot', quantity: 'qty', uom: 'unit', eventDate: 'date', location: 'at', fromLocation: 'from', toLocation: 'to' };

describe('BFS-R1 CSV hop ends (property)', () => {
  it('BFS-R1 / 2.1, 3.1: locationId is the receiving end of a receive and the shipping end of a ship', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<CsvCte>('receive', 'ship'),
        fc.array(fc.record({ at: fc.constantFrom(...places), other: fc.constantFrom(...places), qty: fc.integer({ min: 1, max: 500 }) }), { minLength: 1, maxLength: 8 }),
        (cte, rs) => {
          const rows = rs.map((r, i) => ({ lot: `TLC-PBT-${i}`, qty: String(r.qty), unit: 'LB', date: '2026-11-27', at: r.at, from: r.other, to: r.other }));
          const out = applyMapping(rows, mapping, { cte, dataset: ds, tenantId: 'sess_x', fileName: 'p.csv' });
          for (const [i, r] of out.entries()) {
            if (!r.ok) return false;
            const e = r.value.event;
            const other = ds.locations.find((l) => l.name === rs[i]?.other)?.id;
            if (cte === 'receive') expect([e.toLocationId, e.fromLocationId]).toEqual([e.locationId, other]);
            else expect([e.fromLocationId, e.toLocationId]).toEqual([e.locationId, other]);
          }
          return true;
        },
      ),
    );
  });
});
