import { describe, expect, it } from "vitest";
import { readNumberText } from "./typed-number";

describe("readNumberText", () => {
  const en = { decimal: ".", group: "," };
  const read = (text: string, separators = en) => {
    const n = readNumberText(text, separators);
    return n && `${n.sign}${n.integer}${n.decimal === undefined ? "" : `.${n.decimal}`}`;
  };

  it("reads the locale's format, and a foreign one that has only one reading", () => {
    expect(read("1,234,567.8")).toBe("1234567.8");
    expect(read("12,34,567.8")).toBe("1234567.8");
    expect(read("1.234.567,8")).toBe("1234567.8");
    expect(read("1234,567")).toBe("1234.567");
    expect(read("1,234")).toBe("1234");
    expect(read("1,234", { decimal: ",", group: "." })).toBe("1.234");
    expect(read("1 234,5", { decimal: ",", group: "\u202f" })).toBe("1234.5");
    expect(read("1\u2019234.50", { decimal: ".", group: "\u2019" })).toBe("1234.50");
    expect(read("\u22125")).toBe("-5");
    expect(read("$ 13.75")).toBe("13.75");
    expect(read("EUR 13.75")).toBe("13.75");
    expect(read("")).toBe("");
  });

  it("refuses what it would have to guess", () => {
    for (const text of [
      "1.2.3",
      "1,23,4.5",
      "12-34",
      "5k",
      "1e5",
      "Rs.500",
      "abc",
      "1.234,567.8",
    ]) {
      expect(read(text)).toBeNull();
    }
  });
});
