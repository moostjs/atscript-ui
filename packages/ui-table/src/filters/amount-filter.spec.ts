import { afterEach, describe, expect, it, vi } from "vitest";
import type { ColumnDef } from "@atscript/ui";
import { mockIntlDigits } from "../../../ui/src/__tests__/other-intl";
import { mockColumn } from "../__tests__/helpers";
import { formatCellItems, formatCellText } from "../cells/cell-text";
import { resolveExportValue } from "../export/export-value";
import { amountFilterDigits } from "./amount-filter";
import { columnFilterConditions, isColumnFilterable } from "./column-filter";
import { parseColumnFilterInput } from "./filter-input-format";
import type { FieldFilters, FilterCondition } from "./filter-types";
import { formatColumnCondition, formatColumnValue } from "./temporal-format";
import { createColumnValueEncoder } from "./value-encoder";

const col = (overrides: Partial<ColumnDef> = {}) =>
  mockColumn("total", { type: "number", valueKind: "integer", minor: true, ...overrides });
const euros = col({ currencyCode: "EUR", minorDigits: 2 });
const exact = col({ currencyCode: "BTC", minorDigits: 8, valueKind: "long" });
/** The currency of each row. */
const mixed = col({ currencyRefField: "currency", nullable: true });
afterEach(() => vi.restoreAllMocks());

describe.each([["this browser"], ["one with other digits in Intl"]])("cells in %s", (browser) => {
  const text = (column: ColumnDef, row: Record<string, unknown>, locale = "en-US") => {
    if (browser !== "this browser") mockIntlDigits(5);
    return formatCellText(column, row, { locale }).replaceAll("\u00a0", " ");
  };

  it("show the main unit, with the digits of the currency", () => {
    expect(text(euros, { total: 1999 })).toBe("€19.99");
    expect(text(euros, { total: -5 })).toBe("-€0.05");
    expect(text(euros, { total: 199900 }, "de-DE")).toBe("1.999,00 €");
    expect(text(exact, { total: "9223372036854775807" })).toBe("BTC 92,233,720,368.54775807");
  });

  // WHY: a rounded average is another amount.
  it("an average keeps what it has beyond the smallest unit", () => {
    expect(text(euros, { total: 1999.5 })).toBe("€19.995");
  });

  it("the same number in three currencies, and as it is stored without one", () => {
    const shown = ["EUR", "JPY", "KWD", "HUF"].map((currency) =>
      text(mixed, { currency, total: "1999" }),
    );
    expect(shown).toEqual(["€19.99", "¥1,999", "KWD 1.999", "Ft 19.99"]);
    expect(text(mixed, { total: 1999 })).toBe("1999");
    expect(text(mixed, { currency: "BTC", total: 1999 })).toBe("1999");
  });

  it("each item of a list", () => {
    const list = { ...euros, type: "array" };
    expect(text(list, { total: [100, 250] })).toBe("€1.00, €2.50");
    expect(formatCellItems(list, { total: [100] }, { locale: "en-US" })).toEqual(["€1.00"]);
  });
});

describe("the export", () => {
  it("has the number in the main unit, exact and without the currency", () => {
    expect(resolveExportValue(euros, { total: 1950 })).toBe("19.50");
    expect(resolveExportValue(exact, { total: "1" })).toBe("0.00000001");
    expect(resolveExportValue(mixed, { currency: "JPY", total: 1950 })).toBe("1950");
    expect(resolveExportValue(mixed, { total: 1950 })).toBe(1950);
    expect(resolveExportValue(euros, { total: null })).toBeNull();
  });
});

describe("a typed filter", () => {
  const typed = (text: string, column: ColumnDef) => parseColumnFilterInput(text, column);

  it("is in the main unit, its condition in the stored one", () => {
    expect(typed(">=19.99", euros)).toEqual({ type: "gte", value: [1999] });
    expect(typed("10...20", euros)).toEqual({ type: "bw", value: [1000, 2000] });
    expect(typed("-0.05", euros)).toEqual({ type: "eq", value: [-5] });
    expect(typed("0.00000001", exact)).toEqual({ type: "eq", value: ["1"] });
  });

  // WHY: a cut or rounded limit finds other rows than the typed one.
  it("with too many digits is none", () => {
    expect(typed("19.999", euros)).toBeUndefined();
    expect(typed("1999.5", col({ currencyCode: "JPY", minorDigits: 0 }))).toBeUndefined();
    expect(typed("1e3", euros)).toBeUndefined();
    expect(typed("99999999999999999", euros)).toBeUndefined();
  });

  it("shows again as it was typed", () => {
    const chip = (type: FilterCondition["type"], ...value: (string | number)[]) =>
      formatColumnCondition(euros, { type, value });
    expect(chip("gte", 1999)).toBe(">=19.99");
    expect(chip("bw", 1000, 2050)).toBe("10.00...20.50");
    expect(chip("eq", 1999)).toBe("19.99");
    expect(chip("null")).toBe("<empty>");
    expect(formatColumnValue(euros, 1999)).toBe("19.99");
    expect(formatColumnValue(mixed, 1999)).toBeUndefined();
  });

  it("goes to the server as the stored number, also that of an address", () => {
    const encode = createColumnValueEncoder([euros, { ...exact, path: "coins" }]);
    expect(encode("total", { type: "gte", value: ["1999"] })).toEqual({ total: { $gte: 1999 } });
    expect(encode("coins", { type: "eq", value: [1] })).toEqual({ coins: "1" });
  });
});

