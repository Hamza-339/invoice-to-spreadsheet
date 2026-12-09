import { describe, expect, it } from "vitest";
import { buildExportRows } from "./buildExportRows";
import type { BatchDocument } from "../batch/types";
import type { RawFields } from "../reconciliation/types";

function textField(value: string | null) {
  return { value };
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

function okDocument(overrides: Partial<BatchDocument> = {}): BatchDocument {
  return {
    id: "a",
    name: "invoice.pdf",
    status: "Ok",
    fields: cleanFields(),
    flags: [],
    error: null,
    ...overrides,
  };
}

describe("buildExportRows", () => {
  it("builds one Document row and one Line Item row per line item for an Ok Document", () => {
    const result = buildExportRows([okDocument()]);

    expect(result.documents).toEqual([
      {
        document: "invoice.pdf",
        status: "Ok",
        vendor: "Acme Corp",
        invoiceNumber: "INV-1001",
        date: "2026-01-15",
        currency: "USD",
        subtotal: 1550,
        discount: null,
        shipping: 200,
        tax: 100,
        total: 1850,
        flags: "",
      },
    ]);
    expect(result.lineItems).toEqual([
      { document: "invoice.pdf", description: "Widget", amount: 1000 },
      { document: "invoice.pdf", description: "Gadget", amount: 550 },
    ]);
  });

  it("excludes a Failed Document from the export", () => {
    const failed: BatchDocument = {
      id: "b",
      name: "blurry.png",
      status: "Failed",
      fields: null,
      flags: [],
      error: "Could not read this Document (unreadable, wrong file type, or not an invoice).",
    };

    const result = buildExportRows([okDocument(), failed]);

    expect(result.documents).toHaveLength(1);
    expect(result.documents[0].document).toBe("invoice.pdf");
  });

  it("excludes a Processing Document from the export", () => {
    const processing: BatchDocument = {
      id: "c",
      name: "uploading.png",
      status: "Processing",
      fields: null,
      flags: [],
      error: null,
    };

    const result = buildExportRows([okDocument(), processing]);

    expect(result.documents).toHaveLength(1);
    expect(result.lineItems.every((row) => row.document !== "uploading.png")).toBe(true);
  });

  it("joins Flag messages into a single column for a Flagged Document", () => {
    const flagged = okDocument({
      status: "Flagged",
      flags: [
        {
          field: "total",
          reason: "total_mismatch",
          message: "Total does not match subtotal plus tax.",
        },
      ],
    });

    const result = buildExportRows([flagged]);

    expect(result.documents[0].status).toBe("Flagged");
    expect(result.documents[0].flags).toBe("Total does not match subtotal plus tax.");
  });

  it("joins multiple Flag messages with a space, one after another", () => {
    const flagged = okDocument({
      status: "Flagged",
      flags: [
        {
          field: "vendor",
          reason: "model_uncertain",
          message: "The model wasn't confident about this value.",
        },
        { field: "total", reason: "negative_total", message: "Total is negative." },
      ],
    });

    const result = buildExportRows([flagged]);

    expect(result.documents[0].flags).toBe(
      "The model wasn't confident about this value. Total is negative.",
    );
  });

  it("re-parses money through the shared parser so currency symbols and separators export cleanly", () => {
    const fields = cleanFields();
    fields.subtotal = textField("Rs 1,300.00");
    fields.total = textField("Rs 1,300.00");
    fields.lineItems = [{ description: textField("Cappuccino"), amount: textField("Rs 1,300.00") }];

    const result = buildExportRows([okDocument({ fields })]);

    expect(result.documents[0].subtotal).toBe(130000);
    expect(result.documents[0].total).toBe(130000);
    expect(result.lineItems[0].amount).toBe(130000);
  });

  it("exports a model-signed negative discount as a positive deduction", () => {
    const fields = cleanFields();
    fields.discount = textField("-5.00");

    const result = buildExportRows([okDocument({ fields })]);

    expect(result.documents[0].discount).toBe(500);
  });

  it("exports a Currency symbol as its ISO code, the same as a Currency already reported as one", () => {
    const symbolFields = cleanFields();
    symbolFields.currency = textField("€");
    const codeFields = cleanFields();
    codeFields.currency = textField("eur");

    const result = buildExportRows([
      okDocument({ id: "a", fields: symbolFields }),
      okDocument({ id: "b", fields: codeFields }),
    ]);

    expect(result.documents[0].currency).toBe("EUR");
    expect(result.documents[1].currency).toBe("EUR");
  });

  it("exports an unrecognized Currency as blank rather than the raw value", () => {
    const fields = cleanFields();
    fields.currency = textField("Dollars");

    const result = buildExportRows([okDocument({ fields })]);

    expect(result.documents[0].currency).toBe("");
  });

  it("exports a missing Invoice Number as blank", () => {
    const fields = cleanFields();
    fields.invoiceNumber = textField(null);

    const result = buildExportRows([okDocument({ fields })]);

    expect(result.documents[0].invoiceNumber).toBe("");
  });

  // Regression: a real Haiku response omitted the "currency" and "invoiceNumber" keys
  // entirely (not value: null, the whole Field absent), which would crash buildExportRows
  // reading `.value` off an undefined Field.
  it("exports blank for entirely absent Invoice Number and Currency keys, without throwing", () => {
    const fields = cleanFields();
    delete (fields as Partial<RawFields>).invoiceNumber;
    delete (fields as Partial<RawFields>).currency;

    const result = buildExportRows([okDocument({ fields })]);

    expect(result.documents[0].invoiceNumber).toBe("");
    expect(result.documents[0].currency).toBe("");
  });
});
