import { describe, expect, it } from "vitest";
import {
  acceptField,
  addDocuments,
  countFlagged,
  editField,
  isAcceptable,
  resolveDocument,
  retryDocument,
} from "./batchStore";
import { MAX_BATCH_DOCUMENTS } from "./limits";
import type { BatchDocument } from "./types";
import type { RawFields } from "../reconciliation/types";

function file(overrides: Partial<{ name: string; type: string; size: number }> = {}) {
  return { name: "invoice.png", type: "image/png", size: 1024, ...overrides };
}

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

function flaggedDocument(fields: RawFields, overrides: Partial<BatchDocument> = {}): BatchDocument[] {
  return [
    {
      id: "a",
      name: "a.png",
      status: "Flagged",
      fields,
      flags: [],
      error: null,
      ...overrides,
    },
  ];
}

describe("addDocuments", () => {
  it("adds an accepted file to the Batch as a Processing Document", () => {
    const { batch } = addDocuments([], [file({ name: "invoice.png" })]);

    expect(batch).toEqual([
      {
        id: expect.any(String),
        name: "invoice.png",
        status: "Processing",
        fields: null,
        flags: [],
        error: null,
      },
    ]);
  });

  it("rejects an invalid file instead of adding it to the Batch", () => {
    const { batch, rejections } = addDocuments([], [file({ type: "text/plain" })]);

    expect(batch).toEqual([]);
    expect(rejections).toEqual([
      { name: "invoice.png", error: "Unsupported file type. Only PDF, JPG, and PNG are supported." },
    ]);
  });

  it("returns the accepted id paired with its original file", () => {
    const originalFile = file({ name: "receipt.jpg", type: "image/jpeg" });
    const { accepted } = addDocuments([], [originalFile]);

    expect(accepted).toEqual([{ id: expect.any(String), file: originalFile }]);
  });

  it("enforces the Batch count limit cumulatively within a single call", () => {
    const existing = Array.from({ length: MAX_BATCH_DOCUMENTS - 1 }, (_, i) => ({
      id: `existing-${i}`,
      name: `existing-${i}.png`,
      status: "Processing" as const,
      fields: null,
      flags: [],
      error: null,
    }));
    const incoming = [file({ name: "one.png" }), file({ name: "two.png" })];

    const { batch, accepted, rejections } = addDocuments(existing, incoming);

    expect(batch).toHaveLength(MAX_BATCH_DOCUMENTS);
    expect(accepted).toEqual([{ id: expect.any(String), file: incoming[0] }]);
    expect(rejections).toEqual([
      { name: "two.png", error: `Batch is full. Up to ${MAX_BATCH_DOCUMENTS} Documents are allowed.` },
    ]);
  });
});

describe("resolveDocument", () => {
  function processingDoc(id: string) {
    return { id, name: `${id}.png`, status: "Processing" as const, fields: null, flags: [], error: null };
  }

  it("flips the matching Document's Status to the resolved outcome", () => {
    const batch = [processingDoc("a")];

    const result = resolveDocument(batch, "a", {
      kind: "success",
      status: "Ok",
      fields: null,
      flags: [],
    });

    expect(result).toEqual([
      { id: "a", name: "a.png", status: "Ok", fields: null, flags: [], error: null },
    ]);
  });

  it("defaults to a reason message when Extraction itself resolves to Status Failed", () => {
    const batch = [processingDoc("a")];

    const result = resolveDocument(batch, "a", {
      kind: "success",
      status: "Failed",
      fields: null,
      flags: [],
    });

    expect(result).toEqual([
      {
        id: "a",
        name: "a.png",
        status: "Failed",
        fields: null,
        flags: [],
        error: "Could not read this Document (unreadable, wrong file type, or not an invoice).",
      },
    ]);
  });

  it("resolves a request failure to Status Failed, carrying the error message", () => {
    const batch = [processingDoc("a")];

    const result = resolveDocument(batch, "a", { kind: "error", message: "Network error" });

    expect(result).toEqual([
      { id: "a", name: "a.png", status: "Failed", fields: null, flags: [], error: "Network error" },
    ]);
  });

  it("leaves other Documents untouched when one resolves", () => {
    const batch = [processingDoc("a"), processingDoc("b")];

    const result = resolveDocument(batch, "a", {
      kind: "success",
      status: "Ok",
      fields: null,
      flags: [],
    });

    expect(result[1]).toEqual(processingDoc("b"));
  });
});

