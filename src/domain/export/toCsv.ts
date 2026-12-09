import { DOCUMENT_COLUMNS } from "./buildExportRows";
import type { DocumentExportRow } from "./buildExportRows";
import { formatCents } from "./formatCents";

function csvField(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function csvRow(values: string[]): string {
  return values.map(csvField).join(",");
}

// Money columns hold cents; this is the final cell write for CSV, so it's the one place
// that converts cents back to a decimal string.
function cellText(column: (typeof DOCUMENT_COLUMNS)[number], row: DocumentExportRow): string {
  if (column.money) {
    const cents = row[column.key] as number | null;
    return cents === null ? "" : formatCents(cents);
  }
  return String(row[column.key]);
}

// CSV has no concept of multiple sheets, so it carries only the Documents table - Line
// Items are XLSX-only, on their own sheet (see toXlsxSheets).
export function toCsv(rows: DocumentExportRow[]): string {
  const lines = [
    csvRow(DOCUMENT_COLUMNS.map((column) => column.header)),
    ...rows.map((row) => csvRow(DOCUMENT_COLUMNS.map((column) => cellText(column, row)))),
  ];

  return lines.map((line) => `${line}\r\n`).join("");
}
