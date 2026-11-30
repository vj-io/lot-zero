// FDA template column headings (FXT-R1.2, FXT-R3.11, FXT-R4.1). Copied from FDA's illustrative electronic sortable
// spreadsheet template, docs/reference/fda-sortable-spreadsheet-template.txt (fda.gov/media/179616, PDF of
// fda.gov/media/179617), with backslashes removed and whitespace collapsed. template-headers.test.ts checks every
// heading's wording, order and count against that file.
import type { CteType, LotRole } from '@lotzero/core';

export const TEMPLATE_SHEET_NAMES = ['Introduction', 'Harvesting', 'Cooling', 'Initial Packing', 'Shipping', 'Receiving', 'Transformation'] as const;
export type TemplateSheetName = (typeof TEMPLATE_SHEET_NAMES)[number];
export type CteSheetName = Exclude<TemplateSheetName, 'Introduction'>;

export const CTE_SHEET: Readonly<Record<CteType, CteSheetName>> = {
  harvest: 'Harvesting',
  cool: 'Cooling',
  initial_pack: 'Initial Packing',
  ship: 'Shipping',
  receive: 'Receiving',
  transform: 'Transformation',
};

/** LOT ZERO additions after FDA's columns on every CTE sheet (FXT-R3.10, FXT-R4.4). */
export const EXTENSION_COLUMNS = [
  'LOT ZERO Traceability Lot Code',
  'LOT ZERO Lot Role',
  'LOT ZERO Event Date/Time',
  'LOT ZERO Record Source Format',
  'LOT ZERO Extraction Confidence',
] as const;

const LOC = ['name', 'phone', 'street', 'city', 'state', 'zip', 'country'] as const;
type Loc<P extends string> = `${P}.${(typeof LOC)[number]}`;
const PROD = ['name', 'brand', 'commodity', 'variety', 'size', 'style'] as const;
type Prod<P extends string> = `${P}.${(typeof PROD)[number]}`;

export type ColumnId =
  | Loc<'isr' | 'farm' | 'cooled' | 'src' | 'from' | 'ips' | 'recv'>
  | Prod<'pd' | 'in' | 'out'>
  | 'commodity' | 'variety' | 'qty' | 'uom' | 'field' | 'container' | 'date'
  | 'ref.type' | 'ref.number' | 'ref2.type' | 'ref2.number'
  | 'in.date' | 'in.qty' | 'in.uom' | 'in.tlc'
  | 'harvester.name' | 'harvester.phone' | 'harvest.date' | 'cooling.date'
  | 'tlc' | 'out.qty' | 'out.uom' | 'out.tlc' | 'src.ref'
  | 'x.tlc' | 'x.role' | 'x.time' | 'x.format' | 'x.confidence';

type Col = readonly [ColumnId, string];

// FDA's location and product prefixes, as written on each tab
const ISR = 'Location Description for the Immediate Subsequent Recipient (other than a transporter)';
const FARM = 'Location Description for the Farm where the Food was Harvested';
const COOLED = 'Location Description for where the Food was Cooled';
const PACKED = 'Product Description of the Packed Food';
const PACKSRC = 'Location Description for where you Initially Packed the Food (i.e., the Traceability Lot Code Source)';
const PD = 'Product Description';
const SHIPFROM = 'Location Description for the Location from which you Shipped the Food';
const TLCSRC = 'Location Description for the Traceability Lot Code Source';
const IPS = 'Location Description for the Immediate Previous Source (other than a transporter)';
const RECV = 'Location Description for where the Food was Received';
const INFTL = 'Product Description for the Incoming FTL Food used in Transformation (if applicable)';
const XFSRC = 'Location Description for where you Transformed the Food (i.e., the Traceability Lot Code Source)';
const PRODUCED = 'Product Description for the Food Produced through Transformation';
const SHAREABLE = '(Shareable reference (e.g., URL, FDA FFRN) to pass along the supply chain, which FDA can use to access the Location Description where the Traceability Lot Code was assigned)';
const TLCSRCREF = `Traceability Lot Code Source Reference (if applicable) ${SHAREABLE}`;
const TLCSRCREF2 = `Traceability Lot Code Source Reference (may be provided instead of the location description for the TLC Source) ${SHAREABLE}`;
const REF2NUM = 'Reference Document Number2 (Corresponding number of the additional reference document if needed)';