describe("editField", () => {
  it("re-affirming a model-uncertain Field's current value clears its Flag", () => {
    const fields = cleanFields();
    fields.date = textField("2026-01-15", true);
    const batch = flaggedDocument(fields, {
      flags: [
        { field: "date", reason: "model_uncertain", message: "The model wasn't confident about this value." },
      ],
    });

    const result = editField(batch, "a", "date", "2026-01-15");

    expect(result[0].status).toBe("Ok");
    expect(result[0].flags).toEqual([]);
    expect(result[0].fields?.date).toEqual({ value: "2026-01-15" });
  });

  it("re-runs reconciliation when a money Field is edited, updating Status and Flags", () => {
    const fields = cleanFields();
    fields.total = textField("99.00");
    const batch = flaggedDocument(fields, {
      flags: [
        {
          field: "total",
          reason: "total_mismatch",
          message: "Total does not match subtotal plus tax.",
        },
      ],
    });

    const result = editField(batch, "a", "total", "18.50");

    expect(result[0].status).toBe("Ok");
    expect(result[0].flags).toEqual([]);
    expect(result[0].fields?.total).toEqual({ value: "18.50" });
  });

  it("edits a line item Field via its field path, immutably", () => {
    const batch = flaggedDocument(cleanFields());

    const result = editField(batch, "a", "lineItems[0].amount", "12.00");

    expect(result[0].fields?.lineItems[0].amount).toEqual({ value: "12.00" });
    expect(result[0].fields?.lineItems[1].amount).toEqual({ value: "5.50" });
  });

  it("is a no-op for a Document with no Fields yet", () => {
    const batch: BatchDocument[] = [
      { id: "a", name: "a.png", status: "Processing", fields: null, flags: [], error: null },
    ];

    const result = editField(batch, "a", "vendor", "Acme Corp");

    expect(result).toEqual(batch);
  });

  it("leaves other Documents untouched", () => {
    const fields = cleanFields();
    const batch = [
      ...flaggedDocument(fields),
      { id: "b", name: "b.png", status: "Processing" as const, fields: null, flags: [], error: null },
    ];

    const result = editField(batch, "a", "vendor", "New Vendor");

    expect(result[1]).toEqual(batch[1]);
  });
});

describe("isAcceptable", () => {
  it("is acceptable only for a model-uncertain Flag", () => {
    expect(isAcceptable({ field: "date", reason: "model_uncertain", message: "x" })).toBe(true);
    expect(
      isAcceptable({ field: "vendor", reason: "required_field_missing", message: "x" }),
    ).toBe(false);
    expect(isAcceptable({ field: "total", reason: "total_mismatch", message: "x" })).toBe(false);
    expect(isAcceptable({ field: "total", reason: "negative_total", message: "x" })).toBe(false);
  });
});

describe("acceptField", () => {
  it("accepting a model-uncertain Field as-is clears its Flag without changing its value", () => {
    const fields = cleanFields();
    fields.date = textField("2026-01-15", true);
    const batch = flaggedDocument(fields, {
      flags: [
        { field: "date", reason: "model_uncertain", message: "The model wasn't confident about this value." },
      ],
    });

    const result = acceptField(batch, "a", "date");

    expect(result[0].status).toBe("Ok");
    expect(result[0].flags).toEqual([]);
    expect(result[0].fields?.date).toEqual({ value: "2026-01-15" });
  });

  it("is a no-op when the Field is still null (nothing to accept as-is)", () => {
    const fields = cleanFields();
    fields.vendor = textField(null);
    const batch = flaggedDocument(fields, {
      flags: [
        {
          field: "vendor",
          reason: "required_field_missing",
          message: "This field is required but was not provided.",
        },
      ],
    });

    const result = acceptField(batch, "a", "vendor");

    expect(result).toEqual(batch);
  });
});

describe("retryDocument", () => {
  it("resets a Failed Document back to Processing, clearing its error and Flags", () => {
    const batch: BatchDocument[] = [
      {
        id: "a",
        name: "a.png",
        status: "Failed",
        fields: null,
        flags: [],
        error: "Could not read this Document (unreadable, wrong file type, or not an invoice).",
      },
    ];

    const result = retryDocument(batch, "a");

    expect(result).toEqual([
      { id: "a", name: "a.png", status: "Processing", fields: null, flags: [], error: null },
    ]);
  });

  it("is a no-op for a Document that isn't Failed", () => {
    const batch = flaggedDocument(cleanFields());

    const result = retryDocument(batch, "a");

    expect(result).toEqual(batch);
  });
});

describe("countFlagged", () => {
  it("counts only Documents with Status Flagged", () => {
    const batch: BatchDocument[] = [
      { id: "a", name: "a.png", status: "Flagged", fields: null, flags: [], error: null },
      { id: "b", name: "b.png", status: "Ok", fields: null, flags: [], error: null },
      { id: "c", name: "c.png", status: "Flagged", fields: null, flags: [], error: null },
      { id: "d", name: "d.png", status: "Processing", fields: null, flags: [], error: null },
    ];

    expect(countFlagged(batch)).toBe(2);
  });
});
