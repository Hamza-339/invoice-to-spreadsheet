import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";
import type { CellObject } from "write-excel-file/node";
import { toXlsxSheets } from "./toXlsxSheets";
import type { ExportRows } from "./buildExportRows";

// Every cell toXlsxSheets produces is a CellObject ({ value, type }), never a bare
// primitive Value - this just narrows the library's broader Cell union for assertions.
function cellValue(cell: CellObject | string | number | boolean | Date | null | undefined) {
  return (cell as CellObject).value;
}

function rows(): ExportRows {
  return {
    documents: [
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
    ],
    lineItems: [{ document: "invoice.pdf", description: "Widget", amount: 1000 }],
  };
}

describe("toXlsxSheets", () => {
  it("builds a Documents sheet and a Line Items sheet, each with a header row", () => {
    const sheets = toXlsxSheets(rows());

    expect(sheets).toHaveLength(2);
    expect(sheets[0].sheet).toBe("Documents");
    expect(sheets[1].sheet).toBe("Line Items");
  });

  it("writes the Documents header row followed by one data row per Document", () => {
    const [documentsSheet] = toXlsxSheets(rows());

    expect(documentsSheet.data).toHaveLength(2);
    expect(documentsSheet.data[0].map((cell) => cellValue(cell))).toEqual([
      "Document",
      "Status",
      "Vendor",
      "Invoice Number",
      "Date",
      "Currency",
      "Subtotal",
      "Discount",
      "Shipping",
      "Tax",
      "Total",
      "Flags",
    ]);
    expect(documentsSheet.data[1].map((cell) => cellValue(cell))).toEqual([
      "invoice.pdf",
      "Ok",
      "Acme Corp",
      "INV-1001",
      "2026-01-15",
      "USD",
      15.5,
      "",
      2,
      1,
      18.5,
      "",
    ]);
  });

  it("writes money cells as a real number with a 0.00 format, converted from cents at the final write", () => {
    const [documentsSheet] = toXlsxSheets(rows());
    const subtotalCell = documentsSheet.data[1][6];

    expect(subtotalCell).toMatchObject({ value: 15.5, type: Number, format: "0.00" });
  });

  it("writes a null money value as an empty text cell", () => {
    const [documentsSheet] = toXlsxSheets(rows());
    const discountCell = documentsSheet.data[1][7];

    expect(discountCell).toMatchObject({ value: "", type: String });
  });

  it("writes the Line Items header row followed by one data row per Line Item", () => {
    const [, lineItemsSheet] = toXlsxSheets(rows());

    expect(lineItemsSheet.data).toHaveLength(2);
    expect(lineItemsSheet.data[0].map((cell) => cellValue(cell))).toEqual([
      "Document",
      "Description",
      "Amount",
    ]);
    expect(lineItemsSheet.data[1].map((cell) => cellValue(cell))).toEqual([
      "invoice.pdf",
      "Widget",
      10,
    ]);
  });

  it("sets a column width for every column on both sheets", () => {
    const [documentsSheet, lineItemsSheet] = toXlsxSheets(rows());

    expect(documentsSheet.columns).toHaveLength(documentsSheet.data[0].length);
    expect(documentsSheet.columns.every((column) => column.width > 0)).toBe(true);
    expect(lineItemsSheet.columns).toHaveLength(lineItemsSheet.data[0].length);
    expect(lineItemsSheet.columns.every((column) => column.width > 0)).toBe(true);
  });

  it("is accepted by write-excel-file and produces a real, non-empty XLSX buffer", async () => {
    const buffer = await writeXlsxFile(toXlsxSheets(rows())).toBuffer();

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(0);
    // The XLSX format is a ZIP archive, which always starts with this local-file-header
    // signature - a cheap way to confirm we got a real archive, not an empty/error buffer.
    expect(buffer.subarray(0, 4).toString("hex")).toBe("504b0304");
  });
});
