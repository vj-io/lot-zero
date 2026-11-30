// @lotzero/export (.kiro/specs/fda-export): FDA sortable spreadsheet (CSV, XLSX), EPCIS 2.0 JSON-LD, scope shrink.
// Pure functions; file bytes are produced in memory.
export { buildRows, cmp, COLUMNS, scopeEvents, type Column, type DateRange, type FdaRow } from './rows';
export { neutralise } from './sanitize';
export { parseCsv, toCsv } from './csv';
export { DISCLAIMER, SHEET_NAME, TEMPLATE_NOTE, toXlsx, type XlsxMeta } from './xlsx';
export { EPCIS_CONTEXT, fromEpcis, locationUrn, LOTZERO_NS, lotUrn, tlcFromUrn, toEpcis, type EpcisDocument } from './epcis';
export { scopeShrink } from './scope';
// FDA template workbook (.kiro/specs/fda-template-export): one tab per CTE, FDA's headings.
export { selectLines, type ListedLine } from './rows';
export { buildTemplateSheets, type TemplateSheet } from './template';
export { introductionRows, TEMPLATE_WORKBOOK_NOTE, toTemplateXlsx, type TemplateError, type TemplateMeta } from './template-xlsx';
export {
  CTE_SHEET,
  DATE_COLUMNS,
  EMPTY_COLUMNS,
  EXTENSION_COLUMNS,
  FDA_COLUMNS,
  ROW_KEY_COLUMNS,
  TEMPLATE_COLUMN_IDS,
  TEMPLATE_HEADERS,
  TEMPLATE_SHEET_NAMES,
  type ColumnId,
  type CteSheetName,
} from './template-headers';
export { eventDay, parseFdaDate, toFdaDate } from './fda-date';
// Recall Action Pack: per-location Hold Lists (.kiro/specs/recall-action-pack).
export { HOLD_HEADING, holdLists, NO_RECEIPT_NOTE } from './holds';
export { HOLD_COLUMNS, holdRows, toHoldListsCsv, type HoldColumn, type HoldRow } from './holds-csv';
export { escapeHtml, toHoldListsHtml, type HoldHtmlMeta } from './holds-html';
