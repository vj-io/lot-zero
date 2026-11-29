import type { Dataset, Location, Lot, Product } from '@lotzero/core';

// Hand-built stand-in for @lotzero/seed (names/ids follow the contract table). Test-only.
const T = 'demo';
const loc = (id: string, name: string, type: Location['type'], parentId?: string): Location => ({ id, tenantId: T, name, type, ...(parentId ? { parentId } : {}) });

export function testDataset(): Dataset {
  const stores = Array.from({ length: 40 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return loc(`loc-lantern-market-${n}`, `Lantern Market #${n}`, 'store', i < 24 ? 'loc-northgate-dc' : 'loc-southmere-dc');
  });
  const locations = [
    loc('loc-ashgrove-farm', 'Ashgrove Farm', 'farm'),
    loc('loc-marrow-field', 'Marrow Field', 'farm'),
    loc('loc-wickerby-acres', 'Wickerby Acres', 'farm'),
    loc('loc-coldharbour-cooling', 'Coldharbour Cooling', 'cooler'),
    loc('loc-hollow-creek-plant-1', 'Hollow Creek Plant 1', 'processor'),
    loc('loc-northgate-dc', 'Northgate DC', 'dc'),
    loc('loc-southmere-dc', 'Southmere DC', 'dc'),
    ...stores,
  ];
  const products: Product[] = [
    { sku: 'ROM', name: 'Romaine, whole head', kind: 'raw' },
    { sku: 'CSK', name: 'Caesar Kit 12 oz', kind: 'finished', eachWeightLb: 0.75, caseWeightLb: 9 },
    { sku: 'GDK', name: 'Garden Kit 10 oz', kind: 'finished', eachWeightLb: 0.625, caseWeightLb: 7.5 },
    { sku: 'SRM', name: 'Shredded Romaine 2 lb', kind: 'finished', eachWeightLb: 2, caseWeightLb: 12 },
  ];
  const lot = (tlc: string, sku: string, sourceLocationId?: string): Lot => ({
    tenantId: T,
    tlc,
    sku,
    productName: products.find((p) => p.sku === sku)?.name ?? sku,
    isOrphan: false,
    ...(sourceLocationId ? { sourceLocationId } : {}),
  });
  return {
    locations,
    products,
    partners: [],
    events: [],
    lots: [
      lot('TLC-ROM-0412', 'ROM', 'loc-marrow-field'),
      lot('TLC-CSK-0931', 'CSK', 'loc-hollow-creek-plant-1'),
      lot('TLC-GDK-0644', 'GDK', 'loc-hollow-creek-plant-1'),
      lot('TLC-SRM-0277', 'SRM', 'loc-hollow-creek-plant-1'),
    ],
  };
}
