import { describe, expect, it } from "vitest";
import { createExtractHandler } from "./route";
import type { ModelClient } from "../../../domain/extraction/types";
import type { RawFields } from "../../../domain/reconciliation/types";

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

function postWithFile(file: Blob | null): Request {
  const formData = new FormData();
  if (file) {
    formData.set("file", file, "invoice.png");
  }
  return new Request("http://localhost/api/extract", { method: "POST", body: formData });
}

describe("POST /api/extract", () => {
  it("returns Fields, Flags, and Status for a Document the fake model reads cleanly", async () => {
    const POST = createExtractHandler(fakeModelClient(cleanFields()));
    const file = new Blob(["fake-image-bytes"], { type: "image/png" });

    const response = await POST(postWithFile(file));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ fields: cleanFields(), flags: [], status: "Ok" });
  });

  it("rejects a request with no Document with a 400", async () => {
    const POST = createExtractHandler(fakeModelClient(cleanFields()));

    const response = await POST(postWithFile(null));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "Expected exactly one Document in the \"file\" field." });
  });

  it("rejects a request with more than one Document with a 400", async () => {
    const POST = createExtractHandler(fakeModelClient(cleanFields()));
    const formData = new FormData();
    formData.append("file", new Blob(["a"], { type: "image/png" }), "a.png");
    formData.append("file", new Blob(["b"], { type: "image/png" }), "b.png");
    const request = new Request("http://localhost/api/extract", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "Expected exactly one Document in the \"file\" field." });
  });

  it("resolves to Status Failed when the model can't read the Document", async () => {
    const POST = createExtractHandler(fakeModelClient(null));
    const file = new Blob(["not-an-invoice"], { type: "image/png" });

    const response = await POST(postWithFile(file));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ fields: null, flags: [], status: "Failed" });
  });

  it("returns a 502 with a JSON error when the model call itself fails", async () => {
    const modelClient: ModelClient = {
      extractFields: async () => {
        throw new Error("Anthropic API rejected the request");
      },
    };
    const POST = createExtractHandler(modelClient);
    const file = new Blob(["fake-image-bytes"], { type: "image/png" });

    const response = await POST(postWithFile(file));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "The extraction service is temporarily unavailable. Please try again.",
    });
  });

  it("rejects an unsupported file type with a 400, without calling the model", async () => {
    let modelCalled = false;
    const modelClient: ModelClient = {
      extractFields: async () => {
        modelCalled = true;
        return cleanFields();
      },
    };
    const POST = createExtractHandler(modelClient);
    const file = new Blob(["plain text"], { type: "text/plain" });

    const response = await POST(postWithFile(file));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      error: "Unsupported file type. Only PDF, JPG, and PNG are supported.",
    });
    expect(modelCalled).toBe(false);
  });

  it("rejects a file over the size limit with a 400, without calling the model", async () => {
    let modelCalled = false;
    const modelClient: ModelClient = {
      extractFields: async () => {
        modelCalled = true;
        return cleanFields();
      },
    };
    const POST = createExtractHandler(modelClient);
    const oversized = new Uint8Array(4 * 1024 * 1024 + 1);
    const file = new Blob([oversized], { type: "image/png" });

    const response = await POST(postWithFile(file));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "File exceeds the 4 MB size limit." });
    expect(modelCalled).toBe(false);
  });
});
