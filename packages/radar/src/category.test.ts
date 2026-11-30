import { describe, expect, it } from 'vitest';
import type { RadarReport } from '@lotzero/core';
import { categoryLeads, commoditiesOf } from './category';

// BFS-R9: a public report that names a food the dataset carries is a category lead, never a supplier match.
// Fixture reports only: nothing here calls openFDA or mocks fetch.

const PRODUCTS = [
  { name: 'Romaine, whole head' },
  { name: 'Green leaf lettuce' },
  { name: 'Shredded carrot' },
  { name: 'Caesar Kit 12 oz' },
  { name: 'Garden Kit 10 oz' },
  { name: 'Shredded Romaine 2 lb' },
];

const report = (n: number, productDescription: string, recallingFirm = `Fixture Firm ${n}`): RadarReport => ({
  recallNumber: `F-${n}`,
  recallingFirm,
  productDescription,
  reasonForRecall: 'Synthetic fixture reason.',
  classification: 'Class II',
  reportDate: '20261120',
  sample: false,
});

describe('BFS-R9 commoditiesOf', () => {
  it('BFS-R9 / 2.21: derives the commodities from the product names, without pack words or descriptors', () => {
    expect(commoditiesOf(PRODUCTS)).toEqual(['romaine', 'lettuce', 'carrot', 'salad kit']);
    expect(commoditiesOf([])).toEqual([]);
  });
});

describe('BFS-R9 categoryLeads', () => {
  it('BFS-R9 / 2.21: whole words, any case, singular or plural, with the commodity that matched', () => {
    const reports = [
      report(1, 'ROMAINE hearts, 3 count'),
      report(2, 'Iceberg lettuce, 24 ct case'),
      report(3, 'Baby carrots, 1 lb bag'),
      report(4, 'Chopped salad kits, 10.5 oz'),
      report(5, 'Peanut butter crackers'),
      report(6, 'Carrotcake muffins'),
    ];
    expect(categoryLeads(reports, PRODUCTS).map((l) => [l.report.recallNumber, l.commodity])).toEqual([
      ['F-1', 'romaine'],
      ['F-2', 'lettuce'],
      ['F-3', 'carrot'],
      ['F-4', 'salad kit'],
    ]);
  });

  it('BFS-R9 / 2.21: the first commodity in product order is named when several match', () => {
    expect(categoryLeads([report(1, 'Romaine lettuce and carrots')], PRODUCTS)[0]?.commodity).toBe('romaine');
  });

  it('BFS-R9: nothing to match gives no leads; input order is kept; the report is returned unchanged', () => {
    expect(categoryLeads([], PRODUCTS)).toEqual([]);
    expect(categoryLeads([report(1, 'Romaine hearts')], [])).toEqual([]);
    const rs = [report(2, 'Carrot sticks'), report(1, 'Romaine hearts')];
    const leads = categoryLeads(rs, PRODUCTS);
    expect(leads.map((l) => l.report)).toEqual(rs);
  });
});
