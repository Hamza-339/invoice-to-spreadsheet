import { describe, expect, it } from "vitest";
import { parseCurrency } from "./parseCurrency";

describe("parseCurrency", () => {
  it("passes through an already-ISO code, uppercasing it", () => {
    expect(parseCurrency("USD")).toBe("USD");
    expect(parseCurrency("usd")).toBe("USD");
  });

  it("maps the same currency symbols parseMoney strips to their ISO code", () => {
    expect(parseCurrency("$")).toBe("USD");
    expect(parseCurrency("£")).toBe("GBP");
    expect(parseCurrency("€")).toBe("EUR");
    expect(parseCurrency("Rs")).toBe("PKR");
    expect(parseCurrency("Rs.")).toBe("PKR");
  });

  it("trims surrounding whitespace before matching", () => {
    expect(parseCurrency("  EUR  ")).toBe("EUR");
    expect(parseCurrency(" € ")).toBe("EUR");
  });

  it("returns null for an empty string", () => {
    expect(parseCurrency("")).toBeNull();
    expect(parseCurrency("   ")).toBeNull();
  });

  it("returns null for a symbol or code it doesn't recognize", () => {
    expect(parseCurrency("¥")).toBeNull();
    expect(parseCurrency("US Dollars")).toBeNull();
    expect(parseCurrency("XYZ1")).toBeNull();
  });

  it("returns null for undefined or null, never throwing - the model can omit the Field entirely", () => {
    expect(parseCurrency(undefined)).toBeNull();
    expect(parseCurrency(null)).toBeNull();
  });
});
