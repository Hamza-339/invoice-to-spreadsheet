// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SampleInvoicesButton } from "./SampleInvoicesButton";

function pdfBytes(): ArrayBuffer {
  return new TextEncoder().encode("%PDF-1.7\n%fake").buffer as ArrayBuffer;
}

function fakePdfResponse() {
  return Promise.resolve({
    ok: true,
    arrayBuffer: () => Promise.resolve(pdfBytes()),
  } as Response);
}

describe("SampleInvoicesButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the built-in sample invoices and hands them to onFiles as PDF Files", async () => {
    const fetchMock = vi.fn(() => fakePdfResponse());
    vi.stubGlobal("fetch", fetchMock);
    const onFiles = vi.fn();

    render(<SampleInvoicesButton onFiles={onFiles} />);
    fireEvent.click(screen.getByRole("button", { name: "Try with sample invoices" }));

    await waitFor(() => expect(onFiles).toHaveBeenCalledTimes(1));

    const files = onFiles.mock.calls[0][0] as File[];
    expect(files).toHaveLength(3);
    for (const file of files) {
      expect(file.type).toBe("application/pdf");
    }
  });

  it("shows an error and does not call onFiles when a sample invoice fails to load", async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: false } as Response));
    vi.stubGlobal("fetch", fetchMock);
    const onFiles = vi.fn();

    render(<SampleInvoicesButton onFiles={onFiles} />);
    fireEvent.click(screen.getByRole("button", { name: "Try with sample invoices" }));

    await screen.findByText("Could not load the sample invoices. Please try again.");
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("shows an error and does not call onFiles when a 2xx response has no usable PDF body", async () => {
    // A 2xx status doesn't guarantee a real body - an empty 204, a proxy, or a stale
    // cache entry can all satisfy response.ok while handing back zero/garbage bytes.
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
      } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onFiles = vi.fn();

    render(<SampleInvoicesButton onFiles={onFiles} />);
    fireEvent.click(screen.getByRole("button", { name: "Try with sample invoices" }));

    await screen.findByText("Could not load the sample invoices. Please try again.");
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("disables the button while the sample invoices are loading", async () => {
    const resolvers: Array<(value: Response) => void> = [];
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<SampleInvoicesButton onFiles={vi.fn()} />);
    const button = screen.getByRole("button", { name: "Try with sample invoices" }) as HTMLButtonElement;
    fireEvent.click(button);

    await waitFor(() => expect(button.disabled).toBe(true));

    for (const resolve of resolvers) {
      resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(pdfBytes()),
      } as Response);
    }

    await waitFor(() => expect(button.disabled).toBe(false));
  });
});
