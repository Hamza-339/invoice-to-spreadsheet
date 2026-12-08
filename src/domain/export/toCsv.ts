import { DOCUMENT_COLUMNS } from "./buildExportRows";
import type { DocumentExportRow } from "./buildExportRows";

function csvField(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function csvRow(values: string[]): string {
  return values.map(csvField).join(",");
}

// CSV has no concept of multiple sheets, so it carries only the Documents table - Line
// Items are XLSX-only, on their own sheet (see toXlsxSheets).
export function toCsv(rows: DocumentExportRow[]): string {
  const lines = [
    csvRow(DOCUMENT_COLUMNS.map((column) => column.header)),
    ...rows.map((row) => csvRow(DOCUMENT_COLUMNS.map((column) => row[column.key]))),
  ];

  return lines.map((line) => `${line}\r\n`).join("");
}
