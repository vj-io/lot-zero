# Requirements — FDA Export, EPCIS Export, Scope

## Introduction

Turn a trace result into the files a regulator or trading partner can use, and quantify how much a lot-level recall saves over a naive one.

## Requirements

### FX-R1 Sortable spreadsheet rows
**User story:** As a QA manager, I want the FDA-style spreadsheet for a lot in one click, so that I can meet a 24-hour request.
1. WHEN an export is requested for TLC *t*, THE system SHALL emit exactly one row per (event, TLC) pair where the TLC is in the full back-and-forward trace of *t*.
2. THE system SHALL populate columns as defined in `docs/FDA_EXPORT_COLUMNS.md`, leaving non-applicable cells empty.

### FX-R2 Ordering and uniqueness
1. THE system SHALL sort rows by event time, then CTE, then TLC.
2. THE system SHALL NOT emit duplicate rows.

### FX-R3 Formats
1. THE system SHALL produce CSV (UTF-8, RFC 4180) and XLSX (frozen header, autofilter, a README sheet with scope, generation time, row count and disclaimer).
2. THE system SHALL neutralise cells beginning with `=`, `+`, `-` or `@`.
3. WHERE a date range is supplied, THE system SHALL restrict rows to events in that range.

### FX-R4 EPCIS 2.0
1. WHEN an EPCIS export is requested, THE system SHALL produce an `EPCISDocument` in JSON-LD using the GS1 EPCIS 2.0 context, mapping CTEs per the glossary.
2. THE system SHALL convert an exported document back to canonical events without loss.

### FX-R5 Timing
1. WHEN an export completes, THE system SHALL return the measured generation time and row count.

### FX-R6 Scope shrink
1. WHEN scope is requested for TLC *t*, THE system SHALL compute lot-level scope (forward trace) and SKU-level scope (all lots of the same SKUs as the affected finished lots within ±N days of the affected production dates; default N = 3), each as pounds and store count.
2. THE lot-level set of locations SHALL be a subset of the SKU-level set.
3. THE system SHALL return the percentage reduction in pounds.

### FX-R7 Disclaimer
1. THE system SHALL include the demonstration disclaimer in the XLSX README sheet and on the export screen.

## Correctness properties
Properties 6, 7, 8 in `docs/PBT_PLAN.md`.
