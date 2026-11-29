# Tasks — FDA Export, EPCIS Export, Scope

- [x] FX-1 `COLUMNS` and `FdaRow`; `buildRows` for all six CTEs; unit test per CTE. _(FX-R1, FX-R2)_
- [x] FX-2 `toCsv` with RFC 4180 quoting and `neutralise`. _(FX-R3.1, FX-R3.2)_
- [x] FX-3 `toXlsx` with frozen header, autofilter, README sheet. _(FX-R3.1, FX-R7)_
- [x] FX-4 Date-range filter. _(FX-R3.3)_
- [x] FX-5 Property test 6 (completeness, no duplicates, sorted). _(FX-R1, FX-R2)_
- [x] FX-6 `toEpcis` / `fromEpcis` with extension namespace; property test 7. _(FX-R4)_
- [x] FX-7 `scopeShrink`; property test 8. _(FX-R6)_
- [x] FX-8 Routes `/api/export/fda`, `/api/export/epcis`, `/api/scope` with timing headers. _(FX-R5)_
- [x] FX-9 Golden CSV snapshot for scenario 0412. _(FX-R1)_
- [ ] FX-10 `packages/mcp-server`: stdio + HTTP transports; tools `trace_lot`, `export_fda_sheet`, `export_epcis`, `scope_shrink`, `list_data_gaps`; Zod input schemas. _(FX-R5, TE-R1, TE-R2)_
- [ ] FX-11 Reconcile `docs/FDA_EXPORT_COLUMNS.md` with FDA's published template; note the version in README. _(FX-R1.2)_
