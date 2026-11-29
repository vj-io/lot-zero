import { describe, expect, it } from 'vitest';
import type { Lot, Product, RadarReport, TradingPartner } from '@lotzero/core';
import { matchReports } from './match';

const partners: TradingPartner[] = [
  { id: 'p-marrow', tenantId: 'demo', name: 'Marrow Field', locationId: 'loc-marrow-field' },
  { id: 'p-ash', tenantId: 'demo', name: 'Ashgrove Farm', locationId: 'loc-ashgrove-farm' },
  { id: 'p-fern', tenantId: 'demo', name: 'Fernhollow Root Co.' },
];
const products: Product[] = [
  { sku: 'ROM', name: 'Romaine, whole head', kind: 'raw' },
  { sku: 'CSK', name: 'Caesar Kit 12 oz', kind: 'finished' },
];
const lot = (tlc: string, sku: string, loc: string, createdAt: string): Lot => ({ tenantId: 'demo', tlc, productName: sku, sku, sourceLocationId: loc, isOrphan: false, createdAt });
const lots: Lot[] = [
  lot('TLC-ROM-0412', 'ROM', 'loc-marrow-field', '2026-11-23T08:00:00-08:00'),
  lot('TLC-ROM-0001', 'ROM', 'loc-marrow-field', '2026-09-01T08:00:00-08:00'),
  lot('TLC-ROM-0500', 'ROM', 'loc-ashgrove-farm', '2026-11-20T08:00:00-08:00'),
];
const rep = (o: Partial<RadarReport>): RadarReport => ({
  recallNumber: 'F-1', recallingFirm: 'Unrelated Foods LLC', productDescription: 'Peanut butter cups', reasonForRecall: 'x', classification: 'Class II', reportDate: '20261127', sample: false, ...o,
});

describe('RR-R2 matchReports', () => {
  it('RR-R2.1: suffix noise does not hide a firm match', () => {
    const { matches } = matchReports([rep({ recallingFirm: 'MARROW FIELD, Inc.' }), rep({ recallingFirm: 'Marrow Field Farms LLC' })], partners, products, lots);
    expect(matches).toHaveLength(2);
    expect(matches.every((m) => m.matchedField === 'recallingFirm' && m.matchedPartnerId === 'p-marrow' && m.score === 1)).toBe(true);
  });
  it('RR-R2.1: near-miss firm names stay below threshold', () => {
    const { matches, others } = matchReports([rep({ recallingFirm: 'Marrow Foods Inc' }), rep({ recallingFirm: 'Ashgrove Dairy' })], partners, products, lots);
    expect(matches).toHaveLength(0);
    expect(others).toHaveLength(2);
  });
  it('RR-R2.1: product description matches a product name; pack words are ignored', () => {
    const { matches } = matchReports([rep({ productDescription: 'Fresh romaine lettuce hearts, 3 ct' })], partners, products, lots);
    expect(matches[0]?.matchedProductSku).toBe('ROM');
    expect(matches[0]?.matchedField).toBe('productDescription');
  });
  it('RR-R2.1: a partial product-name overlap is not a match', () => {
    const { matches } = matchReports([rep({ productDescription: 'Caesar dressing 12 oz' })], partners, products, lots);
    expect(matches).toHaveLength(0);
  });
  it('RR-R2.2: highest score first, score and matched name reported', () => {
    const { matches } = matchReports([rep({ recallingFirm: 'Marrow Field Produce' }), rep({ recallingFirm: 'Ashgrove Farm' })], partners, products, lots);
    expect(matches.map((m) => m.matchedName)).toEqual(['Ashgrove Farm', 'Marrow Field']);
    expect(matches[1]?.score).toBeCloseTo(2 / 3);
  });
  it('RR-R3.1: candidate TLCs are the partner lots in the 30 days before the report', () => {
    const { matches } = matchReports([rep({ recallingFirm: 'Marrow Field Co' })], partners, products, lots);
    expect(matches[0]?.candidateTlcs).toEqual(['TLC-ROM-0412']);
  });
  it('RR-R3.1: product match uses the sku across partners', () => {
    const { matches } = matchReports([rep({ productDescription: 'Romaine' })], partners, products, lots);
    expect(matches[0]?.candidateTlcs.sort()).toEqual(['TLC-ROM-0412', 'TLC-ROM-0500']);
  });
  it('RR-R3.1: a report newer than the seed falls back to the whole timeline', () => {
    const { matches } = matchReports([rep({ recallingFirm: 'Marrow Field', reportDate: '20261215' })], partners, products, lots);
    expect(matches[0]?.candidateTlcs.sort()).toEqual(['TLC-ROM-0001', 'TLC-ROM-0412']);
  });
  it('RR-R2.1: a partner without a location yields a match but no candidate lots', () => {
    const { matches } = matchReports([rep({ recallingFirm: 'Fernhollow Root' })], partners, products, lots);
    expect(matches[0]?.matchedPartnerId).toBe('p-fern');
    expect(matches[0]?.candidateTlcs).toEqual([]);
  });
  it('RR-R2.1: empty and punctuation-only names never match', () => {
    const { matches } = matchReports([rep({ recallingFirm: ' . , Inc ', productDescription: '' })], partners, products, lots);
    expect(matches).toHaveLength(0);
  });
});
