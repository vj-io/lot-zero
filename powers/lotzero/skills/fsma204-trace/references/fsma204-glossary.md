# FSMA 204 glossary (condensed)

Condensed from LOT ZERO's `.kiro/steering/fsma204-glossary.md`. Use these terms exactly; do not invent synonyms.

| Term | Meaning |
|------|---------|
| **FSMA 204** | US Food Traceability Rule (21 CFR Part 1 Subpart S). |
| **FTL** | Food Traceability List: the foods the rule covers (leafy greens, fresh-cut produce, soft cheeses, shell eggs, finfish and others). |
| **TLC** | Traceability Lot Code: the identifier for a lot. Assigned at initial packing or Transformation; otherwise carried through unchanged. |
| **TLC Source** | The location (or a reference to it) where the TLC was assigned. |
| **CTE** | Critical Tracking Event. In LOT ZERO: `harvest`, `cool`, `initial_pack`, `ship`, `receive`, `transform`. |
| **KDE** | Key Data Element: a required data field for a CTE. |
| **Transformation** | Manufacturing or processing that changes a food or its packaging and creates a new TLC from input TLCs. |
| **Electronic sortable spreadsheet** | The file FDA can request, due within 24 hours. |
| **EPCIS 2.0** | GS1 event standard, JSON-LD binding. Event types used: `ObjectEvent`, `TransformationEvent`, `AggregationEvent`. |
| **GLN / GTIN** | GS1 location / trade-item identifiers. LOT ZERO's values are synthetic. |

## KDEs by CTE

| CTE | KDEs |
|-----|------|
| harvest | product, quantity + UOM, farm/field name, harvest date, location |
| cool | product, quantity + UOM, cooling date, cooler location, harvest location |
| initial_pack | TLC, product, quantity + UOM, packing date, pack location (TLC Source) |
| ship | TLC, product, quantity + UOM, ship-from, ship-to, ship date, TLC Source, reference document type + number |
| receive | TLC, product, quantity + UOM, previous source (ship-from), receiving location, receive date, TLC Source, reference document type + number |
| transform | input TLCs with product and quantity; new TLC, product, quantity + UOM, Transformation location (TLC Source), date completed, reference document |

## CTE to EPCIS

| CTE | EPCIS type | bizStep |
|-----|-----------|---------|
| harvest, initial_pack | ObjectEvent (ADD) | commissioning |
| cool | ObjectEvent (OBSERVE) | storing |
| ship | ObjectEvent (OBSERVE) | shipping |
| receive | ObjectEvent (OBSERVE) | receiving |
| transform | TransformationEvent | commissioning |

This is a working model for a demonstration, not a statement of the regulation.
