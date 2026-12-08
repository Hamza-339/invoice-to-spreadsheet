import { describe, expect, it } from "vitest";
import { addDocuments, resolveDocument } from "./batchStore";
import { MAX_BATCH_DOCUMENTS } from "./limits";

function file(overrides: Partial<{ name: string; type: string; size: number }> = {}) {
  return { name: "invoice.png", type: "image/png", size: 1024, ...overrides };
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
