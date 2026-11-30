import { z } from 'zod';
import { LocationType, SourceFormat } from './model';

// HTTP / MCP response contracts (docs/ARCHITECTURE.md "API contracts"). Shared by packages,
// route handlers, the MCP server and the UI so they cannot drift.

export const ApiError = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
});
export type ApiError = z.infer<typeof ApiError>;

/**
 * Draft X12 997 acknowledgment returned next to an X12 ingest result (POST /api/ingest/x12, MCP `ingest_edi`).
 * A file for the user to send if they choose; nothing is sent. Status: A accepted, E accepted with errors,
 * R rejected, P partially accepted.
 */
export const Ack997Download = z.object({
  fileName: z.string().regex(/^[A-Za-z0-9._-]+\.edi$/),
  text: z.string().startsWith('ISA'),
  status: z.enum(['A', 'E', 'R', 'P']),
});
export type Ack997Download = z.infer<typeof Ack997Download>;

export const TraceDirection = z.enum(['back', 'forward', 'both']);
export type TraceDirection = z.infer<typeof TraceDirection>;

/** Which side of the root a lot or location sits on. `root` = the traced lot itself. */
export const TraceSide = z.enum(['root', 'back', 'forward']);
export type TraceSide = z.infer<typeof TraceSide>;

export const TraceLot = z.object({
  tlc: z.string(),
  depth: z.number().int().nonnegative(),
  side: TraceSide,
  isOrphan: z.boolean(),
  productName: z.string(),
  sku: z.string().optional(),
  sourceLocationId: z.string().optional(),
});
export type TraceLot = z.infer<typeof TraceLot>;

export const TraceLocation = z.object({
  locationId: z.string(),
  name: z.string(),
  type: LocationType,
  /**
   * pounds of traced lots that passed through (harvested, cooled, packed, shipped, received or transformed).
   * Each traced lot is counted once, so at a transform location this is traced inputs plus traced outputs.
   */
  quantityLb: z.number().nonnegative(),
  /** transform locations only: pounds of traced lots that went into transformations here (TE-R2.2) */
  inputLb: z.number().nonnegative().optional(),
  /** transform locations only: pounds of traced lots that came out of transformations here (TE-R2.2) */
  outputLb: z.number().nonnegative().optional(),
  tlcs: z.array(z.string()),
  /** forward-side locations are affected; back-side ones are source candidates */
  side: TraceSide,
});
export type TraceLocation = z.infer<typeof TraceLocation>;

export const MassBalanceRow = z.object({
  eventId: z.string(),
  eventTime: z.string(),
  locationId: z.string(),
  inputLb: z.number(),
  outputLb: z.number(),
  flagged: z.boolean(),
  /** present only when the balance could not be computed (a line lacks pounds); absent = computed (TE-R3.1) */
  status: z.literal('unknown').optional(),
  /** present only with `status: 'unknown'`: TLCs of the lines without pounds, sorted */
  unknownLbTlcs: z.array(z.string()).optional(),
  /** present only with `status: 'unknown'` when the cause is not a line without pounds, e.g. 'no input lots recorded' (BFC-R12) */
  unknownReason: z.string().optional(),
});
export type MassBalanceRow = z.infer<typeof MassBalanceRow>;

/** A location on the map. `affected` = touched by the traced lots. */
export const MapNode = z.object({
  id: z.string(),
  name: z.string(),
  type: LocationType,
  tier: z.number().int().min(0).max(4),
  parentId: z.string().optional(),
  city: z.string().optional(),
  affected: z.boolean(),
  side: TraceSide.optional(),
  /** same meaning as `TraceLocation.quantityLb`: at a transform location, traced inputs plus traced outputs */
  quantityLb: z.number().nonnegative(),
  /** transform locations only: copied from `TraceLocation.inputLb` */
  inputLb: z.number().nonnegative().optional(),
  /** transform locations only: copied from `TraceLocation.outputLb` */
  outputLb: z.number().nonnegative().optional(),
  /** lots traced through this location */
  tlcs: z.array(z.string()),
});
export type MapNode = z.infer<typeof MapNode>;

