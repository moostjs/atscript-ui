import { describe, expect, it } from "vitest";
import type { ColumnDef } from "@atscript/ui";
import { mockColumn } from "../__tests__/helpers";
import { exportReader } from "./export-value";
import { exportParts, exportValuesOf, type ExportValue, type ExportValues } from "./export-values";

const customer = (label = "Customer") =>
  mockColumn("customerId", { label, valueHelpInfo: { url: "/customers" } as never });
const valueText = (_column: unknown, code: unknown) =>
  code === 8 ? ({ text: "Customer 8", arrangement: "textKey" } as const) : undefined;
const written = (column: ColumnDef, value: unknown, as: ExportValue, rest: object = {}) =>
  exportReader(column, { valueText }, as)({ [column.path]: value, ...rest });

describe("exportValuesOf", () => {
  it("one for all, by path, or several; what it does not know is a cell", () => {
    expect(exportValuesOf(undefined, "a")).toEqual(["cell"]);
    expect(exportValuesOf("raw", "a")).toEqual(["raw"]);
    expect(exportValuesOf({ a: "label" }, "a")).toEqual(["label"]);
    expect(exportValuesOf({ a: "label" }, "b")).toEqual(["cell"]);
    expect(exportValuesOf({ a: ["raw", "label", "raw"] }, "a")).toEqual(["raw", "label"]);
    for (const kept of [{ a: [] }, { a: "id" }, "all", null] as unknown as ExportValues[]) {
      expect(exportValuesOf(kept, "a")).toEqual(["cell"]);
    }
  });
});

describe("the headings", () => {
  const heads = (column: ColumnDef, values: readonly ExportValue[]) =>
    exportParts(column, { [column.path]: values }).map(({ label }) => label);

  it("the key of a reference beside its text", () => {
    expect(heads(customer(), ["raw", "label"])).toEqual(["Customer ID", "Customer"]);
    expect(heads(customer("Customer Id"), ["raw", "label"])).toEqual(["Customer Id", "Customer"]);
    expect(heads(customer(), ["cell", "label"])).toEqual(["Customer", "Customer (text)"]);
  });

  it("any other value, and one alone", () => {
    const options = [{ key: "paid", label: "Paid" }];
    const status = mockColumn("status", { label: "Status", options });
    expect(heads(status, ["cell", "raw"])).toEqual(["Status", "Status code"]);
    expect(heads(status, ["raw"])).toEqual(["Status"]);
    expect(heads(mockColumn("fee"), ["cell", "raw"])).toEqual(["fee", "fee (stored value)"]);
    expect(heads(customer(), ["raw"])).toEqual(["Customer ID"]);
    expect(heads(customer("Customer Id"), ["raw"])).toEqual(["Customer Id"]);
  });
});

describe("exportReader", () => {
  it("a reference: the text with its key, the text, the key", () => {
    expect(written(customer(), 8, "cell")).toBe("Customer 8 (8)");
    expect(written(customer(), 8, "label")).toBe("Customer 8");
    expect(written(customer(), 8, "raw")).toBe(8);
    // Without a text its key, as in the table.
    expect(written(customer(), 9, "label")).toBe(9);
    expect(written(customer(), [8, 9], "label")).toBe("Customer 8, 9");
    expect(written(customer(), [8, 9], "raw")).toBe("8, 9");
    const city = mockColumn("city", { valueLabel: { path: "name", arrangement: "keyText" } });
    expect(written(city, "BER", "label", { name: "Berlin" })).toBe("Berlin");
  });

  it("a fixed value, a boolean and an amount in cents", () => {
    const status = mockColumn("status", { options: [{ key: "paid", label: "Paid" }] });
    expect(written(status, "paid", "label")).toBe("Paid");
    expect(written(status, "paid", "raw")).toBe("paid");
    expect(written(mockColumn("x"), true, "label")).toBe("Yes");
    expect(written(mockColumn("x"), true, "raw")).toBe(true);
    const fee = mockColumn("fee", {
      type: "number",
      valueKind: "integer",
      minor: true,
      currencyRefField: "currency",
    });
    expect(written(fee, 1999, "label", { currency: "EUR" })).toBe("19.99");
    expect(written(fee, 1999, "raw", { currency: "EUR" })).toBe(1999);
    expect(written(fee, null, "raw")).toBeNull();
    expect(written(mockColumn("x"), { a: 1 }, "raw")).toBe('{"a":1}');
  });

  it("a moment is milliseconds only as it is stored", () => {
    const paidAt = mockColumn("paidAt", { type: "datetime", valueKind: "timestamp" });
    const at = Date.UTC(2026, 9, 5, 12, 30);
    const read = (as: ExportValue) => exportReader(paidAt, { timeZone: "UTC" }, as)({ paidAt: at });
    expect([read("cell"), read("label"), read("raw")]).toEqual([
      "2026-10-05 12:30",
      "2026-10-05 12:30",
      at,
    ]);
  });
});
