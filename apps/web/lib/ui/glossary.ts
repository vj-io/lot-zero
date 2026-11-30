// Plain-language explanations for the terms the product uses (BFD-R6 / UI-R3). Shown as <abbr title>.

export const GLOSSARY = {
  DC: 'Distribution centre: a warehouse that receives food from a plant and ships it to stores',
  TLC: 'Traceability lot code: the identifier printed on a lot of food',
  CTE: 'Critical tracking event: a step such as harvest, cooling, packing, shipping or receiving',
  KDE: 'Key data element: a fact the FDA requires for a tracking event, such as a date or a quantity',
  BOL: 'Bill of lading: the paper that travels with a shipment',
  X12: 'A standard electronic format for business documents such as advance ship notices',
  '856': 'X12 856: an advance ship notice, sent by a supplier before a shipment arrives',
  '997': '997 acknowledgement: the reply that tells the sender an X12 file was received',
  EPCIS: 'EPCIS 2.0: a GS1 standard for sharing supply chain events as JSON-LD',
  SKU: 'Stock keeping unit: one product, whatever its lot',
  'mass balance': 'Mass balance: the pounds that come out of a transformation should be close to the pounds that went in',
} as const;
export type GlossaryKey = keyof typeof GLOSSARY;
