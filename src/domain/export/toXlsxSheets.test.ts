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
        date: "2026-01-15",
        subtotal: "15.50",
        discount: "",
        shipping: "2.00",
        tax: "1.00",
        total: "18.50",
        flags: "",
      },
    ],
    lineItems: [{ document: "invoice.pdf", description: "Widget", amount: "10.00" }],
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
      "Date",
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
      "2026-01-15",
      "15.50",
      "",
      "2.00",
      "1.00",
      "18.50",
      "",
    ]);
  });

  it("writes money cells as text, never a numeric type, so they can't be re-rounded by a float", () => {
    const [documentsSheet] = toXlsxSheets(rows());
    const subtotalCell = documentsSheet.data[1][4];

    expect(subtotalCell).toMatchObject({ value: "15.50", type: String });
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
      "10.00",
    ]);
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
