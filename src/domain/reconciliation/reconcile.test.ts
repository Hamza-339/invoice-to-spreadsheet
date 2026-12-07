import { describe, expect, it } from "vitest";
import { reconcileAndFlag } from "./reconcile";
import type { RawFields } from "./types";

function textField(value: string | null, uncertain?: boolean) {
  return { value, uncertain };
}

function cleanFields(): RawFields {
  return {
    vendor: textField("Acme Corp"),
    date: textField("2026-01-15"),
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
      { field: "total", reason: "reconciliation_mismatch", message: "reconciliation mismatch" },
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

  it("flags a null required field", () => {
    const fields = cleanFields();
    fields.vendor = textField(null);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      { field: "vendor", reason: "required_field_missing", message: "required field missing" },
    ]);
  });

  it("flags a model-uncertain field", () => {
    const fields = cleanFields();
    fields.date = textField("2026-01-15", true);

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      { field: "date", reason: "model_uncertain", message: "model uncertain" },
    ]);
  });

  it("flags a value that fails to parse, without a follow-on reconciliation mismatch", () => {
    const fields = cleanFields();
    fields.subtotal = textField("not-a-number");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      { field: "subtotal", reason: "parse_failure", message: "failed to parse" },
    ]);
  });

  it("flags a negative total with a clear reason", () => {
    const fields = cleanFields();
    fields.discount = textField("23.00");
    fields.total = textField("-4.50");

    const result = reconcileAndFlag(fields);

    expect(result.status).toBe("Flagged");
    expect(result.flags).toEqual([
      { field: "total", reason: "negative_total", message: "negative total" },
    ]);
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
        message: "required field missing",
      },
    ]);
  });
});
