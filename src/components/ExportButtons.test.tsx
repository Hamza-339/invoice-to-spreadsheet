// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExportButtons } from "./ExportButtons";
import type { BatchDocument } from "../domain/batch/types";

function textField(value: string | null) {
  return { value };
}

function okDocument(): BatchDocument {
  return {
    id: "a",
    name: "invoice.pdf",
    status: "Ok",
    fields: {
      vendor: textField("Acme Corp"),
      invoiceNumber: textField("INV-1001"),
      date: textField("2026-01-15"),
      currency: textField("USD"),
      lineItems: [{ description: textField("Widget"), amount: textField("10.00") }],
      subtotal: textField("10.00"),
      discount: textField(null),
      shipping: textField(null),
      tax: textField(null),
      total: textField("10.00"),
    },
    flags: [],
    error: null,
  };
}

function processingDocument(): BatchDocument {
  return {
    id: "b",
    name: "uploading.png",
    status: "Processing",
    fields: null,
    flags: [],
    error: null,
  };
}

describe("ExportButtons", () => {
  it("disables both buttons when there's nothing exportable yet", () => {
    render(<ExportButtons batch={[processingDocument()]} />);

    const csvButton = screen.getByRole("button", { name: "Export CSV" }) as HTMLButtonElement;
    const xlsxButton = screen.getByRole("button", { name: "Export XLSX" }) as HTMLButtonElement;

    expect(csvButton.disabled).toBe(true);
    expect(xlsxButton.disabled).toBe(true);
  });

  it("enables both buttons once at least one Document is exportable", () => {
    render(<ExportButtons batch={[okDocument()]} />);

    const csvButton = screen.getByRole("button", { name: "Export CSV" }) as HTMLButtonElement;
    const xlsxButton = screen.getByRole("button", { name: "Export XLSX" }) as HTMLButtonElement;

    expect(csvButton.disabled).toBe(false);
    expect(xlsxButton.disabled).toBe(false);
  });

  it("triggers a CSV download when Export CSV is clicked", () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let capturedBlob: Blob | null = null;
    URL.createObjectURL = (blob: Blob) => {
      capturedBlob = blob;
      return "blob:mock-url";
    };
    URL.revokeObjectURL = () => {};

    try {
      render(<ExportButtons batch={[okDocument()]} />);
      fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));

      expect(capturedBlob).not.toBeNull();
      expect((capturedBlob as unknown as Blob).type).toContain("text/csv");
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
