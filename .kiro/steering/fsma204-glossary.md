---
inclusion: fileMatch
fileMatchPattern: "**/{trace,export,ingest,core,seed}/**"
---

# FSMA 204 and EPCIS glossary

Use these terms exactly. Do not invent synonyms in code, UI or docs.

| Term | Meaning |
|------|---------|
| **FSMA 204** | US Food Traceability Rule (21 CFR Part 1 Subpart S). |
| **FTL** | Food Traceability List — foods the rule covers (leafy greens, fresh-cut produce, soft cheeses, shell eggs, finfish, and others). |
| **TLC** | Traceability Lot Code — the identifier for a lot. Assigned at initial packing or transformation; otherwise carried through unchanged. |
| **TLC Source** | The location (or a reference to it) where the TLC was assigned. |
| **CTE** | Critical Tracking Event. In this project: `harvest`, `cool`, `initial_pack`, `ship`, `receive`, `transform`. |
| **KDE** | Key Data Element — a required data field for a CTE. |
| **Transformation** | Manufacturing/processing that changes a food or its packaging and creates a new TLC from input TLCs. |
| **Electronic sortable spreadsheet** | The file FDA can request, due within 24 hours. |
| **EPCIS 2.0** | GS1 event standard; JSON-LD binding. Event types used: `ObjectEvent`, `TransformationEvent`, `AggregationEvent`. |
| **GLN / GTIN** | GS1 location / trade-item identifiers. Seed values are synthetic. |

## KDEs we store, by CTE

| CTE | KDEs |
|-----|------|
| harvest | product, quantity + UOM, farm/field name, harvest date, location |
| cool | product, quantity + UOM, cooling date, cooler location, harvest location |
| initial_pack | TLC, product, quantity + UOM, packing date, pack location (TLC source) |
| ship | TLC, product, quantity + UOM, ship-from, ship-to, ship date, TLC source, reference document type + number |
| receive | TLC, product, quantity + UOM, previous source (ship-from), receiving location, receive date, TLC source, reference document type + number |
| transform | input TLCs with product and quantity; new TLC, product, quantity + UOM, transformation location (TLC source), date completed, reference document |

This is a working model for a demonstration, not a statement of the regulation. See `docs/FDA_EXPORT_COLUMNS.md`.

## Mapping to EPCIS

| CTE | EPCIS type | bizStep |
|-----|-----------|---------|
| harvest, initial_pack | ObjectEvent (ADD) | commissioning |
| cool | ObjectEvent (OBSERVE) | storing |
| ship | ObjectEvent (OBSERVE) | shipping |
| receive | ObjectEvent (OBSERVE) | receiving |
| transform | TransformationEvent | commissioning |

## Wording in the UI

Say "trace", "affected lots", "affected locations". The themed labels ("possess", "exorcise") appear only in the spooky theme and always alongside the plain term.
