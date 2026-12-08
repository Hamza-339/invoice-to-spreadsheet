// @vitest-environment jsdom
import { StrictMode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBatch } from "./useBatch";

function pngFile(name: string) {
  return new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });
}

function fakeExtractResponse(body: unknown) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);
}

describe("useBatch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends exactly one extraction request per added Document under React.StrictMode", async () => {
    const fetchMock = vi.fn(() => fakeExtractResponse({ status: "Ok", fields: null, flags: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useBatch(), { wrapper: StrictMode });

    result.current.addFiles([pngFile("invoice.png")]);

    await waitFor(() => expect(result.current.batch[0]?.status).toBe("Ok"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.batch).toHaveLength(1);
  });
});
