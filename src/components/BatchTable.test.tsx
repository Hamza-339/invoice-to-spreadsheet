// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
      date: textField("2026-01-15"),
      lineItems: [{ description: textField(null), amount: textField("10.00") }],
      subtotal: textField("10.00"),
      discount: textField(null),
      shipping: textField(null),
      tax: textField(null),
      total: textField("10.00"),
    },
    flags: [
      {
        field: "lineItems[0].description",
        reason: "required_field_missing",
        message: "This field is required but was not provided.",
      },
    ],
    error: null,
  };
}

describe("BatchTable", () => {
  it("shows a placeholder when the Batch is empty", () => {
    render(<BatchTable batch={[]} />);

    expect(screen.getByText(/No Documents yet/i)).toBeTruthy();
  });

  it("renders a Flagged Document with a plain-English flag message instead of a raw field path", () => {
    render(<BatchTable batch={[flaggedDocument()]} />);

    expect(screen.getByText("invoice.png")).toBeTruthy();
    expect(screen.getByText("Flagged")).toBeTruthy();
    expect(
      screen.getByText("Line item 1 description: This field is required but was not provided."),
    ).toBeTruthy();
    expect(screen.queryByText(/lineItems\[0\]/)).toBeNull();
  });
});
