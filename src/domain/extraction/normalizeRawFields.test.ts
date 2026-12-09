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

  // Regression: real Haiku responses have returned a header Field as a bare string (e.g.
  // "vendor": "Northwind Office Supplies") instead of { value: "..." } - previously
  // normalized away to null, discarding a value the model actually reported correctly.
  it("accepts a bare string Field value as uncertain: false, not null", () => {
    const raw = cleanRaw();
    raw.subtotal = "10.00";

    const result = normalizeRawFields(raw);

    expect(result.subtotal).toEqual({ value: "10.00", uncertain: false });
  });

  it("accepts a bare number Field value, stringified, as uncertain: false", () => {
    const raw = cleanRaw();
    raw.total = 199.7;

    const result = normalizeRawFields(raw);

    expect(result.total).toEqual({ value: "199.7", uncertain: false });
  });

  it("accepts a numeric value inside a wrapped Field, stringified", () => {
    const raw = cleanRaw();
    raw.total = { value: 10 };

    const result = normalizeRawFields(raw);

    expect(result.total).toEqual({ value: "10" });
  });

  // Regression: real Haiku responses have also returned the literal text "null" (and
  // similar sentinels) for an absent Field, whether bare or wrapped.
  it.each(["null", "NULL", "none", "n/a", "N/A", ""])(
    'treats the sentinel string "%s" as value: null',
    (sentinel) => {
      const bareRaw = cleanRaw();
      bareRaw.discount = sentinel;
      const wrappedRaw = cleanRaw();
      wrappedRaw.discount = { value: sentinel };

      expect(normalizeRawFields(bareRaw).discount).toEqual({ value: null, uncertain: false });
      expect(normalizeRawFields(wrappedRaw).discount).toEqual({ value: null });
    },
  );

  // Exact shape from the real Haiku bug report: every header Field returned as a bare
  // string, with discount reported as the bare sentinel string "null".
  it("normalizes a response where every Field is a bare string or number, matching the real Haiku shape", () => {
    const raw = {
      vendor: "Northwind Office Supplies",
      invoiceNumber: "INV-2048",
      date: "2026-02-01",
      currency: "USD",
      lineItems: [{ description: "Widget", amount: "10.00" }],
      subtotal: "199.70",
      discount: "null",
      shipping: 5,
      tax: 12.5,
      total: 199.7,
    };

    const result = normalizeRawFields(raw);

    expect(result).toEqual({
      vendor: { value: "Northwind Office Supplies", uncertain: false },
      invoiceNumber: { value: "INV-2048", uncertain: false },
      date: { value: "2026-02-01", uncertain: false },
      currency: { value: "USD", uncertain: false },
      lineItems: [
        {
          description: { value: "Widget", uncertain: false },
          amount: { value: "10.00", uncertain: false },
        },
      ],
      subtotal: { value: "199.70", uncertain: false },
      discount: { value: null, uncertain: false },
      shipping: { value: "5", uncertain: false },
      tax: { value: "12.5", uncertain: false },
      total: { value: "199.7", uncertain: false },
    });
  });

  // A realistic in-between shape: some Fields bare, others still wrapped as { value }.
  it("normalizes a response mixing bare and wrapped Fields", () => {
    const raw = {
      vendor: "Acme Corp",
      invoiceNumber: { value: "INV-1001" },
      date: "2026-01-15",
      currency: { value: "USD", uncertain: true },
      lineItems: [{ description: "Widget", amount: { value: "10.00" } }],
      subtotal: { value: "10.00" },
      discount: "null",
      shipping: 0,
      tax: { value: null },
      total: "10.00",
    };

    const result = normalizeRawFields(raw);

    expect(result).toEqual({
      vendor: { value: "Acme Corp", uncertain: false },
      invoiceNumber: { value: "INV-1001" },
      date: { value: "2026-01-15", uncertain: false },
      currency: { value: "USD", uncertain: true },
      lineItems: [
        {
          description: { value: "Widget", uncertain: false },
          amount: { value: "10.00" },
        },
      ],
      subtotal: { value: "10.00" },
      discount: { value: null, uncertain: false },
      shipping: { value: "0", uncertain: false },
      tax: { value: null },
      total: { value: "10.00", uncertain: false },
    });
  });

  // Regression: a line item's own description/amount can be bare strings too, not just
  // top-level header Fields.
  it("accepts bare string description and amount within a line item", () => {
    const raw = cleanRaw();
    raw.lineItems = [{ description: "Gadget", amount: "5.50" }];

    const result = normalizeRawFields(raw);

    expect(result.lineItems).toEqual([
      {
        description: { value: "Gadget", uncertain: false },
        amount: { value: "5.50", uncertain: false },
      },
    ]);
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
