import { describe, expect, it } from "vitest";
import { parseMoney } from "./parseMoney";

describe("parseMoney", () => {
  it("parses a value with a thousands separator and two decimal digits", () => {
    expect(parseMoney("1,300.00")).toBe(130000);
  });

  it("parses a value with the Rs currency symbol and a thousands separator", () => {
    expect(parseMoney("Rs 1,300.00")).toBe(130000);
  });

  it("parses a value with the $ currency symbol and multiple thousands groups", () => {
    expect(parseMoney("$1,234,567.89")).toBe(123456789);
  });

  it("parses a value with the £ currency symbol and no thousands separator", () => {
    expect(parseMoney("£420.00")).toBe(42000);
  });

  it("parses a European-formatted value (dot thousands, comma decimal)", () => {
    expect(parseMoney("€1.234,56")).toBe(123456);
  });

  it("parses a plain integer with no decimal part", () => {
    expect(parseMoney("1300")).toBe(130000);
  });

  it("parses a value with a single decimal digit", () => {
    expect(parseMoney("1300.5")).toBe(130050);
  });

  it("parses a negative value", () => {
    expect(parseMoney("-50.00")).toBe(-5000);
  });

  it("fails to parse a non-numeric value", () => {
    expect(parseMoney("abc")).toBeNull();
  });
});