/** Seven location columns: [business name note, phone note, street note], `slash` for FDA's State/Region spelling. */
function loc(id: 'isr' | 'farm' | 'cooled' | 'src' | 'from' | 'ips' | 'recv', prefix: string, name: string, phone: string, street: string, slash = false): Col[] {
  return [
    [`${id}.name`, `${prefix} Business Name (${name})`],
    [`${id}.phone`, `${prefix} Phone Number (${phone})`],
    [`${id}.street`, `${prefix} Street Address or Geographic Coordinates (${street})`],
    [`${id}.city`, `${prefix} City`],
    [`${id}.state`, `${prefix} ${slash ? 'State/Region' : 'State or Region'}`],
    [`${id}.zip`, `${prefix} ${slash ? 'ZIP/Postal Code' : 'ZIP or Postal Code'}`],
    [`${id}.country`, `${prefix} Country`],
  ];
}

const PACKAGING_SIZE = 'Packaging Size (Packaging Configuration OR Count OR Weight + Unit of Measure)';
const PACKAGING_STYLE = 'Packaging Style (e.g., Cartons, Trays, Cases, Clamshell, etc.)';

const ISR_RECEIVED = loc('isr', ISR, 'Name of the Company Operating the Location Receiving the Food', 'Phone Number to Call the Location Receiving the Food', 'Street Address or Geographic Coordinates of the Actual Location Where the Food is Received');
const FARM_COLS = loc('farm', FARM, 'Name of the Company Operating the Farm where the food was harvested', 'Phone Number to Call the Farm where the food was harvested', 'Street Address or Geographic Coordinates for the Farm where the Food was Harvested');
const COMMODITY: Col = ['commodity', 'Commodity (e.g., Melon, Lettuce, aquaculture Shrimp)'];
const VARIETY: Col = ['variety', 'Variety (if applicable) (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp)'];
const TLC_SHIPPED: Col = ['tlc', 'Traceability Lot Code (The Traceability Lot Code assigned to the food by the Initial Packer / First Land Based Receiver / person who Transformed the Food)'];
const QTY_CASES: Col = ['qty', 'Quantity (e.g., 6, 25, 100, 200)'];
const UOM_CASES: Col = ['uom', 'Unit of Measure (e.g., cases, reusable plastic containers, tanks, pounds)'];
const PD_COLS: Col[] = [
  ['pd.name', `${PD} Product Name`],
  ['pd.brand', `${PD} Brand Name (if applicable) (Marketed Brand of this food product)`],
  ['pd.commodity', `${PD} Commodity (if applicable) (e.g., Melon, Lettuce, Tuna, Soft Cheese)`],
  ['pd.variety', `${PD} Variety (if applicable) (e.g., Small White Honeydew, Romaine, Albacore, Queso Fresco)`],
  ['pd.size', `${PD} ${PACKAGING_SIZE}`],
  ['pd.style', `${PD} ${PACKAGING_STYLE}`],
];
const TLCSRC_COLS: Col[] = [
  ...loc('src', TLCSRC, 'Business Name of the Traceability Lot Code Source', 'Phone Number to Call the Traceability Lot Code Source', 'Street Address or Geographic Coordinates of the Traceability Lot Code Source', true),
  ['src.ref', TLCSRCREF2],
];
const ref2 = (what: string): Col[] => [
  ['ref2.type', `Reference Document Type2 (Additional reference document type related to ${what} if needed)`],
  ['ref2.number', REF2NUM],
];

