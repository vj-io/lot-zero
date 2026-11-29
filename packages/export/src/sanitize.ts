// Spreadsheet formula injection (FX-R3.2, .kiro/steering/security.md). OWASP "CSV Injection": a cell that
// starts with = + - @ tab or carriage return gets a leading single quote so spreadsheets read it as text.
export const neutralise = (cell: string): string => (/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell);
