import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { validateDocument } from "./validateDocument";

describe("validateDocument", () => {
  it("allows a PNG under the size limit", async () => {
    const result = await validateDocument({
      mimeType: "image/png",
      size: 1024,
      data: new ArrayBuffer(0),
    });

    expect(result).toEqual({ ok: true });
  });

  it("rejects an unsupported mime type", async () => {
    const result = await validateDocument({
      mimeType: "text/plain",
      size: 1024,
      data: new ArrayBuffer(0),
    });

    expect(result).toEqual({
      ok: false,
      error: "Unsupported file type. Only PDF, JPG, and PNG are supported.",
    });
  });

  it("rejects a file over the 4 MB size limit", async () => {
    const result = await validateDocument({
      mimeType: "image/jpeg",
      size: 4 * 1024 * 1024 + 1,
      data: new ArrayBuffer(0),
    });

    expect(result).toEqual({ ok: false, error: "File exceeds the 4 MB size limit." });
  });

  it("allows a file exactly at the 4 MB size limit", async () => {
    const result = await validateDocument({
      mimeType: "image/jpeg",
      size: 4 * 1024 * 1024,
      data: new ArrayBuffer(0),
    });

    expect(result).toEqual({ ok: true });
  });

  async function pdfWithPages(pageCount: number): Promise<ArrayBuffer> {
    const pdf = await PDFDocument.create();
    for (let i = 0; i < pageCount; i++) {
      pdf.addPage();
    }
    return (await pdf.save()).buffer as ArrayBuffer;
  }

  it("allows a PDF with exactly 3 pages", async () => {
    const data = await pdfWithPages(3);

    const result = await validateDocument({ mimeType: "application/pdf", size: 1024, data });

    expect(result).toEqual({ ok: true });
  });

  it("rejects a PDF with more than 3 pages", async () => {
    const data = await pdfWithPages(4);

    const result = await validateDocument({ mimeType: "application/pdf", size: 1024, data });

    expect(result).toEqual({ ok: false, error: "PDF exceeds the 3-page limit." });
  });
});
