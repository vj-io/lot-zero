// Hand-built dataset for the export unit tests: one event per CTE, every value chosen so expected rows,
// EPCIS fields and scope numbers can be written out by hand. Synthetic names only.
import { EPCIS_TYPE_FOR_CTE } from '@lotzero/core';
import type { CanonicalEvent, CteType, Dataset, EventLot, Location, TraceLot } from '@lotzero/core';

export const T = 'demo';

export function ev(id: string, cteType: CteType, eventTime: string, locationId: string, lots: EventLot[], kdes: Record<string, string>, extra: Partial<CanonicalEvent> = {}): CanonicalEvent {
  return { id, tenantId: T, cteType, epcisType: EPCIS_TYPE_FOR_CTE[cteType], eventTime, locationId, lots, kdes, sourceFormat: 'csv', confidence: 1, ...extra };
}
export const lb = (tlc: string, quantity: number, role: EventLot['role'] = 'subject'): EventLot => ({ tlc, role, quantity, uom: 'LB', quantityLb: quantity });

const loc = (id: string, name: string, type: Location['type'], gln?: string): Location => ({ id, tenantId: T, name, type, ...(gln ? { gln } : {}) });

/** Six CTEs: harvest → cool → initial_pack → ship → receive → transform, plus an unrelated lot. */
export function sixCteDataset(): Dataset {
  return {
    locations: [
      loc('farm', 'Quillon Farm', 'farm', '0999900000111'),
      loc('cooler', 'Bramblecold', 'cooler', '0999900000222'),
      loc('packer', 'Thistle Packhouse', 'packer'),
      loc('plant', 'Mirefield Plant', 'processor', '0999900000333'),
    ],
    lots: [
      { tenantId: T, tlc: 'RAW-1', productName: 'Romaine, whole head', sku: 'ROM', sourceLocationId: 'farm', isOrphan: false },
      { tenantId: T, tlc: 'PK-1', productName: 'Romaine hearts, packed', sourceLocationId: 'packer', isOrphan: false },
      { tenantId: T, tlc: 'FIN-1', productName: 'Caesar Kit 12 oz', sku: 'CSK', gtin: '00099990004120', sourceLocationId: 'plant', isOrphan: false },
      { tenantId: T, tlc: 'OTHER', productName: 'Unrelated', isOrphan: false },
    ],
    events: [
      ev('e1', 'harvest', '2026-11-20T07:00:00-08:00', 'farm', [lb('RAW-1', 1000)], { harvest_date: '2026-11-20', field_name: 'Block 3', ref_doc_type: 'Harvest Log', ref_doc_number: 'HL-1' }, { sourceFormat: 'whatsapp', confidence: 0.9 }),
      ev('e2', 'cool', '2026-11-20T12:00:00-08:00', 'cooler', [lb('RAW-1', 1000)], { cooling_date: '2026-11-20', harvest_location: '0999900000111', ref_doc_type: 'Cooling Record', ref_doc_number: 'CR-1' }, { sourceFormat: 'fax', confidence: 0.87 }),
      ev('e3', 'initial_pack', '2026-11-21T08:00:00-08:00', 'packer', [lb('RAW-1', 1000, 'input'), lb('PK-1', 950, 'output')], { pack_date: '2026-11-21', tlc_source: 'packer' }),
      ev('e4', 'ship', '2026-11-21T15:00:00-08:00', 'packer', [lb('PK-1', 950), lb('OTHER', 5)], { tlc_source: 'packer', ref_doc_type: 'BOL', ref_doc_number: 'BOL-7' }, { fromLocationId: 'packer', toLocationId: 'plant', sourceFormat: 'x12' }),
      ev('e5', 'receive', '2026-11-21T18:00:00-08:00', 'plant', [lb('PK-1', 950)], { tlc_source: 'packer', ref_doc_type: 'BOL', ref_doc_number: 'BOL-7' }, { fromLocationId: 'packer', toLocationId: 'plant' }),
      ev('e6', 'transform', '2026-11-22T10:00:00-08:00', 'plant', [lb('PK-1', 950, 'input'), { tlc: 'FIN-1', role: 'output', quantity: 100, uom: 'CA', quantityLb: 900 }], { tlc_source: '0999900000333', ref_doc_type: 'Batch Record', ref_doc_number: 'BR-1', pack_date: '2026-11-22' }),
      ev('e7', 'receive', '2026-11-22T11:00:00-08:00', 'plant', [lb('OTHER', 5)], {}),
    ],
    products: [],
    partners: [],
  };
}

/** The trace that buildRows reads: every lot of sixCteDataset except OTHER. */
export const sixCteTrace: { lots: TraceLot[] } = {
  lots: (['RAW-1', 'PK-1', 'FIN-1'] as const).map((tlc, depth) => ({
    tlc,
    depth,
    side: depth === 0 ? 'root' : 'forward',
    isOrphan: false,
    productName: sixCteDataset().lots.find((l) => l.tlc === tlc)?.productName ?? '',
  })),
};
