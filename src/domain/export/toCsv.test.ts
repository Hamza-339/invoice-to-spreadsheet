import { describe, expect, it } from "vitest";
import { toCsv } from "./toCsv";
import type { DocumentExportRow } from "./buildExportRows";

function row(overrides: Partial<DocumentExportRow> = {}): DocumentExportRow {
  return {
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
    ...overrides,
  };
}

describe("toCsv", () => {
  it("writes a header row followed by one row per Document", () => {
    const csv = toCsv([row()]);

    expect(csv).toBe(
      "Document,Status,Vendor,Invoice Number,Date,Currency,Subtotal,Discount,Shipping,Tax,Total,Flags\r\n" +
        "invoice.pdf,Ok,Acme Corp,INV-1001,2026-01-15,USD,15.50,,2.00,1.00,18.50,\r\n",
    );
  });

  it("writes just the header row for an empty Batch", () => {
    const csv = toCsv([]);

    expect(csv).toBe(
      "Document,Status,Vendor,Invoice Number,Date,Currency,Subtotal,Discount,Shipping,Tax,Total,Flags\r\n",
    );
  });

  it("writes a missing Invoice Number as an empty field", () => {
    const csv = toCsv([row({ invoiceNumber: "" })]);

    expect(csv).toContain("Acme Corp,,2026-01-15,USD");
  });

  it("quotes a field containing a comma", () => {
    const csv = toCsv([row({ vendor: "Acme, Inc." })]);

    expect(csv).toContain('"Acme, Inc."');
  });

  it("quotes and escapes a field containing a double quote", () => {
    const csv = toCsv([row({ vendor: 'The "Best" Vendor' })]);

    expect(csv).toContain('"The ""Best"" Vendor"');
  });

  it("quotes a field containing a newline", () => {
    const csv = toCsv([row({ flags: "Line one\nLine two" })]);

    expect(csv).toContain('"Line one\nLine two"');
  });
});
