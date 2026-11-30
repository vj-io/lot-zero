import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { RadarReport } from '@lotzero/core';
import { categoryLeads } from './category';

// BFS-R9 property: leads are a sub-sequence of the input, and each names its commodity as a whole word.

const words = ['romaine', 'lettuce', 'carrot', 'carrots', 'salad', 'kit', 'kits', 'peanut', 'butter', 'cheese', 'hearts', 'bag', 'Romaine', 'LETTUCE', 'carrotcake', 'caesar'];
const report = fc.record({ n: fc.nat(), desc: fc.array(fc.constantFrom(...words), { maxLength: 6 }) }).map(
  ({ n, desc }): RadarReport => ({ recallNumber: `F-${n}`, recallingFirm: 'Fixture Firm', productDescription: desc.join(' '), reasonForRecall: 'x', classification: 'Class II', reportDate: '20261120', sample: false }),
);
const products = fc.subarray([{ name: 'Romaine, whole head' }, { name: 'Green leaf lettuce' }, { name: 'Shredded carrot' }, { name: 'Caesar Kit 12 oz' }]);

describe('BFS-R9 categoryLeads (property)', () => {
  it('BFS-R9 / 2.21: a sub-sequence of the reports, each lead naming its commodity as a whole word', () => {
    fc.assert(
      fc.property(fc.array(report, { maxLength: 12 }), products, (rs, ps) => {
        const leads = categoryLeads(rs, ps);
        expect(leads.length).toBeLessThanOrEqual(rs.length);
        let i = 0;
        for (const l of leads) {
          while (i < rs.length && rs[i] !== l.report) i++;
          expect(i).toBeLessThan(rs.length);
          const word = l.commodity.split(' ').map((w) => `${w}s?`).join('\\s+');
          expect(l.report.productDescription).toMatch(new RegExp(`\\b${word}\\b`, 'i'));
        }
      }),
    );
  });
});
