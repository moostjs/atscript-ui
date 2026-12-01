import { describe, expect, it } from "vitest";
import { coerceBoolean, coerceNumericText, isNumericText } from "./value-coerce";

describe("coerceBoolean", () => {
  it("reads true / false text case-insensitively, passes booleans, rejects the rest", () => {
    expect(coerceBoolean("true")).toBe(true);
    expect(coerceBoolean(" False ")).toBe(false);
    expect(coerceBoolean(true)).toBe(true);
    expect(coerceBoolean("yes")).toBeUndefined();
    expect(coerceBoolean(1)).toBeUndefined();
  });
});

describe("coerceNumericText", () => {
  it("is a number for number / integer storage, a string for decimal", () => {
    expect(coerceNumericText("12.5")).toBe(12.5);
    expect(coerceNumericText("12.5", "number")).toBe(12.5);
    expect(coerceNumericText("7", "integer")).toBe(7);
    expect(coerceNumericText("12.50", "decimal")).toBe("12.50");
    expect(coerceNumericText("100", "decimal")).toBe("100");
  });

  // WHY: a long filter value beyond 2^53 must stay exact integer text (since 0.1.205).
  it("keeps long integer text as a string; a fraction or an exponent is no long", () => {
    expect(coerceNumericText(" 9223372036854775807 ", "long")).toBe("9223372036854775807");
    expect(coerceNumericText("-12", "long")).toBe("-12");
    expect(coerceNumericText("1.5", "long")).toBeUndefined();
    expect(coerceNumericText("1e3", "long")).toBeUndefined();
  });

  // WHY: the server refuses a long filter beyond 64 bits (400), as it refuses 1e400 for a number.
  it("refuses long text beyond the 64-bit range; writes the rest canonically", () => {
    expect(coerceNumericText("-9223372036854775808", "long")).toBe("-9223372036854775808");
    expect(coerceNumericText("9223372036854775808", "long")).toBeUndefined();
    expect(coerceNumericText("99999999999999999999", "long")).toBeUndefined();
    expect(coerceNumericText(" +007 ", "long")).toBe("7");
    expect(coerceNumericText("1e400")).toBeUndefined();
  });

  it("rejects what is not plain decimal text, and fractions on an integer", () => {
    expect(coerceNumericText("abc")).toBeUndefined();
    expect(coerceNumericText("0x10")).toBeUndefined();
    expect(coerceNumericText("Infinity")).toBeUndefined();
    expect(coerceNumericText("")).toBeUndefined();
    expect(coerceNumericText("5.5", "integer")).toBeUndefined();
    expect(isNumericText("1e3")).toBe(true);
  });
});
