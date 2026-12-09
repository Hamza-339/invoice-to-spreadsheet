import type { RawFields, RawLineItem, RawTextField } from "../reconciliation/types";

// Every expected RawFields key, normalized once at the model boundary (see extract.ts) so
// every downstream consumer - reconciliation, export, the Review table - can trust RawFields
// actually has the shape its type claims. A real Haiku response has been seen omitting a
// Field's key entirely (not value: null, the whole object absent) for both money Fields and
// text Fields; rather than guard every call site against that, this is the one place that
// turns "missing or malformed" into a well-formed { value: null, uncertain: false }.
function normalizeTextField(raw: unknown): RawTextField<string> {
  if (typeof raw !== "object" || raw === null) {
    return { value: null, uncertain: false };
  }

  const record = raw as Record<string, unknown>;
  const value = typeof record.value === "string" ? record.value : null;
  const uncertain = typeof record.uncertain === "boolean" ? record.uncertain : undefined;
  return { value, uncertain };
}

function normalizeLineItem(raw: unknown): RawLineItem {
  const record = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    description: normalizeTextField(record.description),
    amount: normalizeTextField(record.amount),
  };
}

function normalizeLineItems(raw: unknown): RawLineItem[] {
  return Array.isArray(raw) ? raw.map(normalizeLineItem) : [];
}

export function normalizeRawFields(raw: unknown): RawFields {
  const record = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};

  return {
    vendor: normalizeTextField(record.vendor),
    invoiceNumber: normalizeTextField(record.invoiceNumber),
    date: normalizeTextField(record.date),
    currency: normalizeTextField(record.currency),
    lineItems: normalizeLineItems(record.lineItems),
    subtotal: normalizeTextField(record.subtotal),
    discount: normalizeTextField(record.discount),
    shipping: normalizeTextField(record.shipping),
    tax: normalizeTextField(record.tax),
    total: normalizeTextField(record.total),
  };
}