/** One event behind an edge, for provenance chips (`X12 · ASN-…`, `FAX · 0.71`). */
export const EdgeProvenance = z.object({
  eventId: z.string(),
  tlc: z.string(),
  cteType: z.enum(['ship', 'receive']),
  sourceFormat: SourceFormat,
  confidence: z.number().min(0).max(1),
  refDocType: z.string().optional(),
  refDocNumber: z.string().optional(),
  rawRef: z.string().optional(),
});
export type EdgeProvenance = z.infer<typeof EdgeProvenance>;

/** Shipments aggregated per (from, to) location pair. id = `${from}->${to}`. */
export const MapEdge = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  affected: z.boolean(),
  side: TraceSide.optional(),
  /** all lots ever moved on this edge (bounded to the first 50) */
  tlcCount: z.number().int().nonnegative(),
  /** traced lots moved on this edge */
  affectedTlcs: z.array(z.string()),
  /** provenance of the events behind this edge (UI-R2.5) */
  sourceFormats: z.array(SourceFormat),
  eventCount: z.number().int().nonnegative(),
  quantityLb: z.number().nonnegative(),
  /** up to 5 events behind this edge: affected lots first, then lowest confidence, then newest */
  provenance: z.array(EdgeProvenance).max(5).optional(),
});
export type MapEdge = z.infer<typeof MapEdge>;

/** GET /api/lots — every lot the caller can see, for the lot picker. */
export const LotSummary = z.object({
  tlc: z.string(),
  productName: z.string(),
  sku: z.string().optional(),
  isOrphan: z.boolean(),
  sourceLocationId: z.string().optional(),
  /** first event time touching the lot */
  firstSeen: z.string().optional(),
  eventCount: z.number().int().nonnegative(),
});
export type LotSummary = z.infer<typeof LotSummary>;
export const LotList = z.object({ lots: z.array(LotSummary) });
export type LotList = z.infer<typeof LotList>;

/** GET /api/gaps?partnerId= — the engine's data-gap list (GC-8). */
export const GapsResponse = z.object({ gaps: z.array(z.lazy(() => DataGap)) });
export type GapsResponse = z.infer<typeof GapsResponse>;

export const MapGraph = z.object({ nodes: z.array(MapNode), edges: z.array(MapEdge) });
export type MapGraph = z.infer<typeof MapGraph>;

/** GET /api/trace/{tlc} */
export const TraceResult = z.object({
  rootTlc: z.string(),
  direction: TraceDirection,
  lots: z.array(TraceLot),
  locations: z.array(TraceLocation),
  nodes: z.array(MapNode),
  edges: z.array(MapEdge),
  massBalance: z.array(MassBalanceRow),
  truncated: z.boolean(),
  /** measured server-side around the engine call (TE-R6.2) */
  durationMs: z.number().nonnegative(),
});
export type TraceResult = z.infer<typeof TraceResult>;

export const ScopeSide = z.object({
  lbs: z.number().nonnegative(),
  stores: z.number().int().nonnegative(),
  lots: z.array(z.string()),
  storeIds: z.array(z.string()),
});
/** GET /api/scope */
export const ScopeResult = z.object({
  tlc: z.string(),
  windowDays: z.number().int().nonnegative(),
  lotLevel: ScopeSide,
  skuLevel: ScopeSide,
  /** 1 − lotLevel.lbs / skuLevel.lbs, as a percentage 0..100 */
  shrinkPct: z.number(),
  skus: z.array(z.string()),
});
export type ScopeResult = z.infer<typeof ScopeResult>;

/** One traced lot received at a Hold Location in one Unit of Measure (RA-R2.1). */
export const HoldLine = z.object({
  tlc: z.string(),
  product: z.string(),
  /** sum of line quantities in `uom` over the Counted Events */
  quantity: z.number().nonnegative(),
  uom: z.string(),
  /** roundLb(sum of quantityLb); null when any counted line has no quantityLb (RA-R2.4) */
  lb: z.number().nonnegative().nullable(),
  /** eventTime of the earliest Counted Event, as recorded */
  receivedAt: z.string(),
  /** distinct values in event-time order, joined by '; ' ('' when none) */
  shipFrom: z.string(),
  refDocType: z.string(),
  refDocNumber: z.string(),
  /** which event types the quantity came from (BFR-R1: a mix when some shipments have no receipt) */
  via: z.enum(['receive', 'ship', 'receive_and_ship']),
  eventIds: z.array(z.string()).min(1),
});
export type HoldLine = z.infer<typeof HoldLine>;

