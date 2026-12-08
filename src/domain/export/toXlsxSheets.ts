import type { Row } from "write-excel-file/node";
import { DOCUMENT_COLUMNS, LINE_ITEM_COLUMNS } from "./buildExportRows";
import type { ExportRows } from "./buildExportRows";

export interface XlsxSheet {
  sheet: string;
  data: Row[];
}

function headerRow(columns: { header: string }[]): Row {
  return columns.map((column) => ({ value: column.header, fontWeight: "bold" }));
}

// Every cell is written as text (type: String), including money, so a spreadsheet
// application can never re-round an exported value as a float. DocumentExportRow and
// LineItemExportRow are both all-string-valued, so this generic indexing is safe even
// though TS can't express "every property is a string" as a structural constraint.
function dataRow(columns: { key: string }[], row: object): Row {
  const values = row as Record<string, string>;
  return columns.map((column) => ({ value: values[column.key], type: String }));
}

export function toXlsxSheets(rows: ExportRows): XlsxSheet[] {
  return [
    {
      sheet: "Documents",
      data: [
        headerRow(DOCUMENT_COLUMNS),
        ...rows.documents.map((row) => dataRow(DOCUMENT_COLUMNS, row)),
      ],
    },
    {
      sheet: "Line Items",
      data: [
        headerRow(LINE_ITEM_COLUMNS),
        ...rows.lineItems.map((row) => dataRow(LINE_ITEM_COLUMNS, row)),
      ],
    },
  ];
}
