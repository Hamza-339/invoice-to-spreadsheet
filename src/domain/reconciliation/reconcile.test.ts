import { describe, expect, it } from "vitest";
import { reconcileAndFlag } from "./reconcile";
import type { RawFields } from "./types";

function textField(value: string | null, uncertain?: boolean) {
  return { value, uncertain };
}

function cleanFields(): RawFields {
  return {
    vendor: textField("Acme Corp"),
    invoiceNumber: textField("INV-1001"),
    date: textField("2026-01-15"),
    currency: textField("USD"),
    lineItems: [
      { description: textField("Widget"), amount: textField("10.00") },
      { description: textField("Gadget"), amount: textField("5.50") },
    ],
    subtotal: textField("15.50"),
    discount: textField(null),
    shipping: textField("2.00"),
    tax: textField("1.00"),
    total: textField("18.50"),
  };
}

describe("reconcileAndFlag", () => {
  it("resolves a clean reconciling Document to Ok with no flags", () => {
    const result = reconcileAndFlag(cleanFields());

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals).toEqual({ lineItemsSubtotal: 1550, total: 1850 });
  });

  it("tolerates a declared total off by exactly one cent", () => {
    const fields = cleanFields();
    fields.total = textField("18.51");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
  });

  it("flags a reconciliation mismatch when the declared total is off by two cents", () => {
    const fields = cleanFields();
    fields.total = textField("18.52");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "total",
        reason: "total_mismatch",
        message: "Total does not match subtotal plus tax.",
      },
    ]);
  });

  it("tolerates a line-items-to-subtotal rounding difference within one cent", () => {
    const fields = cleanFields();
    fields.subtotal = textField("15.51");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
  });

  it("sums 0.10 and 0.20 to exactly 30 cents with no floating-point error", () => {
    const fields = cleanFields();
    fields.lineItems = [
      { description: textField("A"), amount: textField("0.10") },
      { description: textField("B"), amount: textField("0.20") },
    ];
    fields.subtotal = textField("0.30");
    fields.discount = textField(null);
    fields.shipping = textField(null);
    fields.tax = textField(null);
    fields.total = textField("0.30");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals).toEqual({ lineItemsSubtotal: 30, total: 30 });
  });

  it("treats a missing tax field as zero without flagging it", () => {
    const fields = cleanFields();
    fields.tax = textField(null);
    fields.total = textField("17.50");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals.total).toBe(1750);
  });

  it("treats missing discount and shipping fields as zero without flagging them", () => {
    const fields = cleanFields();
    fields.discount = textField(null);
    fields.shipping = textField(null);
    fields.subtotal = textField("15.50");
    fields.total = textField("16.50");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals.total).toBe(1650);
  });

  it("flags only the subtotal when line items don't match the printed subtotal, checking the total against the printed subtotal", () => {
    const fields = cleanFields();
    fields.subtotal = textField("20.00");
    fields.discount = textField(null);
    fields.shipping = textField("2.00");
    fields.tax = textField("1.00");
    fields.total = textField("23.00");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "subtotal",
        reason: "subtotal_mismatch",
        message: "Line items do not add up to the printed subtotal.",
      },
    ]);
    expect(result.totals.total).toBe(2300);
  });

  it("normalizes a discount returned as a negative number to a positive deduction", () => {
    const fields = cleanFields();
    fields.subtotal = textField("15.50");
    fields.discount = textField("-3.00");
    fields.shipping = textField("2.00");
    fields.tax = textField("1.00");
    fields.total = textField("15.50");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals.total).toBe(1550);
  });

  it("parses money values written with currency symbols", () => {
    const fields = cleanFields();
    fields.subtotal = textField("£15.50");
    fields.shipping = textField("$2.00");
    fields.tax = textField("Rs 1.00");
    fields.total = textField("€18.50");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals).toEqual({ lineItemsSubtotal: 1550, total: 1850 });
  });

  it("parses money values written with thousands separators", () => {
    const fields = cleanFields();
    fields.lineItems = [{ description: textField("Bulk item"), amount: textField("1,000.00") }];
    fields.subtotal = textField("1,000.00");
    fields.discount = textField(null);
    fields.shipping = textField(null);
    fields.tax = textField(null);
    fields.total = textField("1,000.00");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals).toEqual({ lineItemsSubtotal: 100000, total: 100000 });
  });

  it("parses a line item amount with the Rs currency symbol and a thousands separator (regression)", () => {
    const fields = cleanFields();
    fields.lineItems = [{ description: textField("Cappuccino"), amount: textField("Rs 1,300.00") }];
    fields.subtotal = textField("Rs 1,300.00");
    fields.discount = textField(null);
    fields.shipping = textField(null);
    fields.tax = textField(null);
    fields.total = textField("Rs 1,300.00");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals).toEqual({ lineItemsSubtotal: 130000, total: 130000 });
  });

  it("parses European-formatted money the same way for a line item amount and the total", () => {
    const fields = cleanFields();
    fields.lineItems = [{ description: textField("Espresso"), amount: textField("€1.234,56") }];
    fields.subtotal = textField("€1.234,56");
    fields.discount = textField(null);
    fields.shipping = textField(null);
    fields.tax = textField(null);
    fields.total = textField("€1.234,56");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
    expect(result.totals).toEqual({ lineItemsSubtotal: 123456, total: 123456 });
  });

  it("flags a null required field", () => {
    const fields = cleanFields();
    fields.vendor = textField(null);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "vendor",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ]);
  });

  it("flags a model-uncertain field", () => {
    const fields = cleanFields();
    fields.date = textField("2026-01-15", true);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "date",
        reason: "model_uncertain",
        message: "The model wasn't confident about this value.",
      },
    ]);
  });

  it("flags a value that fails to parse, without a follow-on reconciliation mismatch", () => {
    const fields = cleanFields();
    fields.subtotal = textField("not-a-number");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "subtotal",
        reason: "parse_failure",
        message: "This value could not be read as a number.",
      },
    ]);
  });

  it("flags a negative total with a clear reason", () => {
    const fields = cleanFields();
    fields.discount = textField("23.00");
    fields.total = textField("-4.50");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      { field: "total", reason: "negative_total", message: "Total is negative." },
    ]);
  });

  it("does not flag a missing Invoice Number - many receipts have none", () => {
    const fields = cleanFields();
    fields.invoiceNumber = textField(null);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
  });

  it("flags a model-uncertain Invoice Number", () => {
    const fields = cleanFields();
    fields.invoiceNumber = textField("INV-1001", true);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "invoiceNumber",
        reason: "model_uncertain",
        message: "The model wasn't confident about this value.",
      },
    ]);
  });

  it("accepts a Currency symbol the same way parseMoney strips it, without flagging", () => {
    const fields = cleanFields();
    fields.currency = textField("€");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
  });

  it("accepts a Currency already reported as an ISO code, case-insensitively", () => {
    const fields = cleanFields();
    fields.currency = textField("gbp");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
  });

  it("flags a Currency neither a known symbol nor a recognizable ISO code", () => {
    const fields = cleanFields();
    fields.currency = textField("Dollars");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "currency",
        reason: "unrecognized_currency",
        message: "This currency could not be recognized.",
      },
    ]);
  });

  it("flags a null required Currency", () => {
    const fields = cleanFields();
    fields.currency = textField(null);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "currency",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ]);
  });

  // Regression: a real Haiku response omitted the "currency" key entirely (not value: null,
  // the whole Field was absent from the tool input), crashing parseCurrency via
  // checkCurrencyField with "Cannot read properties of undefined (reading 'trim')".
  it("flags an entirely absent Currency key as missing, without throwing", () => {
    const fields = cleanFields();
    delete (fields as Partial<RawFields>).currency;

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "currency",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ]);
  });

  // Regression: same failure mode as currency, on the invoiceNumber path.
  it("does not flag an entirely absent Invoice Number key, without throwing", () => {
    const fields = cleanFields();
    delete (fields as Partial<RawFields>).invoiceNumber;

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Ok");
    expect(result.flags).toEqual([]);
  });

  it("flags a null required line item description", () => {
    const fields = cleanFields();
    fields.lineItems[0].description = textField(null);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      {
        field: "lineItems[0].description",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ]);
  });
});
