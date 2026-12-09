import { parseMoney } from "../reconciliation/parseMoney";
import { parseCurrency } from "../reconciliation/parseCurrency";
import type { BatchDocument } from "../batch/types";
import type { Status } from "../reconciliation/types";

// Money fields hold integer minor units (cents), never a formatted string or float - each
// serializer (toCsv, toXlsxSheets) converts from cents at its own final cell write, so
// neither can introduce float rounding and each can pick its own cell representation
// (text for CSV, a real number for XLSX).
export interface DocumentExportRow {
  document: string;
  status: Status;
  vendor: string;
  invoiceNumber: string;
  date: string;
  currency: string;
  subtotal: number | null;
  discount: number | null;
  shipping: number | null;
  tax: number | null;
  total: number | null;
  flags: string;
}

export interface LineItemExportRow {
  document: string;
  description: string;
  amount: number | null;
}

export interface ExportRows {
  documents: DocumentExportRow[];
  lineItems: LineItemExportRow[];
}

// Single source of truth for each sheet's column headers and order, shared by toCsv.ts and
// toXlsxSheets.ts so the two serializers can never drift apart. `money: true` marks the
// columns whose row value is cents, so each serializer knows which cells to convert.
// `width` is a sensible XLSX column width (in characters) sized to its typical content -
// CSV has no notion of column width, so it ignores this field.
export const DOCUMENT_COLUMNS: {
  header: string;
  key: keyof DocumentExportRow;
  money?: true;
  width: number;
}[] = [
  { header: "Document", key: "document", width: 28 },
  { header: "Status", key: "status", width: 10 },
  { header: "Vendor", key: "vendor", width: 22 },
  { header: "Invoice Number", key: "invoiceNumber", width: 18 },
  { header: "Date", key: "date", width: 12 },
  { header: "Currency", key: "currency", width: 10 },
  { header: "Subtotal", key: "subtotal", money: true, width: 12 },
  { header: "Discount", key: "discount", money: true, width: 12 },
  { header: "Shipping", key: "shipping", money: true, width: 12 },
  { header: "Tax", key: "tax", money: true, width: 10 },
  { header: "Total", key: "total", money: true, width: 12 },
  { header: "Flags", key: "flags", width: 40 },
];

export const LINE_ITEM_COLUMNS: {
  header: string;
  key: keyof LineItemExportRow;
  money?: true;
  width: number;
}[] = [
  { header: "Document", key: "document", width: 28 },
  { header: "Description", key: "description", width: 30 },
  { header: "Amount", key: "amount", money: true, width: 12 },
];

// Re-parses a money string through the one shared parser (same as reconciliation) into
// cents, so the export is never a float away from what the Document actually says - and
// currency symbols/separators export cleanly too. Formatting happens later, per serializer.
function exportMoney(value: string | null): number | null {
  if (value === null) return null;
  return parseMoney(value);
}

// The model sometimes prints discount as a negative number (the reduction already signed).
// GLOSSARY.md defines reconciliation as "subtotal minus discount plus shipping plus tax
// equals total", which only holds if discount is a positive magnitude - the same
// normalization reconcile.ts already applies to its own arithmetic.
function exportDiscount(value: string | null): number | null {
  const cents = exportMoney(value);
  return cents === null ? null : Math.abs(cents);
}

// Reuses the one shared currency parser (same as reconciliation's currency check) so the
// export never shows a raw symbol reconcile.ts has already normalized to an ISO code, and a
// currency reconcile.ts has already flagged as unrecognized exports blank rather than raw.
// Accepts undefined too - parseCurrency never throws on it - since a model response that
// omits the Field's key entirely still needs to export as blank, not crash.
function exportCurrency(value: string | null | undefined): string {
  return parseCurrency(value) ?? "";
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
      invoiceNumber: doc.fields.invoiceNumber?.value ?? "",
      date: doc.fields.date.value ?? "",
      currency: exportCurrency(doc.fields.currency?.value),
      subtotal: exportMoney(doc.fields.subtotal.value),
      discount: exportDiscount(doc.fields.discount.value),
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
