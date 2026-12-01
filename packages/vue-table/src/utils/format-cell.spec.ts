import { describe, expect, it } from "vitest";
import { formatCellValue } from "./format-cell";

describe("formatCellValue — numbers", () => {
  // WHY: decimal / long values arrive as text; through Number() they round (since 0.1.205).
  it("shows a decimal / long text exactly as given", () => {
    expect(formatCellValue("9223372036854775807", "number")).toBe("9223372036854775807");
    expect(formatCellValue("12345678901234567.89", "number")).toMatch(/^12345678901234567.89$/);
    expect(formatCellValue("12.50", "number")).toMatch(/^12.50$/);
  });

  it("formats a JS number as before; malformed text passes through", () => {
    expect(formatCellValue(42, "number")).toBe("42");
    expect(formatCellValue("n/a", "number")).toBe("n/a");
  });
});