/** Per CTE sheet: [column id, FDA heading] in FDA's order. */
export const FDA_COLUMNS: { readonly [S in CteSheetName]: readonly Col[] } = {
  Harvesting: [
    ...ISR_RECEIVED,
    COMMODITY,
    VARIETY,
    ['qty', 'Quantity (e.g., 75, 200)'],
    ['uom', 'Unit of Measure (e.g., bins, pounds)'],
    ...FARM_COLS,
    ['field', 'For produce, the name of the field or other growing area from which the food was harvested (which must correspond to the name used by the grower)'],
    ['container', 'For aquacultured food, the name of the container (e.g., pond, pool, tank, cage) from which the food was harvested (which must correspond to the container name used by the aquaculture farmer)'],
    ['date', 'Harvest Date (mm/dd/yyyy)'],
    ['ref.type', 'Reference Document Type (e.g., Harvest log, invoice, sales receipt)'],
    ['ref.number', 'Reference Document Number (e.g., Entries 395 402, INV 750A, No. 23 10284)'],
    ...ref2("this food's harvest"),
  ],
  Cooling: [
    ...ISR_RECEIVED,
    COMMODITY,
    VARIETY,
    ['qty', 'Quantity (e.g., 75, 200)'],
    ['uom', 'Unit of Measure (e.g., bins, pounds)'],
    ...loc('cooled', COOLED, 'Name of the Company Operating the Location that cooled the food', 'Phone Number to Call the Location that cooled the food', 'Street Address or Geographic Coordinates of the Actual Location where the Food was Cooled'),
    ['date', 'Cooling Date (mm/dd/yyyy)'],
    ...FARM_COLS,
    ['ref.type', 'Reference Document Type (e.g., Production log, Work Order)'],
    ['ref.number', 'Reference Document Number (e.g., Entries 395 402, WO 719 2043)'],
    ...ref2('the cooling of this food'),
  ],
  'Initial Packing': [
    ['in.commodity', 'Commodity of the food received (e.g., Melon, Lettuce, aquaculture Shrimp)'],
    ['in.variety', 'Variety (if applicable) of the food received (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp)'],
    ['in.date', 'Receive Date (mm/dd/yyyy)'],
    ['in.qty', 'Quantity of the food received (e.g., 75, 200)'],
    ['in.uom', 'Unit of Measure of the food received (e.g., bins, pounds)'],
    ...FARM_COLS,
    ['field', 'For Produce, the Name of the Field or Other Growing Area from which the Food was Harvested (which must correspond to the name used by the grower)'],
    ['container', 'For Aquacultured food, the Name of the Container (e.g., pond, pool, tank, cage) from which the Food was Harvested (which must correspond to the container name used by the aquaculture farmer)'],
    ['harvester.name', 'Harvester Business Name'],
    ['harvester.phone', 'Harvester Phone Number'],
    ['harvest.date', 'Harvesting Date (mm/dd/yyyy)'],
    ...loc('cooled', `${COOLED} (if applicable)`, 'Name of the Company Operating the Location that cooled the food', 'Phone Number to Call the Location that cooled the food', 'Street Address or Geographic Coordinates of the Actual Location where the Food was Cooled'),
    ['cooling.date', 'Cooling Date (if applicable) (mm/dd/yyyy)'],
    ['tlc', 'Traceability Lot Code (The Traceability Lot Code you assigned to this packed food)'],
    ['out.name', `${PACKED} Product Name`],
    ['out.brand', `${PACKED} Brand Name (if applicable) (Marketed Brand of this food product)`],
    ['out.commodity', `${PACKED} Commodity (if applicable) (e.g., Melon, Lettuce, aquaculture Shrimp)`],
    ['out.variety', `${PACKED} Variety (if applicable) (e.g., Small White Honeydew, Romaine, Whiteleg Shrimp)`],
    ['out.size', `${PACKED} ${PACKAGING_SIZE}`],
    ['out.style', `${PACKED} ${PACKAGING_STYLE}`],
    ['out.qty', 'Quantity of Packed Food (e.g., 6, 25, 100, 200)'],
    ['out.uom', 'Unit of Measure of Packed Food (e.g., cases, reusable plastic containers, tanks, pounds)'],
    ...loc('src', PACKSRC, 'Name of the Company Operating the Location where you Initially Packed the Food', 'Phone Number to Call the Location where you Initially Packed the Food', 'Street Address or Geographic Coordinates of the Actual Location where you Initially Packed the Food'),
    ['src.ref', TLCSRCREF],
    ['date', 'Initial Packing Date (mm/dd/yyyy)'],
    ['ref.type', 'Reference Document Type (e.g., Production log, Work Order)'],
    ['ref.number', 'Reference Document Number (e.g., Production Log 123, WO 719 2043)'],
    ...ref2('the initial packing of this food'),
  ],
  Shipping: [
    TLC_SHIPPED,
    QTY_CASES,
    UOM_CASES,
    ...PD_COLS,
    ...loc('isr', ISR, 'Name of the Company Operating the Location Receiving the Food', 'Phone Number to Call the Location Receiving the Food', 'Street Address or Geographic Coordinates of the Actual Location Where the Food is to be Received'),
    ...loc('from', SHIPFROM, 'Name of the Company Operating the Location the Food Shipped from', 'Phone Number to Call the Location the Food Shipped from', 'Street Address or Geographic Coordinates of the Actual Location from which the food was sent'),
    ['date', 'Shipping Date (mm/dd/yyyy)'],
    ...TLCSRC_COLS,
    ['ref.type', 'Reference Document Type (e.g., Advance Shipping Notice, Bill of Lading (BOL), Invoice)'],
    ['ref.number', 'Reference Document Number (e.g., ASN 10212025, BOL 042520 XYZ, Invoice 750A)'],
    ...ref2('the shipping of this food'),
  ],
  Receiving: [
    TLC_SHIPPED,
    QTY_CASES,
    UOM_CASES,
    ...PD_COLS,
    ...loc('ips', IPS, 'Name of the Company Operating the Location that the Food Arrived from', 'Phone Number to Call the Location that the Food Arrived from', 'Street Address or Geographic Coordinates of the Actual Location from which the food was sent'),
    ...loc('recv', RECV, 'Name of the Company Operating the Location that Received the Food', 'Phone Number to Call the Location that Received the Food', 'Street Address or Geographic Coordinates of the Actual Location Where the Food was Received'),
    ['date', 'Date you Received the Food (mm/dd/yyyy)'],
    ...TLCSRC_COLS,
    ['ref.type', 'Reference Document Type (e.g., Receipt of Goods, Advance Shipping Notice, Bill of Lading (BOL))'],
    ['ref.number', 'Reference Document Number (e.g., 24 1103 48, ASN 10212025, BOL 042520 XYZ)'],
    ...ref2('the receiving of this food'),
  ],
  Transformation: [
    ['in.tlc', 'Traceability Lot Code for the FTL Food used in Transformation (if applicable) (The Traceability Lot Code of the incoming food used in this transformation)'],
    ['in.name', `${INFTL} Product Name`],
    ['in.brand', `${INFTL} Brand Name (if applicable) (Marketed Brand for the incoming food used in transformation)`],
    ['in.commodity', `${INFTL} Commodity (if applicable) (e.g., Lettuce, Tuna)`],
    ['in.variety', `${INFTL} Variety (if applicable) (e.g., Romaine, Albacore)`],
    ['in.size', `${INFTL} ${PACKAGING_SIZE}`],
    ['in.style', `${INFTL} ${PACKAGING_STYLE}`],
    ['in.qty', 'Quantity of the food from this traceability lot that was used in the transformation (if applicable) (e.g., 6, 25, 100, 200)'],
    ['in.uom', 'Unit of measure for the food from this traceability lot that was used in the transformation (if applicable) (e.g., cases, reusable plastic containers, tanks, pounds)'],
    ['out.tlc', 'New Traceability Lot Code you assigned to the Food Produced Through Transformation'],
    ...loc('src', XFSRC, 'Name of the Company Operating the Location where the Traceability Lot Code was assigned', 'Phone Number to Call the Location where the Traceability Lot Code was assigned', 'Street Address or Geographic Coordinates of the Actual Location where the Food was Transformed', true),
    ['src.ref', TLCSRCREF],
    ['date', 'Transformation Completion Date (mm/dd/yyyy)'],
    ['out.name', `${PRODUCED} Product Name`],
    ['out.brand', `${PRODUCED} Brand Name (if applicable) (Marketed Brand of a food produced through this transformation)`],
    ['out.commodity', `${PRODUCED} Commodity (if applicable) (e.g., Sliced Apples, Bagged Salad, Tuna Salad, Soft Cheese)`],
    ['out.variety', `${PRODUCED} Variety (if applicable) (e.g., Red Delicious, Queso Fresco)`],
    ['out.size', `${PRODUCED} ${PACKAGING_SIZE}`],
    ['out.style', `${PRODUCED} ${PACKAGING_STYLE}`],
    ['out.qty', 'Quantity of the Food Produced through Transformation (e.g., 6, 25, 100, 200)'],
    ['out.uom', 'Unit of Measure for the Food Produced through Transformation (e.g., cases, reusable plastic containers, tanks, pounds)'],
    ['ref.type', 'Reference Document Type (e.g., Work Order, Batch Log, Production Log)'],
    ['ref.number', 'Reference Document Number (e.g., WO 719 2043, Batch Log 01202021, Production Log 123)'],
    ...ref2('the transformation of this food'),
  ],
};

