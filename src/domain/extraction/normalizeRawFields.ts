import type { RawFields, RawLineItem, RawTextField } from "../reconciliation/types";

// Sentinel strings a real Haiku response has used in place of a genuine null (bare or
// inside a { value } wrapper) - matched case-insensitively, trimmed.
const NULL_LIKE_STRINGS = new Set(["null", "none", "n/a", ""]);

// A Field's value, accepting a bare string/number in addition to a genuine string - a real
// Haiku response has returned a money/text value as a plain JS number (stringified here) as
// often as a string. Resolves a sentinel string (see NULL_LIKE_STRINGS) to a true null too,
// rather than keeping it as a literal "null" that would otherwise parse as real text.
function normalizeStringValue(raw: unknown): string | null {
  if (typeof raw === "number") return String(raw);
  if (typeof raw !== "string") return null;
  return NULL_LIKE_STRINGS.has(raw.trim().toLowerCase()) ? null : raw;
}

// Every expected RawFields key, normalized once at the model boundary (see extract.ts) so
// every downstream consumer - reconciliation, export, the Review table - can trust RawFields
// actually has the shape its type claims. A real Haiku response has been seen omitting a
// Field's key entirely (not value: null, the whole object absent), and - separately -
// reporting a Field as a bare string/number instead of { value: ... } at all; rather than
// guard every call site against either, this is the one place that turns "missing,
// malformed, or bare" into a well-formed { value, uncertain }.
function normalizeTextField(raw: unknown): RawTextField<string> {
  if (typeof raw === "string" || typeof raw === "number") {
    return { value: normalizeStringValue(raw), uncertain: false };
  }

  if (typeof raw !== "object" || raw === null) {
    return { value: null, uncertain: false };
  }

  const record = raw as Record<string, unknown>;
  const value = normalizeStringValue(record.value);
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
