import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("responds with ok status", async () => {
    const response = GET();
    const body = await response.json();

    expect(body).toEqual({ status: "ok" });
  });
});