export const HoldTotals = z.object({
  /** distinct TLCs among the lines */
  lots: z.number().int().nonnegative(),
  quantityByUom: z.array(z.object({ uom: z.string(), quantity: z.number().nonnegative() })),
  /** roundLb(sum of lb of lines with known lb) */
  lb: z.number().nonnegative(),
  /** false when any line has lb === null */
  lbComplete: z.boolean(),
});
export type HoldTotals = z.infer<typeof HoldTotals>;

export const HoldList = z.object({
  locationId: z.string(),
  name: z.string(),
  type: z.enum(['dc', 'store']),
  gln: z.string().optional(),
  city: z.string().optional(),
  lines: z.array(HoldLine),
  totals: HoldTotals,
  /** the no-receipt note when `lines` is empty (RA-R1.6) */
  note: z.string().optional(),
});
export type HoldList = z.infer<typeof HoldList>;

/** GET|POST /api/export/holds?format=json */
export const HoldListsResponse = z.object({
  rootTlc: z.string(),
  generatedAt: z.string(),
  lists: z.array(HoldList),
});
export type HoldListsResponse = z.infer<typeof HoldListsResponse>;

export const DataGap = z.object({
  kind: z.enum([
    'orphan_lot',
    'missing_kde',
    'no_upstream_events',
    'missing_ship',
    'mass_balance',
    'missing_cte',
    'mass_balance_unknown',
  ]),
  tlc: z.string().optional(),
  eventId: z.string().optional(),
  partnerId: z.string().optional(),
  locationId: z.string().optional(),
  message: z.string(),
});
export type DataGap = z.infer<typeof DataGap>;

/** openFDA food enforcement report, the fields LOT ZERO reads. */
export const RadarReport = z.object({
  recallNumber: z.string(),
  recallingFirm: z.string(),
  productDescription: z.string(),
  reasonForRecall: z.string(),
  classification: z.string(),
  reportDate: z.string(),
  distributionPattern: z.string().optional(),
  status: z.string().optional(),
  /** true for the bundled sample record (RR-R4.1) */
  sample: z.boolean(),
});
export type RadarReport = z.infer<typeof RadarReport>;

export const RadarMatch = z.object({
  report: RadarReport,
  score: z.number().min(0).max(1),
  matchedField: z.enum(['recallingFirm', 'productDescription']),
  matchedPartnerId: z.string().optional(),
  matchedProductSku: z.string().optional(),
  matchedName: z.string(),
  /** tenant lots from that partner or product in the relevant window (RR-R3.1) */
  candidateTlcs: z.array(z.string()),
});
export type RadarMatch = z.infer<typeof RadarMatch>;

/** GET /api/radar */
export const RadarResponse = z.object({
  source: z.enum(['live', 'cached', 'sample']),
  fetchedAt: z.string(),
  since: z.string(),
  matches: z.array(RadarMatch),
  others: z.array(RadarReport),
  /** the labelled sample section, always separate from live results */
  sample: z.object({ matches: z.array(RadarMatch) }),
  error: z.string().optional(),
});
export type RadarResponse = z.infer<typeof RadarResponse>;

export const AgentName = z.enum(['Tracer', 'Scribe', 'Herald', 'Auditor']);
export type AgentName = z.infer<typeof AgentName>;

/** Server-sent event payloads of POST /api/crew/investigate (ghost-crew-agents design). */
export const CrewEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('agent_start'), agent: AgentName }),
  z.object({
    type: z.literal('tool_call'),
    agent: AgentName,
    tool: z.string(),
    args: z.unknown(),
    durationMs: z.number(),
    ok: z.boolean(),
    summary: z.string().optional(),
  }),
  z.object({ type: z.literal('text'), agent: AgentName, delta: z.string() }),
  z.object({ type: z.literal('agent_end'), agent: AgentName, summary: z.record(z.string(), z.unknown()) }),
  z.object({
    type: z.literal('audit'),
    agree: z.boolean(),
    onlyTracer: z.array(z.string()),
    onlyAuditor: z.array(z.string()),
    ungrounded: z.array(z.string()),
  }),
  z.object({ type: z.literal('error'), agent: AgentName, message: z.string() }),
  z.object({ type: z.literal('done'), model: z.string() }),
]);
export type CrewEvent = z.infer<typeof CrewEvent>;