const EXTENSION_IDS: readonly ColumnId[] = ['x.tlc', 'x.role', 'x.time', 'x.format', 'x.confidence'];

const sheetsOf = <T,>(f: (s: CteSheetName) => T): { readonly [S in CteSheetName]: T } => ({
  Harvesting: f('Harvesting'),
  Cooling: f('Cooling'),
  'Initial Packing': f('Initial Packing'),
  Shipping: f('Shipping'),
  Receiving: f('Receiving'),
  Transformation: f('Transformation'),
});

/** Column ids of each CTE sheet, FDA's then the extension ids: the order cells are written in. */
export const TEMPLATE_COLUMN_IDS = sheetsOf((s) => [...FDA_COLUMNS[s].map(([id]) => id), ...EXTENSION_IDS]);
/** FDA headings then EXTENSION_COLUMNS: row 1 of each CTE sheet (FXT-R1.2). */
export const TEMPLATE_HEADERS = sheetsOf((s) => [...FDA_COLUMNS[s].map(([, h]) => h), ...EXTENSION_COLUMNS]);

/** FDA date columns per sheet (FXT-R4.1). */
export const DATE_COLUMNS: { readonly [S in CteSheetName]: readonly ColumnId[] } = {
  Harvesting: ['date'],
  Cooling: ['date'],
  'Initial Packing': ['in.date', 'harvest.date', 'cooling.date', 'date'],
  Shipping: ['date'],
  Receiving: ['date'],
  Transformation: ['date'],
};

