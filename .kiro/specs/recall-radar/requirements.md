# Requirements — Recall Radar

## Introduction

Watch public FDA food enforcement reports and tell the user whether any involve their suppliers or products.

## Requirements

### RR-R1 Fetch
1. WHEN the radar is opened, THE system SHALL request recent food enforcement reports from openFDA for a configurable look-back window (default 30 days).
2. THE system SHALL cache successful responses for 15 minutes.
3. IF the live request fails, THEN THE system SHALL serve the last cached response and label it "cached" with its fetch time.
4. IF no cached response exists, THEN THE system SHALL show a plain error and a retry control.

### RR-R2 Match
1. THE system SHALL fuzzy-match each report's recalling firm and product description against the tenant's trading partners and product names.
2. THE system SHALL show the match score and which field matched, and SHALL list unmatched reports separately.
3. THE system SHALL NOT present a match as confirmed; wording is "possible match".

### RR-R3 Act
1. WHEN the user chooses "Trace matching lots" on a match, THE system SHALL list the tenant's lots from that partner or product in the relevant date window and open the map with them selected.

### RR-R4 Honesty
1. THE system SHALL label any bundled sample report as "sample data" and SHALL NOT mix it with live results unlabelled.
2. THE system SHALL show the source ("openFDA") and that reports are public FDA data.

### RR-R5 API and tool
1. `GET /api/radar` SHALL return `{ source: 'live'|'cached'|'sample', fetchedAt, matches, others }`.
2. THE MCP tool `openfda_search` SHALL expose the same data.
