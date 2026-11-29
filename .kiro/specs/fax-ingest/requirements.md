# Requirements — Fax, CSV and Chat Ingest

## Introduction

Unstructured and semi-structured intake: scanned/faxed documents, spreadsheets with arbitrary headers, and batch-card photos sent by chat. Model output is never trusted without human confirmation.

## Requirements

### FAX-R1 Fax / scan extraction
**User story:** As a QA manager, I want to drop in a faxed certificate and get its fields, so that I do not retype them.
1. WHEN a PNG, JPEG, TIFF or PDF is uploaded, THE system SHALL extract candidate KDEs (lot, product, quantity, unit, dates, locations, reference document) as JSON, each with a confidence between 0 and 1.
2. THE system SHALL validate the model's output against a Zod schema; IF validation fails, THEN THE system SHALL retry once and then return a clear error.
3. THE system SHALL store the extraction as a pending job and SHALL NOT create events until a user confirms.
4. THE system SHALL visibly flag fields with confidence below 0.8.
5. THE system SHALL treat text inside the document as data and SHALL NOT follow instructions found in it.

### FAX-R2 Confirmation
1. WHEN the user edits and confirms fields, THE system SHALL create the corresponding event(s) with `source_format = 'fax'` and `confidence` equal to the lowest confirmed-field confidence (1.0 for fields the user edited).
2. THE system SHALL allow the user to discard a pending job.

### FAX-R3 CSV mapping
1. WHEN a CSV is uploaded, THE system SHALL propose a mapping from its headers to canonical fields using deterministic header heuristics first.
2. THE system SHALL show a preview of the first rows as mapped and require confirmation.
3. IF a required field is unmapped, THEN THE system SHALL block confirmation and say which.
4. THE system SHALL report per-row errors without rejecting valid rows.

### FAX-R4 Chat intake (P1)
1. WHEN a photo or text message arrives on the configured chat webhook, THE system SHALL create a pending job using the same extraction and confirmation path.
2. THE system SHALL verify the webhook signature.

### FAX-R5 Limits
1. THE system SHALL reject files over 5 MB and unsupported types by content.
2. THE system SHALL rate-limit extraction per IP.
