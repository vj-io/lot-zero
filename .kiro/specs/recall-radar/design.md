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

## openFDA facts (read 2026-11-29)

Read on open.fda.gov on 2026-11-29 (page text fetched; the date-range and no-match behaviour is not written on the pages I could read, so it was verified against the live API the same day and is marked "observed").

- Endpoint: `https://api.fda.gov/food/enforcement.json`; all queries must use `https://api.fda.gov` (https://open.fda.gov/apis/authentication/). Dataset updated weekly, coverage 2004 onward (https://open.fda.gov/apis/food/enforcement/).
- Rate limits (https://open.fda.gov/apis/authentication/): without a key 240 requests/minute and 1,000/day per IP; with a key 240/minute and 120,000/day per key. The key goes in the `api_key` query parameter (before `search`) or as the Basic-auth username. No key is configured here; the code sends one only if `OPENFDA_API_KEY` is set.
- Paging (https://open.fda.gov/apis/query-parameters/): largest `limit` is 1000; `skip` maximum 25000. Sort is `sort=field:desc` or `:asc` (https://open.fda.gov/apis/query-syntax/). Advanced syntax: `+` replaces a space, `+AND+` joins, quotes for phrases (https://open.fda.gov/apis/advanced-syntax/).
- Field names (https://open.fda.gov/apis/food/enforcement/searchable-fields/, all strings): `recalling_firm`, `product_description`, `reason_for_recall`, `classification`, `report_date`, `recall_number`, `distribution_pattern`, `status`. Observed: `report_date` is `YYYYMMDD`; all eight fields were present on every one of 267 records in a Sep-Nov 2026 query.
- Observed: date range `search=report_date:[20261101+TO+20261130]&sort=report_date:desc&limit=1000` returns HTTP 200 with `results`; a query with no hits returns HTTP 404 with `{"error":{"code":"NOT_FOUND","message":"No matches found!"}}`, which the radar treats as an empty list. One request returned HTTP 500 `SERVER_ERROR` ("Service Unavailable") once and succeeded on retry, so 5xx is handled as a failure (cached fallback).
- Not documented anywhere I read: the `[A+TO+B]` range syntax (it is standard Elasticsearch/Lucene syntax that the API accepts).