/** Quantity, unit and reference-number columns that identify a row's line, by sheet and Lot Role (Property 1). */
export function ROW_KEY_COLUMNS(sheet: CteSheetName, role: LotRole): { qty: ColumnId; uom: ColumnId; ref: ColumnId } {
  if (sheet === 'Initial Packing' || sheet === 'Transformation') {
    return role === 'input' ? { qty: 'in.qty', uom: 'in.uom', ref: 'ref.number' } : { qty: 'out.qty', uom: 'out.uom', ref: 'ref.number' };
  }
  return { qty: 'qty', uom: 'uom', ref: 'ref.number' };
}

const ALWAYS_EMPTY = /\.(phone|state|zip|country|brand|variety|size|style)$/;
const ALWAYS_EMPTY_IDS: ReadonlySet<ColumnId> = new Set<ColumnId>(['variety', 'container', 'harvester.name', 'harvester.phone', 'ref2.type', 'ref2.number']);
/** Columns LOT ZERO holds no data for, per sheet: always written empty, never "N/A" (FXT-R3.2, FXT-R3.11). */
export const EMPTY_COLUMNS = sheetsOf((s) =>
  TEMPLATE_COLUMN_IDS[s].filter(
    (id) =>
      ALWAYS_EMPTY.test(id) ||
      ALWAYS_EMPTY_IDS.has(id) ||
      (s === 'Initial Packing' && (id === 'in.date' || id === 'harvest.date' || id === 'cooling.date' || id.startsWith('cooled.') || id.startsWith('farm.'))),
  ),
);
