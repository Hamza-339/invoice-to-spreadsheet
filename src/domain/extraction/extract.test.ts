import { describe, expect, it } from "vitest";
import { extractDocument, ModelCallError } from "./extract";
import type { ModelClient } from "./types";
import type { RawFields } from "../reconciliation/types";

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

function fakeModelClient(result: RawFields | null): ModelClient {
  return {
    extractFields: async () => result,
  };
}

const input = { data: new ArrayBuffer(0), mimeType: "image/png" };

describe("extractDocument", () => {
  it("resolves a clean reconciling Document to Ok with no flags", async () => {
    const outcome = await extractDocument(fakeModelClient(cleanFields()), input);

    expect(outcome.status).toBe("Ok");
    expect(outcome.flags).toEqual([]);
    expect(outcome.fields).toEqual(cleanFields());
  });

  it("resolves a Document the model can't read to Failed with no flags", async () => {
    const outcome = await extractDocument(fakeModelClient(null), input);

    expect(outcome.status).toBe("Failed");
    expect(outcome.fields).toBeNull();
    expect(outcome.flags).toEqual([]);
  });

  it("flags a Document with a missing required Field and resolves to Flagged", async () => {
    const fields = cleanFields();
    fields.vendor = textField(null);

    const outcome = await extractDocument(fakeModelClient(fields), input);

    expect(outcome.status).toBe("Flagged");
    expect(outcome.flags).toEqual([
      {
        field: "vendor",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ]);
    expect(outcome.fields).toEqual(fields);
  });

  // Regression: real Haiku responses have omitted a Field's key entirely (not value: null,
  // the whole object absent) - for currency/invoiceNumber, and per a second crash, for a
  // money Field too (parseMoney received undefined inside parseMoneyField). One test per
  // top-level key, simulating the model dropping just that key from its tool-call response.
  const TOP_LEVEL_KEYS = [
    "vendor",
    "invoiceNumber",
    "date",
    "currency",
    "lineItems",
    "subtotal",
    "discount",
    "shipping",
    "tax",
    "total",
  ] as const;

  for (const key of TOP_LEVEL_KEYS) {
    it(`resolves without throwing when the model omits the "${key}" key entirely`, async () => {
      const fields = cleanFields();
      delete (fields as Partial<RawFields>)[key];

      await expect(extractDocument(fakeModelClient(fields), input)).resolves.toBeDefined();
    });
  }

  // Discount, shipping, tax, and invoiceNumber are domain-optional (ADR 0003, GLOSSARY) - all
  // four missing at once, the worst realistic case, must still resolve to Ok, not throw.
  it("resolves to Ok when every optional key (discount, shipping, tax, invoiceNumber) is entirely absent", async () => {
    const fields = cleanFields();
    // With discount/shipping/tax defaulted to 0 (never flagged, per ADR 0003), the total
    // must match the line items sum alone for this Document to stay clean.
    fields.total = textField("15.50");
    delete (fields as Partial<RawFields>).discount;
    delete (fields as Partial<RawFields>).shipping;
    delete (fields as Partial<RawFields>).tax;
    delete (fields as Partial<RawFields>).invoiceNumber;

    const outcome = await extractDocument(fakeModelClient(fields), input);

    expect(outcome.status).toBe("Ok");
    expect(outcome.flags).toEqual([]);
  });

  it("wraps a thrown model error in ModelCallError, preserving the original as its cause", async () => {
    const originalError = new Error("Anthropic API rejected the request");
    const modelClient: ModelClient = {
      extractFields: async () => {
        throw originalError;
      },
    };

    await expect(extractDocument(modelClient, input)).rejects.toThrow(ModelCallError);

    try {
      await extractDocument(modelClient, input);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ModelCallError);
      expect((error as ModelCallError).cause).toBe(originalError);
    }
  });
});
