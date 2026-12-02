import { describe, expect, it } from "vitest";
import type { ColumnDef } from "@atscript/ui";
import { cellCodes, formatCellItems, formatCellText, getCellValue } from "./cell-text";
import { mockColumn } from "../__tests__/helpers";

const col = (overrides: Partial<ColumnDef> = {}) => mockColumn("x", overrides);
const text = (c: ColumnDef, x: unknown, opts?: Parameters<typeof formatCellText>[2]) =>
  formatCellText(c, { x }, opts);
/** Words booleans in German. */
const t = (code: string) => (code === "UI_YES" ? "Ja" : "Nein");
/** A dictionary text resolver answering every code with `Berlin`. */
const berlin = () => ({ text: "Berlin", arrangement: "textKey" as const });

describe("getCellValue", () => {
  it("walks a dotted path; a missing or scalar step is undefined", () => {
    expect(getCellValue({ a: { b: 1 } }, "a.b")).toBe(1);
    expect(getCellValue({ a: 1 }, "a.b")).toBeUndefined();
    expect(getCellValue({ a: 1 }, "")).toBeUndefined();
  });
});

describe("cellCodes", () => {
  it("the values a column's cells read texts for: each value, each array item, none for a sibling label", () => {
    const rows = [{ x: "BER" }, { x: ["LYO", "PAR"] }, {}];
    expect(cellCodes(col(), rows)).toEqual(["BER", "LYO", "PAR", undefined]);
    const sibling = col({ valueLabel: { path: "name", arrangement: "text" } });
    expect(cellCodes(sibling, rows)).toEqual(["LYO", "PAR"]);
  });
});

describe("formatCellText", () => {
  it("empty values are empty; options show their label", () => {
    expect(text(col(), null)).toBe("");
    expect(text(col(), undefined)).toBe("");
    const c = col({ options: [{ key: "a", label: "Active" }] });
    expect(text(c, "a")).toBe("Active");
    expect(text(c, ["a", "b"])).toBe("Active, b");
  });

  it("a code shows with its text, in its arrangement; no text, the code", () => {
    expect(text(col(), "BER", { valueText: berlin })).toBe("Berlin (BER)");
    expect(
      text(col({ type: "number" }), 7, {
        valueText: () => ({ text: "Seven", arrangement: "keyText" }),
      }),
    ).toBe("7 (Seven)");
    expect(text(col(), "BER")).toBe("BER");
    // a @ui.valueLabel sibling's text, from the row, wins over the dictionary's
    const sibling = col({ valueLabel: { path: "name", arrangement: "text" } });
    expect(formatCellText(sibling, { x: "BER", name: "Local" }, { valueText: berlin })).toBe(
      "Local",
    );
    expect(formatCellText(sibling, { x: "BER" }, { valueText: berlin })).toBe("BER");
  });

  // WHY: decimal / long values arrive as text; through Number() they round (since 0.1.205).
  it("shows a decimal / long text exactly as given", () => {
    const n = col({ type: "number" });
    expect(text(n, "9223372036854775807")).toBe("9223372036854775807");
    expect(text(n, "12345678901234567.89", { locale: "en" })).toBe("12345678901234567.89");
    expect(text(n, "12.50", { locale: "en" })).toBe("12.50");
    expect(text(n, 42)).toBe("42");
    expect(text(n, "n/a")).toBe("n/a");
  });

  it("writes money, scale and unit in the locale; the currency may come from the row", () => {
    expect(text(col({ type: "number", currencyCode: "EUR" }), 1234.5, { locale: "en" })).toBe(
      "€1,234.50",
    );
    expect(
      formatCellText(
        col({ type: "number", currencyRefField: "cur" }),
        { x: "10", cur: "USD" },
        { locale: "en" },
      ),
    ).toBe("$10.00");
    expect(text(col({ type: "number", precisionScale: 2 }), 3, { locale: "en" })).toBe("3.00");
  });

  it("writes dates in the locale and time zone; the epoch and junk are empty", () => {
    const at = "2026-03-05T23:30:00.000Z";
    expect(text(col({ type: "date" }), at, { locale: "en-US", timeZone: "UTC" })).toBe(
      "Mar 05, 2026",
    );
    expect(text(col({ type: "date" }), at, { locale: "en-US", timeZone: "Asia/Tokyo" })).toBe(
      "Mar 06, 2026",
    );
    expect(text(col({ type: "datetime" }), at, { locale: "en-GB", timeZone: "UTC" })).toBe(
      "05 Mar 2026, 23:30",
    );
    expect(text(col({ type: "date" }), 0)).toBe("");
    expect(text(col({ type: "date" }), "junk")).toBe("");
  });

  it("a relative column reads how long ago", () => {
    const twoDaysAgo = Date.now() - 2 * 864e5 - 1000;
    expect(text(col({ type: "relative" }), twoDaysAgo, { locale: "en" })).toBe("2 days ago");
    expect(text(col({ type: "relative" }), Date.now(), { locale: "en" })).toBe("now");
  });

  // WHY: one rule for every value's words (`displayValue`) — a boolean reads Yes / No in any
  // column, and an array's items get their option labels and dictionary texts, as cells do.
  it("a boolean reads Yes / No; array items read as single values do", () => {
    expect(text(col(), true, { t })).toBe("Ja");
    expect(text(col({ type: "boolean" }), false, { t })).toBe("Nein");
    const c = col({ options: [{ key: "a", label: "Active" }] });
    expect(text(c, ["a", "BER", 3, true], { valueText: berlin, t })).toBe(
      "Active, Berlin (BER), Berlin (3), Ja",
    );
  });

  it("other values as text; objects as JSON", () => {
    expect(text(col(), 3)).toBe("3");
    expect(text(col({ type: "object" }), { a: 1 })).toBe('{"a":1}');
  });
});

describe("formatCellItems", () => {
  it("the words of a primitive array's items; nothing for anything else", () => {
    const c = col({ options: [{ key: "a", label: "Active" }] });
    expect(formatCellItems(c, { x: ["a", "b", 2] })).toEqual(["Active", "b", "2"]);
    expect(formatCellItems(c, { x: ["BER"] }, { valueText: berlin })).toEqual(["Berlin (BER)"]);
    expect(formatCellItems(c, { x: [] })).toBeUndefined();
    expect(formatCellItems(c, { x: [{ a: 1 }] })).toBeUndefined();
    expect(formatCellItems(c, { x: "a" })).toBeUndefined();
  });
});