describe("amounts in several currencies", () => {
  // WHY: "more than 20" would mean 20.00 euros and 20 yen in one filter.
  it("take only `empty` and `not empty`, and stay in the list of filters", () => {
    expect(columnFilterConditions(mixed)).toEqual(["null", "notNull"]);
    expect(parseColumnFilterInput(">20", mixed)).toBeUndefined();
    expect(parseColumnFilterInput("<empty>", mixed)).toEqual({ type: "null", value: [] });
    const required = { ...mixed, nullable: false };
    expect(columnFilterConditions(required)).toEqual([]);
    expect(isColumnFilterable(required)).toBe(true);
    expect(isColumnFilterable({ ...required, filterable: false })).toBe(false);
  });

  const digits = (filters: FieldFilters = {}, exprs: object[] = [], column = mixed) =>
    amountFilterDigits(column, { tableDef: null, filters, exprs: exprs as never });
  const eq = (value: string): FilterCondition => ({ type: "eq", value: [value] });

  it("have the digits of the one currency the table is filtered by", () => {
    expect(digits()).toBeUndefined();
    expect(digits({ currency: [eq("EUR")] })).toBe(2);
    expect(digits({ currency: [eq("KWD")] })).toBe(3);
    // several with the same digits
    expect(digits({ currency: [eq("EUR"), eq("USD")] })).toBe(2);
    expect(digits({ currency: [eq("EUR"), eq("JPY")] })).toBeUndefined();
    expect(digits({ currency: [eq("BTC")] })).toBeUndefined();
    expect(digits({ currency: [{ type: "ne", value: ["JPY"] }] })).toBeUndefined();
    expect(digits({ currency: [eq("EUR"), { type: "ne", value: ["JPY"] }] })).toBe(2);
    expect(digits({ currency: [eq("EUR"), { type: "null", value: [] }] })).toBeUndefined();
  });

  // Text typed into the filter of a text field is "contains".
  it("a whole code typed into the filter of the currency counts, a part of one does not", () => {
    expect(digits({ currency: [{ type: "contains", value: ["eur"] }] })).toBe(2);
    expect(digits({ currency: [{ type: "contains", value: ["EU"] }] })).toBeUndefined();
    expect(digits({ currency: [{ type: "gt", value: ["EUR"] }] })).toBeUndefined();
  });

  it("a filter of the app or of the address counts too", () => {
    expect(digits({}, [{ currency: "JPY" }])).toBe(0);
    expect(digits({}, [{ currency: { $in: ["EUR", "CHF"] } }])).toBe(2);
    expect(digits({}, [{ $and: [{ open: true }, { currency: { $eq: "KWD" } }] }])).toBe(3);
    expect(digits({}, [{ $or: [{ currency: "EUR" }, { currency: "USD" }] }])).toBe(2);
    expect(digits({}, [{ $or: [{ currency: "EUR" }, { open: true }] }])).toBeUndefined();
    expect(digits({}, [{ currency: { $ne: "EUR" } }])).toBeUndefined();
    const both = { currency: { $in: ["EUR", "JPY"] } };
    expect(digits({}, [{ $and: [both, { currency: "JPY" }] }])).toBe(0);
    expect(digits({}, [{ $or: [{ currency: "EUR" }, { currency: null }] }])).toBeUndefined();
  });

  it("the currency next to a nested amount is the one that counts", () => {
    const nested = { ...mixed, path: "price.amount" };
    expect(digits({ currency: [eq("EUR")] }, [], nested)).toBeUndefined();
    expect(digits({ "price.currency": [eq("EUR")] }, [], nested)).toBe(2);
  });

  it("digits of the model need no filter", () => {
    expect(digits({}, [], { ...mixed, minorDigits: 8 })).toBe(8);
  });
});
