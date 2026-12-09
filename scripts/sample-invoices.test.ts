import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SAMPLE_INVOICE_FILE_NAMES } from "../src/components/SampleInvoicesButton";

const sampleInvoicesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "sample-invoices",
);

describe("bundled sample invoice PDFs", () => {
  it.each(SAMPLE_INVOICE_FILE_NAMES)("%s starts with the PDF header", (fileName) => {
    const bytes = readFileSync(path.join(sampleInvoicesDir, fileName));
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});
