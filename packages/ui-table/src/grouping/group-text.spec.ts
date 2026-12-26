import type { ColumnDef, PeriodUnit, TotalFn } from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import { formatCellText } from "../cells/cell-text";
import { changeText, groupText, totalText } from "./group-text";

const TEXTS: Record<string, string> = {
  UI_FILTER_EMPTY: "empty",
  UI_GROUP_EMPTY_TEXT: "(empty text)",
  UI_GROUP_WEEK: "Week of {date}",
  UI_GROUP_QUARTER: "Q{quarter} {year}",
  UI_YES: "Yes",
};
const t = (id: string, params: Record<string, unknown> = {}) =>
  (TEXTS[id] ?? id).replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
const opts = { locale: "en-US", timeZone: "America/New_York", t };

describe("groupText", () => {
  const period = (value: unknown, unit: PeriodUnit, locale = "en-US") =>
    groupText({ field: "soldAt", period: unit, value }, undefined, { ...opts, locale });

  it.each<[PeriodUnit, string, string]>([
    ["hour", "2026-03-29T14:00", "Mar 29, 2026, 14:00"],
    ["day", "2026-03-01", "Mar 1, 2026"],
    ["week", "2026-12-28", "Week of Dec 28, 2026"],
    ["month", "2026-03-01", "March 2026"],
    ["quarter", "2026-10-01", "Q4 2026"],
    ["year", "2026-01-01", "2026"],
  ])("a period, whatever the zone of the table: %s", (unit, value, text) => {
    expect(period(value, unit)).toBe(text);
  });

  it("in the language, the empty group, and what is no period", () => {
    expect(period("2026-03-01", "month", "de-DE")).toBe("März 2026");
    expect(period(null, "month")).toBe("empty");
    expect(period("soon", "month")).toBe("soon");
  });

  it("a value as its cells show it", () => {
    const text = (value: unknown, over: Partial<ColumnDef>) =>
      groupText({ field: "a.b", value }, mockColumn("a.b", over), opts);
    expect(text("de", { options: [{ key: "de", label: "Germany" }] })).toBe("Germany");
    expect(text(true, { type: "boolean" })).toBe("Yes");
    expect(text(0, { type: "number" })).toBe("0");
    expect(text("", {})).toBe("(empty text)");
    expect(text(null, {})).toBe("empty");
    expect(text("C1", { valueLabel: { path: "name", arrangement: "textKey" } })).toBe("C1");
  });

  it("a code reads like in its cell: the arrangement of the field goes before that of the dictionary", () => {
    const valueText = (_: unknown, code: unknown) =>
      code === "DE" ? { text: "Germany", arrangement: "keyText" as const } : undefined;
    const cases: [ColumnDef["valueLabel"], string][] = [
      [undefined, "DE (Germany)"],
      [{ path: "countryName", arrangement: "text" }, "Germany"],
      [{ path: "countryName", arrangement: "textKey" }, "Germany (DE)"],
    ];
    for (const [valueLabel, shown] of cases) {
      const column = mockColumn("country", { valueLabel });
      const withText = { ...opts, valueText };
      const group = (value: string) => groupText({ field: "country", value }, column, withText);
      expect(group("DE")).toBe(shown);
      expect(group("XX")).toBe("XX");
      if (!valueLabel) continue;
      const row = { country: "DE", countryName: "Germany" };
      expect(formatCellText(column, row, withText)).toBe(shown);
    }
    // An option comes before both, as in the cell, and asks for no text.
    const options = [{ key: "DE", label: "Home" }];
    const column = mockColumn("country", {
      options,
      valueLabel: { path: "name", arrangement: "text" },
    });
    const asked = vi.fn(valueText);
    expect(
      groupText({ field: "country", value: "DE" }, column, { ...opts, valueText: asked }),
    ).toBe("Home");
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("totalText", () => {
  const text = (fn: TotalFn, value: unknown, over: Partial<ColumnDef>, refs?: object) =>
    totalText(
      { fn, field: "total" },
      mockColumn("total", { type: "number", valueKind: "number", ...over }),
      { value, refs: refs as Record<string, unknown> },
      opts,
    );
  const cents = { valueKind: "integer", minor: true, currencyRefField: "currency" } as const;
  const decimal = { valueKind: "decimal", precisionScale: 2 } as const;

  it("sums in their own currency and unit, exact ones without a number in between", () => {
    expect(text("sum", 123450, cents, { currency: "EUR" })).toBe("€1,234.50");
    expect(text("sum", 1234, cents, { currency: "JPY" })).toBe("¥1,234");
    expect(text("sum", 1234, cents, { currency: null })).toBe("1,234");
    expect(
      text("sum", "90071992547409931", { ...cents, valueKind: "long" }, { currency: "EUR" }),
    ).toBe("€900,719,925,474,099.31");
    expect(text("sum", "12345678901234567890.1", decimal)).toBe("12,345,678,901,234,567,890.10");
    expect(text("sum", 1.5, { unitRefField: "unit" }, { unit: "kg" })).toBe("1.5 kg");
    expect(text("sum", 0.1 + 0.2, {})).toBe("0.3");
  });

  it("an average has the digits of its column, else as many as say something", () => {
    expect(text("avg", 1999.3333333333333, cents, { currency: "EUR" })).toBe("€19.99");
    expect(text("avg", "1999.5000", { ...cents, valueKind: "long" }, { currency: "EUR" })).toBe(
      "€20.00",
    );
    expect(text("avg", "-0.12500", decimal)).toBe("-0.13");
    expect(text("avg", "9007199254740993.4567", decimal)).toBe("9,007,199,254,740,993.46");
    expect(text("avg", 12.3456, {})).toBe("12.35");
    expect(text("avg", 100.001, {})).toBe("100");
    expect(text("avg", 0.0012345, {})).toBe("0.00123");
    expect(text("avg", 1e-7, {})).toBe("0.0000001");
    expect(text("avg", 0, {})).toBe("0");
    expect(text("avg", 7, {})).toBe("7");
  });

  it("counts are plain numbers, a total without a value is empty", () => {
    expect(text("count", 1234, cents, { currency: "EUR" })).toBe("1,234");
    expect(totalText({ fn: "count", field: "*" }, undefined, { value: 5 }, opts)).toBe("5");
    expect(text("sum", null, cents)).toBe("");
  });

  it("the first and last of a moment is a date", () => {
    const at = { type: "date", valueKind: "timestamp" } as const;
    expect(text("max", Date.UTC(2026, 2, 5, 12), at)).toBe("Mar 05, 2026");
  });
});

it("a change has its sign, and none when it is nothing in the digits shown", () => {
  const change = (value: number, over?: Partial<ColumnDef>, refs?: Record<string, unknown>) => {
    const column = over && mockColumn("amount", { type: "number", valueKind: "number", ...over });
    const total = { fn: column ? ("sum" as const) : ("count" as const), field: "amount" };
    return changeText(total, column, { value, refs }, opts);
  };
  const money = { currencyRefField: "currency" };
  expect(change(1234, money, { currency: "EUR" })).toBe("+€1,234.00");
  expect(change(-1234.567, money, { currency: "EUR" })).toBe("-€1,234.57");
  expect(change(0.001, money, { currency: "EUR" })).toBe("€0.00");
  expect(change(-0.001, money, { currency: "EUR" })).toBe("€0.00");
  expect(change(199.6, { ...money, minor: true }, { currency: "EUR" })).toBe("+€2.00");
  expect(change(1.5, { unitRefField: "unit" }, { unit: "kg" })).toBe("+1.5 kg");
  expect(change(10 / 3)).toBe("+3.33");
  expect(change(-2)).toBe("-2");
  expect(change(0)).toBe("0");
  for (const value of [-0.00105, 0.004, 1e-9, -1e-30]) {
    expect(change(value)).toBe("0");
    expect(change(value, {})).toBe("0");
    expect(change(value, { unitRefField: "unit" }, { unit: "kg" })).toBe("0 kg");
    expect(change(value, money, { currency: "EUR" })).toBe("€0.00");
    expect(change(value, { ...money, minor: true }, { currency: "EUR" })).toBe("€0.00");
    expect(change(value, { ...money, minor: true }, { currency: "JPY" })).toBe("¥0");
    expect(change(value, { ...money, minor: true }, { currency: null })).toBe("0");
  }
  expect(change(-0.005)).toBe("-0.01");
  expect(change(0.00105, { precisionScale: 4 })).toBe("+0.0011");
  expect(change(0.00001, { precisionScale: 4 })).toBe("0.0000");
});
