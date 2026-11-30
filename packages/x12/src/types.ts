// Shared X12 types. Design: .kiro/specs/edi-ingest/design.md

export type ParseErrorCode =
  | 'ISA_TOO_SHORT'
  | 'BAD_DELIMITERS'
  | 'UNBALANCED_ENVELOPE'
  | 'UNKNOWN_TRANSACTION_SET'
  | 'HL_PARENT_MISSING'
  | 'MISSING_REQUIRED_SEGMENT'
  /** over the segment or item cap (index.ts MAX_SEGMENTS, MAX_SESSION_EVENTS items) */
  | 'TOO_LARGE';

export interface ParseError {
  code: ParseErrorCode;
  /** ordinal of the offending segment (0 = ISA) */
  segmentIndex: number;
  segmentId?: string;
  message: string;
  /** the faulty data element of `segmentId` (1-based, e.g. 2 = HL02), when one is to blame; used for 997 AK4 */
  element?: { position: number; reason: 'missing' | 'invalid' };
  /** a required segment that is absent; `segmentIndex` is where its absence was detected. Used for 997 AK3 */
  missingSegmentId?: string;
}

export type X12WarningCode =
  | 'UNKNOWN_SEGMENT'
  | 'SE_COUNT_MISMATCH'
  | 'CTT_COUNT_MISMATCH'
  | 'CONTROL_NUMBER_MISMATCH'
  | 'EXTRA_TRANSACTION_SET'
  | 'MISSING_LOT'
  | 'INVALID_EVENT'
  | 'NO_GLN'
  | 'BAD_DATE'
  | 'UNIT_NOT_CONVERTIBLE'
  | 'UNKNOWN_PRODUCT'
  /** an item has a second or later REF*LT that carries no quantity of its own, so no event is made for it (BFC-R3) */
  | 'EXTRA_LOT_NOT_MAPPED'
  /** SN102 is 0, so no event is made for the item (BFC-R9) */
  | 'ZERO_QUANTITY';

export interface X12Warning {
  code: X12WarningCode;
  message: string;
  segmentIndex?: number;
}

export interface Delimiters {
  element: string;
  component: string;
  segment: string;
}

/** `el` excludes the segment id: ISA01 is `el[0]`. */
export interface Segment {
  index: number;
  id: string;
  el: string[];
  raw: string;
}

export interface Interchange {
  senderId: string;
  receiverId: string;
  /** ISA13, nine digits */
  controlNumber: string;
  /** YYMMDD */
  date: string;
  /** HHMM */
  time: string;
}

export interface Party {
  name: string;
  /** N103, e.g. UL (GLN) */
  qualifier?: string;
  /** N104 */
  id?: string;
  address?: string;
  city?: string;
  state?: string;
  postal?: string;
}

export interface AsnItem {
  /** HL01 of the item loop */
  hlId: string;
  /** LIN01 */
  lineId: string;
  /** LIN qualifier -> id, e.g. { UP: '099990004120' } */
  productIds: Record<string, string>;
  quantity: number;
  uom: string;
  description?: string;
  /** REF*LT: the TLC */
  lot?: string;
  /** provenance only (set by the parser): segment the lot came from, else the item HL */
  srcIndex?: number;
}

export interface Asn856 {
  interchange: Interchange;
  /** BSN02 */
  shipmentNumber: string;
  /** ST02 of the transaction set; provenance for event ids (BFC-R2) */
  stControlNumber?: string;
  /** BSN03, CCYYMMDD */
  date: string;
  /** BSN04, HHMM or '' */
  time: string;
  shipment: {
    carrier?: string;
    bol?: string;
    /** DTM*011, CCYYMMDD */
    shipDate?: string;
    shipTime?: string;
    shipFrom: Party;
    shipTo: Party;
  };
  orders: { poNumber?: string; items: AsnItem[] }[];
  unknownSegments: { index: number; raw: string }[];
}

export interface Po850Line {
  lineId: string;
  quantity: number;
  uom: string;
  productIds: Record<string, string>;
  description?: string;
}

export interface Po850 {
  interchange: Interchange;
  poNumber: string;
  date?: string;
  lines: Po850Line[];
  unknownSegments: { index: number; raw: string }[];
}

export type X12Document =
  | { kind: '856'; asn: Asn856; warnings: X12Warning[] }
  | { kind: '850'; po: Po850; warnings: X12Warning[] };

export interface SerializeError {
  code: 'BAD_DELIMITERS' | 'DELIMITER_COLLISION' | 'INVALID_FIELD';
  field: string;
  message: string;
}

/** One transaction set between ST and SE. */
export interface Transaction {
  st: Segment;
  se: Segment;
  body: Segment[];
}
