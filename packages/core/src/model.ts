import { z } from 'zod';

// Canonical event model — docs/ARCHITECTURE.md "Canonical model", .kiro/steering/fsma204-glossary.md.
// Zod schemas are the source of truth; TypeScript types are inferred from them.

export const CTE_TYPES = ['harvest', 'cool', 'initial_pack', 'ship', 'receive', 'transform'] as const;
export const EPCIS_TYPES = ['ObjectEvent', 'TransformationEvent', 'AggregationEvent'] as const;
export const SOURCE_FORMATS = ['x12', 'csv', 'fax', 'whatsapp', 'manual', 'seed'] as const;
export const LOCATION_TYPES = ['farm', 'cooler', 'packer', 'processor', 'dc', 'store'] as const;
export const LOT_ROLES = ['input', 'output', 'subject'] as const;

export const CteType = z.enum(CTE_TYPES);
export const EpcisType = z.enum(EPCIS_TYPES);
export const SourceFormat = z.enum(SOURCE_FORMATS);
export const LocationType = z.enum(LOCATION_TYPES);
export const LotRole = z.enum(LOT_ROLES);
export type CteType = z.infer<typeof CteType>;
export type EpcisType = z.infer<typeof EpcisType>;
export type SourceFormat = z.infer<typeof SourceFormat>;
export type LocationType = z.infer<typeof LocationType>;
export type LotRole = z.infer<typeof LotRole>;

/** Map column for each location type, left to right (UI-R2.1). Packer shares the processor column. */
export const TIER: Record<LocationType, number> = {
  farm: 0,
  cooler: 1,
  packer: 2,
  processor: 2,
  dc: 3,
  store: 4,
};

/** CTE → EPCIS event type (glossary "Mapping to EPCIS"). */
export const EPCIS_TYPE_FOR_CTE: Record<CteType, EpcisType> = {
  harvest: 'ObjectEvent',
  cool: 'ObjectEvent',
  initial_pack: 'ObjectEvent',
  ship: 'ObjectEvent',
  receive: 'ObjectEvent',
  transform: 'TransformationEvent',
};

const Id = z.string().min(1).max(200);
/** TLC: printable, no control characters, bounded. Delimiter safety is the X12 serializer's job. */
export const Tlc = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[^\u0000-\u001f\u007f]+$/, 'TLC contains control characters')
  // unpaired UTF-16 surrogates cannot be percent-encoded into an EPCIS URN (found by PBT 7)
  .refine((s) => s.isWellFormed(), 'TLC contains an unpaired surrogate');
/** ISO 8601 date-time with an explicit offset (Z or ±hh:mm). */
export const IsoDateTime = z.iso.datetime({ offset: true });

export const Location = z.object({
  id: Id,
  tenantId: Id,
  gln: z.string().regex(/^\d{13}$/).optional(),
  name: z.string().min(1).max(200),
  type: LocationType,
  city: z.string().max(120).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  /** store → serving DC (for grouping on the map) */
  parentId: Id.optional(),
});
export type Location = z.infer<typeof Location>;

export const Product = z.object({
  sku: Id,
  name: z.string().min(1).max(200),
  gtin: z.string().regex(/^\d{14}$/).optional(),
  kind: z.enum(['raw', 'finished']),
  ftlCategory: z.string().max(120).optional(),
  /** pounds per case (CA) */
  caseWeightLb: z.number().positive().optional(),
  /** pounds per each (EA) */
  eachWeightLb: z.number().positive().optional(),
});
export type Product = z.infer<typeof Product>;

export const Lot = z.object({
  tenantId: Id,
  tlc: Tlc,
  productName: z.string().min(1).max(200),
  sku: Id.optional(),
  gtin: z.string().regex(/^\d{14}$/).optional(),
  ftlCategory: z.string().max(120).optional(),
  /** TLC Source: where the TLC was assigned */
  sourceLocationId: Id.optional(),
  /** created because an event referenced an unknown TLC (TE-R4.1) */
  isOrphan: z.boolean(),
  createdAt: IsoDateTime.optional(),
});
export type Lot = z.infer<typeof Lot>;

export const TradingPartner = z.object({
  id: Id,
  tenantId: Id,
  name: z.string().min(1).max(200),
  locationId: Id.optional(),
});
export type TradingPartner = z.infer<typeof TradingPartner>;

export const EventLot = z.object({
  tlc: Tlc,
  role: LotRole,
  quantity: z.number().nonnegative().finite(),
  uom: z.string().min(1).max(10),
  /** quantity normalised to pounds via core/units.ts; absent when not convertible */
  quantityLb: z.number().nonnegative().finite().optional(),
});
export type EventLot = z.infer<typeof EventLot>;

export const CanonicalEvent = z.object({
  id: Id,
  tenantId: Id,
  cteType: CteType,
  epcisType: EpcisType,
  eventTime: IsoDateTime,
  /** where it happened */
  locationId: Id,
  fromLocationId: Id.optional(),
  toLocationId: Id.optional(),
  lots: z.array(EventLot).min(1).max(500),
  /** ref_doc_type, ref_doc_number, tlc_source, harvest_date, field_name, supplier:<TLC>, ... Keys start with a-z, so
   *  JSON-LD keywords (@context, @type) never reach the EPCIS export; upper case allowed after it for supplier:<TLC>. */
  kdes: z.record(z.string().max(80).regex(/^[a-z][A-Za-z0-9_:.-]*$/, 'KDE key must start with a-z and use only letters, digits, _ : . -'), z.string().max(500)),
  sourceFormat: SourceFormat,
  /** 1.0 for structured sources */
  confidence: z.number().min(0).max(1),
  /** pointer to uploaded file + segment/row */
  rawRef: z.string().max(300).optional(),
});
export type CanonicalEvent = z.infer<typeof CanonicalEvent>;

/** Everything the engine reads. The seed is the `demo` tenant; a session adds its own rows. */
export interface Dataset {
  locations: Location[];
  lots: Lot[];
  events: CanonicalEvent[];
  products: Product[];
  partners: TradingPartner[];
}

export const DEMO_TENANT = 'demo';
