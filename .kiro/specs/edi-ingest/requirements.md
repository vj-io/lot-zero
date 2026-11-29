# Requirements — EDI X12 Ingest

## Introduction

Parse X12 856 (Advance Ship Notice) and 850 (Purchase Order) files into canonical events and reference documents.

## Requirements

### EDI-R1 Parse 856
**User story:** As a QA manager, I want to drop in the ASN files my partners already send, so that shipments appear without retyping.
1. WHEN a valid 856 is uploaded, THE system SHALL produce one `ship` event per item-level lot, with TLC from `REF*LT`, quantity and unit from `SN1`, ship-from and ship-to from `N1*SF` / `N1*ST`, ship date from `DTM*011`, and reference document `ASN` + `BSN02`.
2. THE system SHALL read element, component and segment delimiters from the ISA segment.
3. THE system SHALL build the HL hierarchy from parent ids, not segment order.

### EDI-R2 Serialize
1. THE system SHALL serialize a parsed 856 back to X12 such that parsing the output yields an equal structure.
2. IF a value contains an active delimiter, THEN THE serializer SHALL return an error and SHALL NOT emit output.

### EDI-R3 Robustness
1. WHEN any input is given, THE parser SHALL return either a parsed document or a `ParseError` with a code and segment index, and SHALL NOT throw.
2. IF an item has no lot reference, THEN THE system SHALL emit a warning and no event for that item.
3. IF `SE01` does not match the actual segment count, THEN THE system SHALL emit a warning.
4. THE system SHALL preserve unknown segments as raw and list them as warnings.

### EDI-R4 Parse 850
1. WHEN a valid 850 is uploaded, THE system SHALL store PO number and lines as reference documents and SHALL NOT create CTE events.

### EDI-R5 Persist and link
1. WHEN events are produced, THE system SHALL upsert locations by GLN, create missing lots as orphans (TE-R4), and store `source_format = 'x12'`, `confidence = 1.0`, and `raw_ref` pointing at file and segment index.
2. THE system SHALL make ingest idempotent on (interchange control number, shipment number).

### EDI-R6 API
1. `POST /api/ingest/x12` SHALL return `{ jobId, events, warnings }` or a 422 with the `ParseError`.
2. THE system SHALL reject files over 5 MB.

## Correctness properties
Properties 1 and 2 in `docs/PBT_PLAN.md`.
