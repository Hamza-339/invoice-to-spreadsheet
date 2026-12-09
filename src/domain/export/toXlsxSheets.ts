import type { Row } from "write-excel-file/node";
import { DOCUMENT_COLUMNS, LINE_ITEM_COLUMNS } from "./buildExportRows";
import type { ExportRows } from "./buildExportRows";

export interface XlsxSheet {
  sheet: string;
  data: Row[];
  columns: { width: number }[];
}

function headerRow(columns: { header: string }[]): Row {
  return columns.map((column) => ({ value: column.header, fontWeight: "bold" }));
}

function columnWidths(columns: { width: number }[]): { width: number }[] {
  return columns.map((column) => ({ width: column.width }));
}

// Money columns hold cents (see buildExportRows); this is the final cell write for XLSX,
// so it's the one place that converts cents to a real number, formatted "0.00" so a
// spreadsheet application displays it as money without storing it as text.
function dataRow(columns: { key: string; money?: true }[], row: object): Row {
  const values = row as Record<string, string | number | null>;
  return columns.map((column) => {
    if (column.money) {
      const cents = values[column.key] as number | null;
      return cents === null
        ? { value: "", type: String }
        : { value: cents / 100, type: Number, format: "0.00" };
    }
    return { value: values[column.key] as string, type: String };
  });
}

export function toXlsxSheets(rows: ExportRows): XlsxSheet[] {
  return [
    {
      sheet: "Documents",
      data: [
        headerRow(DOCUMENT_COLUMNS),
        ...rows.documents.map((row) => dataRow(DOCUMENT_COLUMNS, row)),
      ],
      columns: columnWidths(DOCUMENT_COLUMNS),
    },
    {
      sheet: "Line Items",
      data: [
        headerRow(LINE_ITEM_COLUMNS),
        ...rows.lineItems.map((row) => dataRow(LINE_ITEM_COLUMNS, row)),
      ],
      columns: columnWidths(LINE_ITEM_COLUMNS),
    },
  ];
}
