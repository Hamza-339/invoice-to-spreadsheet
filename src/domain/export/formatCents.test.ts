import { describe, expect, it } from "vitest";
import { formatCents } from "./formatCents";

describe("formatCents", () => {
  it("formats a positive amount as an exact decimal string", () => {
    expect(formatCents(130000)).toBe("1300.00");
  });

  it("formats a negative amount with a leading minus sign", () => {
    expect(formatCents(-5000)).toBe("-50.00");
  });

  it("formats zero", () => {
    expect(formatCents(0)).toBe("0.00");
  });

  it("formats a single-digit cents value with a leading zero", () => {
    expect(formatCents(5)).toBe("0.05");
  });

  it("never loses precision to floating point, even for large amounts", () => {
    // formatCents must build the string from integer arithmetic only, never a float
    // division + toFixed, so a large amount is never at risk of IEEE754 rounding.
    expect(formatCents(99999999999)).toBe("999999999.99");
  });
});
