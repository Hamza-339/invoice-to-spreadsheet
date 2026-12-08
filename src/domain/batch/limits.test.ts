import { describe, expect, it } from "vitest";
import { checkFile, MAX_BATCH_DOCUMENTS } from "./limits";

function file(overrides: Partial<{ name: string; type: string; size: number }> = {}) {
  return { name: "invoice.png", type: "image/png", size: 1024, ...overrides };
}

describe("checkFile", () => {
  it("rejects an unsupported file type with a specific message", () => {
    const result = checkFile(file({ type: "text/plain" }), 0);

    expect(result).toEqual({
      ok: false,
      error: "Unsupported file type. Only PDF, JPG, and PNG are supported.",
    });
  });

  it("rejects a file over the size limit with a specific message", () => {
    const result = checkFile(file({ size: 4 * 1024 * 1024 + 1 }), 0);

    expect(result).toEqual({ ok: false, error: "File exceeds the 4 MB size limit." });
  });

  it("rejects a file that would exceed the Batch count limit", () => {
    const result = checkFile(file(), MAX_BATCH_DOCUMENTS);

    expect(result).toEqual({
      ok: false,
      error: `Batch is full. Up to ${MAX_BATCH_DOCUMENTS} Documents are allowed.`,
    });
  });

  it("accepts a valid file within all limits", () => {
    const result = checkFile(file(), 0);

    expect(result).toEqual({ ok: true });
  });
});
