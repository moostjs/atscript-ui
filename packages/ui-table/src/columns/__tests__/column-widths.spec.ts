import { describe, it, expect } from "vitest";
import {
  MAX_DEFAULT_COLUMN_WIDTH_EM,
  computeDefaultColumnWidth,
  reconcileColumnWidthDefaults,
} from "../column-widths";
import { mockColumn } from "../../__tests__/helpers";

const labels = (...all: string[]) => all.map((label) => ({ key: label, label }));
const widthOf = (type: string, column: Parameters<typeof mockColumn>[1] = {}) =>
  computeDefaultColumnWidth(mockColumn("a", { type, ...column }));
/** The padding of a cell. */
const PADDING = 2;
const roomOf = (...args: Parameters<typeof widthOf>) => parseFloat(widthOf(...args)) - PADDING;

describe("computeDefaultColumnWidth", () => {
  it("takes `@ui.table.width` as it is", () => {
    for (const width of ["500px", "30em", "12rem", "4ch"]) {
      expect(widthOf("text", { width, label: "A long label of this column" })).toBe(width);
    }
  });

  // In em, so that it grows with the text; the numbers are those of a text of 13px.
  it.each([
    ["boolean", {}, "4.9em", 64],
    ["number", {}, "9.6em", 125],
    ["number", { valueKind: "integer" }, "7.8em", 101],
    ["number", { valueKind: "long" }, "7.8em", 101],
    ["number", { identifier: true }, "7.8em", 101],
    ["number", { currencyCode: "EUR" }, "12.1em", 157],
    ["number", { currencyRefField: "currency", valueKind: "integer" }, "12.1em", 157],
    ["date", {}, "12.3em", 160],
    ["relative", {}, "12.3em", 160],
    ["datetime", {}, "16em", 208],
    ["text", {}, "15.4em", 200],
    ["ref", {}, "15.4em", 200],
    ["array", {}, "18.5em", 241],
    ["object", {}, "18.5em", 241],
    ["enum", {}, "12.3em", 160],
    ["a-type-of-the-app", {}, "12.3em", 160],
  ] as const)("%s %j: %s", (type, column, width, px) => {
    expect(widthOf(type, column)).toBe(width);
    expect(Math.round(parseFloat(width) * 13)).toBe(px);
  });

  // The widest digit of the usual monospaced fonts is 0.616em wide.
  it("has room for a number to 1,234,567.00, a whole one and an amount with its currency", () => {
    const digits = (text: string) => text.length * 0.616;
    expect(roomOf("number")).toBeGreaterThan(digits("1,234,567.00"));
    expect(roomOf("number", { valueKind: "integer" })).toBeGreaterThan(digits("1,234,567"));
    expect(roomOf("number", { currencyCode: "CHF" })).toBeGreaterThan(digits("CHF 1,234,567.00"));
  });

  it("follows `@expect.maxLength`, between a floor and the upper bound", () => {
    expect(widthOf("text", { maxLen: 20 })).toBe("14.5em");
    expect(widthOf("text", { maxLen: 1 })).toBe("7.4em");
    expect(widthOf("text", { maxLen: 1000 })).toBe(`${MAX_DEFAULT_COLUMN_WIDTH_EM}em`);
  });

  it("follows the longest label of a value; that of an enum has room for a status badge", () => {
    expect(widthOf("boolean", { options: labels("Yes", "No") })).toBe("4.9em");
    expect(widthOf("boolean", { options: labels("Enabled", "Disabled") })).toBe("7.2em");
    expect(widthOf("enum", { options: labels("open") })).toBe("7.4em");
    expect(widthOf("enum", { options: labels("pending", "processing") })).toBe("9.9em");
    expect(widthOf("enum", { options: labels("this-is-the-longest-option-label") })).toBe("23.4em");
  });

  it("shows the label of the header whole, whatever the type", () => {
    expect(widthOf("boolean", { label: "Channel" })).toBe("8em");
    expect(widthOf("boolean", { label: "Currency", options: labels("Yes", "No") })).toBe("8.7em");
    expect(widthOf("number", { label: "Quantity ordered" })).toBe("13.6em");
    expect(widthOf("enum", { label: "Fulfilment status", options: labels("open") })).toBe("14.2em");
    expect(widthOf("text", { maxLen: 20, label: "Name" })).toBe("14.5em");
    expect(widthOf("text", { label: "A very long column label that keeps going on" })).toBe(
      `${MAX_DEFAULT_COLUMN_WIDTH_EM}em`,
    );
  });

  it("a column without a label has the width of its type", () => {
    expect(widthOf("number", { label: undefined })).toBe("9.6em");
  });
});

describe("reconcileColumnWidthDefaults", () => {
  it("seeds `{ w: d, d }` for every column when current is empty", () => {
    const cols = [mockColumn("a", { type: "boolean" }), mockColumn("b", { type: "text" })];
    const result = reconcileColumnWidthDefaults(cols, {});
    expect(result).toEqual({
      a: { w: "4.9em", d: "4.9em" },
      b: { w: "15.4em", d: "15.4em" },
    });
  });

  it("preserves manual `w` while refreshing `d` when the default has changed", () => {
    const cols = [mockColumn("a", { type: "text", maxLen: 30 })]; // d = 20.7em
    const current = { a: { w: "999px", d: "200px" } };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result).toEqual({ a: { w: "999px", d: "20.7em" } });
  });

  it("moves an unresized `w` (equal to the old `d`) to the new default", () => {
    const cols = [mockColumn("a", { type: "text", maxLen: 30 })]; // d = 20.7em
    const current = { a: { w: "200px", d: "200px" } };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result).toEqual({ a: { w: "20.7em", d: "20.7em" } });
  });

  it("returns the same reference when nothing needs to change", () => {
    const cols = [mockColumn("a", { type: "boolean" })];
    const current = { a: { w: "4.9em", d: "4.9em" } };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result).toBe(current);
  });

  it("keeps stale entries for paths no longer in allColumns (reappearance preserves user width)", () => {
    const cols = [mockColumn("a", { type: "boolean" })];
    const current = {
      a: { w: "4.9em", d: "4.9em" },
      removed: { w: "300px", d: "200px" },
    };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result.removed).toEqual({ w: "300px", d: "200px" });
  });
});
