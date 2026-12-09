import { describe, expect, it } from "vitest";
import { CURRENCY_SYMBOL_PATTERN, CURRENCY_SYMBOL_TO_CODE } from "./currencySymbols";

describe("currencySymbols", () => {
  it("strips every symbol in the map via the derived pattern, so the two can never drift apart", () => {
    for (const symbol of Object.keys(CURRENCY_SYMBOL_TO_CODE)) {
      expect(`${symbol}1,300.00`.replace(CURRENCY_SYMBOL_PATTERN, "")).toBe("1,300.00");
    }
  });

  it("strips a symbol with a trailing period without leaving the period behind", () => {
    expect("Rs. 1,300.00".replace(CURRENCY_SYMBOL_PATTERN, "")).toBe(" 1,300.00");
  });
});
