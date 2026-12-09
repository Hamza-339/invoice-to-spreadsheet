import { describe, expect, it } from "vitest";
import { normalizeRawFields } from "./normalizeRawFields";

function cleanRaw(): Record<string, unknown> {
  return {
    vendor: { value: "Acme Corp" },
    invoiceNumber: { value: "INV-1001" },
    date: { value: "2026-01-15" },
    currency: { value: "USD" },
    lineItems: [{ description: { value: "Widget" }, amount: { value: "10.00" } }],
    subtotal: { value: "10.00" },
    discount: { value: null },
    shipping: { value: null },
    tax: { value: null },
    total: { value: "10.00" },
  };
}

const TEXT_FIELD_KEYS = [
  "vendor",
  "invoiceNumber",
  "date",
  "currency",
  "subtotal",
  "discount",
  "shipping",
  "tax",
  "total",
] as const;

describe("normalizeRawFields", () => {
  it("passes a well-formed response through unchanged", () => {
    const result = normalizeRawFields(cleanRaw());

    expect(result).toEqual({
      vendor: { value: "Acme Corp" },
      invoiceNumber: { value: "INV-1001" },
      date: { value: "2026-01-15" },
      currency: { value: "USD" },
      lineItems: [{ description: { value: "Widget" }, amount: { value: "10.00" } }],
      subtotal: { value: "10.00" },
      discount: { value: null },
      shipping: { value: null },
      tax: { value: null },
      total: { value: "10.00" },
    });
  });

  it("preserves uncertain: true", () => {
    const raw = cleanRaw();
    raw.vendor = { value: "Acme Corp", uncertain: true };

    const result = normalizeRawFields(raw);

    expect(result.vendor).toEqual({ value: "Acme Corp", uncertain: true });
  });

  // Regression: real Haiku responses omitted whole Field keys (not value: null) for
  // currency, invoiceNumber, and - per the second crash - any money field, crashing
  // downstream parsers that assumed the key was always present. One test per key.
  for (const key of TEXT_FIELD_KEYS) {
    it(`treats an entirely absent "${key}" key as value: null, uncertain: false`, () => {
      const raw = cleanRaw();
      delete raw[key];

      const result = normalizeRawFields(raw);

      expect(result[key as keyof typeof result]).toEqual({ value: null, uncertain: false });
    });
  }

  it("treats an entirely absent lineItems key as an empty array", () => {
    const raw = cleanRaw();
    delete raw.lineItems;

    const result = normalizeRawFields(raw);

    expect(result.lineItems).toEqual([]);
  });

  it("treats a malformed (non-array) lineItems key as an empty array", () => {
    const raw = cleanRaw();
    raw.lineItems = null;

    const result = normalizeRawFields(raw);

    expect(result.lineItems).toEqual([]);
  });

  it("normalizes a line item whose description and amount keys are entirely absent", () => {
    const raw = cleanRaw();
    raw.lineItems = [{}];

    const result = normalizeRawFields(raw);

    expect(result.lineItems).toEqual([
      { description: { value: null, uncertain: false }, amount: { value: null, uncertain: false } },
    ]);
  });

  it("treats a malformed (non-object) Field as value: null, uncertain: false", () => {
    const raw = cleanRaw();
    raw.subtotal = "10.00"; // model sent a bare string instead of { value }

    const result = normalizeRawFields(raw);

    expect(result.subtotal).toEqual({ value: null, uncertain: false });
  });

  it("treats a Field whose value is the wrong type as value: null", () => {
    const raw = cleanRaw();
    raw.total = { value: 10 }; // model sent a number instead of a string

    const result = normalizeRawFields(raw);

    expect(result.total).toEqual({ value: null });
  });

  // Regression: discount, shipping, tax, and invoiceNumber are domain-optional - all four
  // absent at once (the worst realistic case) must still normalize cleanly.
  it("normalizes a response with every optional key (discount, shipping, tax, invoiceNumber) entirely absent", () => {
    const raw = cleanRaw();
    delete raw.discount;
    delete raw.shipping;
    delete raw.tax;
    delete raw.invoiceNumber;

    const result = normalizeRawFields(raw);

    expect(result.discount).toEqual({ value: null, uncertain: false });
    expect(result.shipping).toEqual({ value: null, uncertain: false });
    expect(result.tax).toEqual({ value: null, uncertain: false });
    expect(result.invoiceNumber).toEqual({ value: null, uncertain: false });
  });

  it("normalizes a completely empty response without throwing", () => {
    expect(() => normalizeRawFields({})).not.toThrow();
    expect(normalizeRawFields({})).toEqual({
      vendor: { value: null, uncertain: false },
      invoiceNumber: { value: null, uncertain: false },
      date: { value: null, uncertain: false },
      currency: { value: null, uncertain: false },
      lineItems: [],
      subtotal: { value: null, uncertain: false },
      discount: { value: null, uncertain: false },
      shipping: { value: null, uncertain: false },
      tax: { value: null, uncertain: false },
      total: { value: null, uncertain: false },
    });
  });
});
