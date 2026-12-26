import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ColumnDef } from "@atscript/ui";
import { cellCodes, cellDate, formatCellItems, formatCellText, getCellValue } from "./cell-text";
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

  it("a value of another kind is a text in a number column, as in any other", () => {
    const loop: Record<string, unknown> = {};
    loop.a = loop;
    const day = new Date("2026-10-05T10:00:00.000Z");
    const values = [{ a: 1 }, [1, { a: 1 }], day, true, 10n, Number.NaN, loop, Symbol("s")];
    const texts = ['{"a":1}', '1, {"a":1}', `"${day.toISOString()}"`, "Ja", "10", "NaN", "", ""];
    for (const column of [col(), col({ type: "number" })]) {
      expect(values.map((value) => text(column, value, { t: t as never }))).toEqual(texts);
    }
    const money = col({ type: "number", currencyCode: "EUR", unitRefField: "x" });
    expect(text(money, { a: 1 })).toBe('{"a":1}');
    expect(text(money, 10n, { locale: "en" })).toBe("€10.00");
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

  // WHY: the cell read a `.ref` at the row's top level — `price.amount` showed `row.currency`.
  it("reads a nested amount's currency and unit next to it, not at the row's top level", () => {
    const amount = mockColumn("price.amount", {
      type: "number",
      currencyRefField: "currency",
    });
    const row = { currency: "EUR", price: { amount: "10", currency: "USD" } };
    expect(formatCellText(amount, row, { locale: "en" })).toBe("$10.00");
    const weight = mockColumn("pack.weight", { type: "number", unitRefField: "unit" });
    expect(
      formatCellText(weight, { unit: "lb", pack: { weight: 2, unit: "kg" } }, { locale: "en" }),
    ).toBe("2 kg");
  });

  // WHY: money ignored `@db.column.precision` — a whole-dollar column showed `$12.00`.
  it("money never shows more digits than its declared storage scale; stored digits all show", () => {
    const money = (currencyCode: string, precisionScale?: number) =>
      col({ type: "number", currencyCode, precisionScale });
    expect(text(money("USD", 0), "12", { locale: "en" })).toBe("$12");
    expect(text(money("KWD", 2), "1.2", { locale: "en" })).toBe("KWD\u00a01.20");
    // the currency's digits pad, a stored digit past them still shows
    expect(text(money("USD", 4), "12.3", { locale: "en" })).toBe("$12.30");
    expect(text(money("USD", 4), "0.1234", { locale: "en" })).toBe("$0.1234");
    expect(text(money("JPY", 2), "1234.50", { locale: "en" })).toBe("¥1,234.50");
    expect(text(money("USD"), "12.505", { locale: "en" })).toBe("$12.505");
    // forints are typed with two decimals and written without them, as people do
    expect(text(money("HUF", 2), "1234", { locale: "en" })).toBe("Ft\u00a01,234");
    expect(text(money("HUF", 2), "1234.5", { locale: "en" })).toBe("Ft\u00a01,234.5");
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

  // WHY: a cell read any value at the epoch as no date — the calendar date `1970-01-01` (a real
  // day) showed empty. Only the epoch instant (`0`, an unset numeric timestamp) is none (`toDate`).
  it("the calendar date 1970-01-01 is a date; the epoch instant is none", () => {
    expect(text(col({ type: "date" }), "1970-01-01", { locale: "en-US" })).toBe("Jan 01, 1970");
    expect(cellDate("1970-01-01")?.getTime()).toBe(0);
    expect(cellDate(0)).toBeUndefined();
  });

  // WHY: a date-only text was read as UTC midnight and shown in the cell zone — west of UTC,
  // the day before. A calendar date is the same day in every zone; a value with a time follows it.
  it("a date-only value shows its calendar day in every zone; a value with a time follows the zone", () => {
    for (const timeZone of ["America/New_York", "Asia/Tokyo"]) {
      for (const v of ["2026-10-05", "10/05/2026", "05-10-2026", "5 October 2026"]) {
        expect(text(col({ type: "date" }), v, { locale: "en-US", timeZone })).toBe("Oct 05, 2026");
      }
      expect(text(col({ type: "datetime" }), "2026-10-05", { locale: "en-GB", timeZone })).toBe(
        "05 Oct 2026, 00:00",
      );
    }
    const at = "2026-10-05T23:30:00.000Z";
    expect(text(col({ type: "date" }), at, { locale: "en-US", timeZone: "Asia/Tokyo" })).toBe(
      "Oct 06, 2026",
    );
    expect(text(col({ type: "date" }), at, { locale: "en-US", timeZone: "America/New_York" })).toBe(
      "Oct 05, 2026",
    );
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
    const same = { valueText: () => ({ text: "BER", arrangement: "textKey" as const }) };
    expect([text(col(), "BER", same), formatCellItems(c, { x: ["BER"] }, same)]).toEqual([
      "BER",
      ["BER"],
    ]);
    expect(formatCellItems(c, { x: [] })).toBeUndefined();
    expect(formatCellItems(c, { x: [{ a: 1 }] })).toBeUndefined();
    expect(formatCellItems(c, { x: "a" })).toBeUndefined();
  });
});

describe.each(["America/New_York", "Asia/Tokyo"])("formatCellText — date-only, TZ=%s", (zone) => {
  // the runtime's own zone
  beforeAll(() => vi.stubEnv("TZ", zone));
  afterAll(() => vi.unstubAllEnvs());

  it("without a cell zone, a date-only value is still its calendar day", () => {
    expect(text(col({ type: "date" }), "2026-10-05", { locale: "en-US" })).toBe("Oct 05, 2026");
    expect(cellDate("2026-10-05")?.toISOString()).toBe("2026-10-05T00:00:00.000Z");
  });
});
