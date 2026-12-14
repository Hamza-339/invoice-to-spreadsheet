// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BatchTable } from "./BatchTable";
import type { BatchDocument } from "../domain/batch/types";

function textField(value: string | null) {
  return { value };
}

function flaggedDocument(): BatchDocument {
  return {
    id: "a",
    name: "invoice.png",
    status: "Flagged",
    fields: {
      vendor: textField("Acme Corp"),
      invoiceNumber: textField("INV-1001"),
      date: textField("2026-01-15"),
      currency: textField("USD"),
      lineItems: [{ description: textField(null), amount: textField("10.00") }],
      subtotal: textField("10.00"),
      discount: textField(null),
      shipping: textField(null),
      tax: textField(null),
      total: textField("10.00"),
    },
    flags: [
      {
        field: "vendor",
        reason: "model_uncertain",
        message: "The model wasn't confident about this value.",
      },
      {
        field: "lineItems[0].description",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ],
    error: null,
  };
}

function failedDocument(): BatchDocument {
  return {
    id: "b",
    name: "blurry.png",
    status: "Failed",
    fields: null,
    flags: [],
    error: "Could not read this Document (unreadable, wrong file type, or not an invoice).",
  };
}

function noop() {}

describe("BatchTable", () => {
  it("shows a placeholder when the Batch is empty", () => {
    render(<BatchTable batch={[]} onEditField={noop} onAcceptField={noop} onRetry={noop} />);

    expect(screen.getByText(/No Documents yet/i)).toBeTruthy();
  });

  it("renders a Flagged Document with a plain-English flag message instead of a raw field path", () => {
    render(
      <BatchTable
        batch={[flaggedDocument()]}
        onEditField={noop}
        onAcceptField={noop}
        onRetry={noop}
      />,
    );

    expect(screen.getByText("invoice.png")).toBeTruthy();
    expect(screen.getByText("Flagged")).toBeTruthy();
    expect(
      screen.getByText("Line item 1 description: This field is required but was not provided."),
    ).toBeTruthy();
    expect(screen.queryByText(/lineItems\[0\]/)).toBeNull();
  });

  it("shows the Invoice Number and Currency Fields", () => {
    render(
      <BatchTable
        batch={[flaggedDocument()]}
        onEditField={noop}
        onAcceptField={noop}
        onRetry={noop}
      />,
    );

    expect(screen.getByDisplayValue("INV-1001")).toBeTruthy();
    expect(screen.getByDisplayValue("USD")).toBeTruthy();
  });

  // Regression: a real Haiku response omitted the "currency" and "invoiceNumber" keys
  // entirely (not value: null, the whole Field absent), which would crash the table reading
  // `.value` off an undefined Field.
  it("renders a Document with entirely absent Invoice Number and Currency keys, without throwing", () => {
    const doc = flaggedDocument();
    const fields = doc.fields as Partial<typeof doc.fields>;
    delete fields!.invoiceNumber;
    delete fields!.currency;

    expect(() =>
      render(<BatchTable batch={[doc]} onEditField={noop} onAcceptField={noop} onRetry={noop} />),
    ).not.toThrow();
  });

  it("commits an edited Field value on blur", () => {
    const onEditField = vi.fn();
    render(
      <BatchTable
        batch={[flaggedDocument()]}
        onEditField={onEditField}
        onAcceptField={noop}
        onRetry={noop}
      />,
    );

    const vendorInput = screen.getByDisplayValue("Acme Corp");
    fireEvent.change(vendorInput, { target: { value: "New Vendor" } });
    fireEvent.blur(vendorInput);

    expect(onEditField).toHaveBeenCalledWith("a", "vendor", "New Vendor");
  });

  it("offers Accept only for a model-uncertain Flag inside the expanded panel, and calls onAcceptField with its field path", () => {
    const onAcceptField = vi.fn();
    render(
      <BatchTable
        batch={[flaggedDocument()]}
        onEditField={noop}
        onAcceptField={onAcceptField}
        onRetry={noop}
      />,
    );

    // Accept is not offered in the compact row - only once the Flags panel is expanded.
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Expand to review flagged Fields" }));

    const acceptButtons = screen.getAllByRole("button", { name: "Accept" });
    expect(acceptButtons).toHaveLength(1);

    fireEvent.click(acceptButtons[0]);

    expect(onAcceptField).toHaveBeenCalledWith("a", "vendor");
  });

  it("shows a narrow Flags count badge when a Document has Flags", () => {
    render(
      <BatchTable batch={[flaggedDocument()]} onEditField={noop} onAcceptField={noop} onRetry={noop} />,
    );

    expect(screen.getByTitle("2 flags")).toBeTruthy();
  });

  it("leaves the Flags cell empty, with no dash, for a Document with no Flags", () => {
    const doc = flaggedDocument();
    doc.flags = [];
    render(<BatchTable batch={[doc]} onEditField={noop} onAcceptField={noop} onRetry={noop} />);

    expect(screen.queryByTitle(/flag/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Expand to review flagged Fields" })).toBeNull();
  });

  it("offers a Retry button inside the expanded panel for a Failed Document, reachable via the Flags cell's icon button", () => {
    const onRetry = vi.fn();
    render(
      <BatchTable batch={[failedDocument()]} onEditField={noop} onAcceptField={noop} onRetry={onRetry} />,
    );

    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Expand to retry this Document" }));

    const retryButton = screen.getByRole("button", { name: "Retry" });
    expect(screen.getByText(/Could not read this Document/)).toBeTruthy();

    fireEvent.click(retryButton);

    expect(onRetry).toHaveBeenCalledWith("b");
  });

  it("shows a Line Items chip summarizing the count, collapsed by default", () => {
    render(
      <BatchTable batch={[flaggedDocument()]} onEditField={noop} onAcceptField={noop} onRetry={noop} />,
    );

    const chip = screen.getByRole("button", { name: "1 item" });
    expect(chip.getAttribute("aria-expanded")).toBe("false");
  });

  it("expands the Line Items panel when the chip is clicked, revealing the editable amount", () => {
    render(
      <BatchTable batch={[flaggedDocument()]} onEditField={noop} onAcceptField={noop} onRetry={noop} />,
    );

    const chip = screen.getByRole("button", { name: "1 item" });
    fireEvent.click(chip);

    expect(chip.getAttribute("aria-expanded")).toBe("true");
    // Line item amount renders before the Totals section's Subtotal/Total Fields, which also
    // happen to share this flagged Document's "10.00" value.
    expect(screen.getAllByDisplayValue("10.00")[0]).toBeTruthy();
  });

  it("commits an edit made to a line item Field inside the expanded panel", () => {
    const onEditField = vi.fn();
    render(
      <BatchTable
        batch={[flaggedDocument()]}
        onEditField={onEditField}
        onAcceptField={noop}
        onRetry={noop}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "1 item" }));

    const amountInput = screen.getAllByDisplayValue("10.00")[0];
    fireEvent.change(amountInput, { target: { value: "12.00" } });
    fireEvent.blur(amountInput);

    expect(onEditField).toHaveBeenCalledWith("a", "lineItems[0].amount", "12.00");
  });

  it("toggles the Line Items panel when the Document row itself is clicked, but not when an input inside it is clicked", () => {
    render(
      <BatchTable batch={[flaggedDocument()]} onEditField={noop} onAcceptField={noop} onRetry={noop} />,
    );

    const chip = screen.getByRole("button", { name: "1 item" });
    fireEvent.click(screen.getByText("invoice.png"));
    expect(chip.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByDisplayValue("Acme Corp"));
    expect(chip.getAttribute("aria-expanded")).toBe("true");
  });
});
