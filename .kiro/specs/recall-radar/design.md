# Design — Recall Radar

## Source

openFDA food enforcement endpoint (`/food/enforcement.json`). Query by `report_date` range, sorted newest first, page size up to the documented limit. Register a free API key and send it server-side; read current rate limits and field names from the openFDA docs before coding — do not rely on memory.

Fields used: recalling firm, product description, reason for recall, classification, report date, recall number, distribution pattern, status.

## Modules (`apps/web/lib/radar`)

| File | Exports |
|------|---------|
| `openfda.ts` | `fetchEnforcement(since): Result<Report[], FetchError>` with Zod parsing of the response |
| `cache.ts` | get/set last good response (database table `radar_cache` or KV); 15-minute TTL for freshness, kept indefinitely as fallback |
| `match.ts` | `matchReports(reports, partners, products): { matches, others }` |

## Matching

Normalise (lowercase, strip punctuation and company suffixes), then token-set similarity. Score = max(firm score, product score). Threshold 0.6 for "possible match". Pure function, unit-tested; no model call.

## UI

`/seance/radar`: source badge (live / cached / sample) with time; possible matches first with score and matched field; others in a collapsed list; "Trace matching lots" action.

## Sample record

`fixtures/radar-sample.json` — one invented report naming the fictional seed partner. Shown only under a "sample data" heading, used so the feature can be demonstrated when no live report matches a fictional company (which is the normal case).

## Testing

Unit: matcher cases; Zod parse of a recorded response. Integration: live-fail → cached path. Playwright flow C using the sample record.
