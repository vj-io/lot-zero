# Kiro session 12 — live smoke of the public demo (2026-11-30)

`scripts/smoke-live.mjs` sends real requests to the deployed app and compares the answers with the golden files. It has no dependencies; it needs Node 22 or later for the built-in `fetch`. It reads every expected value from a file and none from literals in the script:

- the TLC, the affected lots and the affected stores and DCs come from `fixtures/golden/scenario-0412.json`;
- the expected FDA sortable spreadsheet row count is the number of data rows in `fixtures/golden/scenario-0412.csv`, counted with an RFC 4180 parser;
- the expected MCP tools are the `registerTool('…')` names in `packages/mcp-server/src/index.ts`.

The script first wakes the instance with `/api/network`, so the 3 s landing budget measures the app rather than a Render cold start. Any failed check prints the same table with `FAIL` and a note listing missing or extra TLCs, location ids or tool names, and the script exits with code 1. `.github/workflows/smoke-live.yml` runs it every 6 hours and on `workflow_dispatch`, which takes an optional URL. It does not run on push.

Command: `node scripts/smoke-live.mjs` (default URL `https://lot-zero.onrender.com`). Exit code: 0. Output, unedited:

```
LOT ZERO live smoke: https://lot-zero.onrender.com at 2026-11-30T05:52:43.161Z
| Result | Check                                   | Expected                   | Actual                                    | ms   | Note |
|--------|-----------------------------------------|----------------------------|-------------------------------------------|------|------|
| PASS   | GET / (landing)                         | 200 in < 3000 ms           | 200 in 368 ms                             | 369  |      |
| PASS   | GET /api/trace/TLC-ROM-0412             | 7 lots, 25 affected stores | 7 lots, 25 affected stores                | 423  |      |
| PASS   | GET /api/export/fda (csv) X-Row-Count   | 82 (golden CSV data rows)  | HTTP 200, header 82, body 82 rows         | 676  |      |
| PASS   | GET /api/export/fda?format=fda-template | XLSX (PK\x03\x04)          | HTTP 200, 27999 bytes, starts 50 4b 03 04 | 2610 |      |
| PASS   | GET /api/export/holds?format=json       | 25 golden stores + 2 DCs   | 25 stores + 2 DCs                         | 355  |      |
| PASS   | GET /api/scope lotLevel.stores          | 25                         | 25                                        | 385  |      |
| PASS   | GET /api/radar                          | 200, source live or cached | 200, live, 38 reports                     | 351  |      |
| PASS   | POST /api/mcp tools/list                | 8 tools                    | 8 tools                                   | 454  |      |

All 8 checks passed
```

The trace, Hold Lists and scope checks compare the exact sets of TLCs and location ids with the golden file, not only their counts. The CSV check compares the `X-Row-Count` header and the response body's row count with the golden CSV.

Negative check: `node scripts/smoke-live.mjs http://127.0.0.1:9`, a port with nothing listening, printed every row as `FAIL … fetch failed` and exited with code 1.
