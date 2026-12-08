import { formatCents } from "./formatCents";
import { parseMoney } from "../reconciliation/parseMoney";
import type { BatchDocument } from "../batch/types";
import type { Status } from "../reconciliation/types";

export interface DocumentExportRow {
  document: string;
  status: Status;
  vendor: string;
  date: string;
  subtotal: string;
  discount: string;
  shipping: string;
  tax: string;
  total: string;
  flags: string;
}

export interface LineItemExportRow {
  document: string;
  description: string;
  amount: string;
}

export interface ExportRows {
  documents: DocumentExportRow[];
  lineItems: LineItemExportRow[];
}

// Single source of truth for each sheet's column headers and order, shared by toCsv.ts and
// toXlsxSheets.ts so the two serializers can never drift apart.
export const DOCUMENT_COLUMNS: { header: string; key: keyof DocumentExportRow }[] = [
  { header: "Document", key: "document" },
  { header: "Status", key: "status" },
  { header: "Vendor", key: "vendor" },
  { header: "Date", key: "date" },
  { header: "Subtotal", key: "subtotal" },
  { header: "Discount", key: "discount" },
  { header: "Shipping", key: "shipping" },
  { header: "Tax", key: "tax" },
  { header: "Total", key: "total" },
  { header: "Flags", key: "flags" },
];

export const LINE_ITEM_COLUMNS: { header: string; key: keyof LineItemExportRow }[] = [
  { header: "Document", key: "document" },
  { header: "Description", key: "description" },
  { header: "Amount", key: "amount" },
];

// Re-parses a money string through the one shared parser (same as reconciliation) and
// formats it back with exact integer arithmetic, so the export is never a float away from
// what the Document actually says - and currency symbols/separators export cleanly too.
function exportMoney(value: string | null): string {
  if (value === null) return "";
  const cents = parseMoney(value);
  return cents === null ? "" : formatCents(cents);
}

export function buildExportRows(batch: BatchDocument[]): ExportRows {
  const documents: DocumentExportRow[] = [];
  const lineItems: LineItemExportRow[] = [];

  for (const doc of batch) {
    // Failed Documents are excluded from Export by default (GLOSSARY). Processing has no
    // Fields yet. Checking status explicitly - not just `fields === null` - keeps the
    // exclusion driven by the domain rule rather than an incidental data invariant, and
    // narrows doc.status to "Ok" | "Flagged" below without a cast.
    if (doc.status === "Failed" || doc.status === "Processing" || doc.fields === null) continue;

    documents.push({
      document: doc.name,
      status: doc.status,
      vendor: doc.fields.vendor.value ?? "",
      date: doc.fields.date.value ?? "",
      subtotal: exportMoney(doc.fields.subtotal.value),
      discount: exportMoney(doc.fields.discount.value),
      shipping: exportMoney(doc.fields.shipping.value),
      tax: exportMoney(doc.fields.tax.value),
      total: exportMoney(doc.fields.total.value),
      flags: doc.flags.map((flag) => flag.message).join(" "),
    });

    for (const item of doc.fields.lineItems) {
      lineItems.push({
        document: doc.name,
        description: item.description.value ?? "",
        amount: exportMoney(item.amount.value),
      });
    }
  }

  return { documents, lineItems };
}
