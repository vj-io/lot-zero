# Seed data spec

Deterministic: `pnpm seed --seed 412`. Same seed, same data. All names, GLNs, GTINs and lot codes are synthetic and must not resemble real companies.

## Company

**Hollow Creek Salad Co.** — fictional salad-kit co-packer. Product family: leafy greens (on the FDA Food Traceability List).

## Locations (47)

| Type | Count | Names |
|------|------:|-------|
| farm | 3 | Ashgrove Farm, Marrow Field, Wickerby Acres |
| cooler | 1 | Coldharbour Cooling |
| processor | 1 | Hollow Creek Plant 1 |
| dc | 2 | Northgate DC, Southmere DC |
| store | 40 | Lantern Market #01–#40 |

Each gets a synthetic 13-digit GLN, a city, lat/lng on a fictional grid (not real addresses).

## Products

| Product | Role |
|---------|------|
| Romaine, whole head | raw |
| Green leaf lettuce | raw |
| Shredded carrot | raw (from a 4th-party supplier, creates a data gap on purpose) |
| Caesar Kit 12 oz | finished |
| Garden Kit 10 oz | finished |
| Shredded Romaine 2 lb (foodservice) | finished |

## Timeline

30 days ending "today − 2 days". About 5,000 events:

1. **Harvest** at farms → raw lots `TLC-ROM-####`, `TLC-GRL-####`.
2. **Ship → Receive** farm → cooler; **Cool**.
3. **Ship → Receive** cooler → processor.
4. **Transform** at processor: 1–3 raw lots in, 1–2 finished lots out (`TLC-CSK-####`, `TLC-GDK-####`, `TLC-SRM-####`). Yield 0.80–0.92.
5. **Ship → Receive** processor → DC → stores. Each finished lot reaches a subset of stores.

## The scenario

- **Patient Zero:** `TLC-ROM-0412`, harvested at Marrow Field.
- It is an input to several transforms across two production days, so it contaminates multiple finished lots across more than one SKU, shipped through both DCs to a subset of stores.
- The generator **computes** the affected finished lots, DCs, stores and pounds and writes them to `fixtures/golden/scenario-0412.json`. The UI and video show those computed numbers. Nothing is hardcoded.

## Deliberate imperfections (so the demo is honest)

| Imperfection | Purpose |
|--------------|---------|
| One store receipt references an unknown TLC | shows orphan-lot handling (TE-R4) |
| One transform's output is inflated beyond tolerance | shows the mass-balance flag |
| Carrot supplier has no upstream events | shows a data gap the Tracer agent names |
| One shipment exists only as a sample 856 file, not in the seed | Intake demo adds it live |
| One certificate exists only as a sample fax | Intake demo adds it live |

## Source-format mix

Events are tagged so the map can show provenance: about 60% `x12`, 25% `csv`, 10% `fax`, 5% `whatsapp`.

## Radar tie-in

One trading partner and one product description are named so that a fuzzy match can be demonstrated against a **cached, clearly labelled sample** openFDA record if no live record matches on the day. Do not claim a live match that did not happen.
