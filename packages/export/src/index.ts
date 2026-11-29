// @lotzero/export (.kiro/specs/fda-export): FDA sortable spreadsheet (CSV, XLSX), EPCIS 2.0 JSON-LD, scope shrink.
// Pure functions; file bytes are produced in memory.
export { buildRows, cmp, COLUMNS, scopeEvents, type Column, type DateRange, type FdaRow } from './rows';
export { neutralise } from './sanitize';
export { parseCsv, toCsv } from './csv';
export { DISCLAIMER, SHEET_NAME, TEMPLATE_NOTE, toXlsx, type XlsxMeta } from './xlsx';
export { EPCIS_CONTEXT, fromEpcis, locationUrn, LOTZERO_NS, lotUrn, tlcFromUrn, toEpcis, type EpcisDocument } from './epcis';
export { scopeShrink } from './scope';
