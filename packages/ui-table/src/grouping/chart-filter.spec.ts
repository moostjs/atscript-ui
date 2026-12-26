import type { ColumnDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import type { FilterCondition, FilterConditionType } from "../filters/filter-types";
import {
  chosenValues,
  hasRanges,
  isOnePeriod,
  isSameValue,
  rangeConditions,
  rangesOfConditions,
  rangesOfFilter,
  valueConditions,
} from "./chart-filter";
import { periodRange } from "./group-filter";

// The rows these filters find, in a real database: `chart.spec.ts` in `ui-core`.

const berlin = { timeZone: "Europe/Berlin", weekStart: 1 };
const is = (type: FilterConditionType, ...value: FilterCondition["value"]): FilterCondition => ({
  type,
  value,
});
const column = (over: Partial<ColumnDef>) =>
  mockColumn("x", { filterable: true, nullable: true, valueKind: "string", ...over });
const text = column({});
const soldAt = column({ type: "datetime", valueKind: "timestamp" });

describe("a value", () => {
  const kinds: [string, ColumnDef, unknown[]][] = [
    ["text", text, ["DE", "", null, "a,b"]],
    ["number", column({ type: "number", valueKind: "number" }), [0, -1.5, null]],
    ["decimal", column({ type: "number", valueKind: "decimal" }), ["9.50"]],
    ["boolean", column({ type: "boolean", valueKind: "boolean" }), [true, false, null]],
    ["day", column({ type: "date", valueKind: "date" }), ["2026-10-05"]],
    ["instant", column({ type: "datetime", valueKind: "isoDate" }), ["2026-10-05T10:00:00.000Z"]],
  ];
  it.each(kinds)("%s: what is written is read back", (_, col, values) => {
    for (const value of values) {
      expect(chosenValues(col, valueConditions(col, value)!)).toEqual([value]);
    }
  });

  it("without a filter that finds exactly it there is none", () => {
    expect(valueConditions(column({ filterable: false }), "DE")).toBeUndefined();
    expect(valueConditions(column({ nullable: false }), null)).toBeUndefined();
    expect(valueConditions(text, ["a"])).toBeUndefined();
    // Another way to write the time than the one the filter compares with.
    const instant = column({ type: "datetime", valueKind: "isoDate" });
    expect(valueConditions(instant, "2026-10-05T10:00:00Z")).toBeUndefined();
  });

  it("only plain choices are values", () => {
    expect(chosenValues(text, [is("eq", "DE"), is("null"), is("eq", "")])).toEqual(["DE", null]);
    for (const other of [is("contains", "D"), is("ne", "DE"), is("bw", "A", "D"), is("notNull")]) {
      expect(chosenValues(text, [is("eq", "DE"), other])).toBeUndefined();
    }
    expect(chosenValues(column({ type: "date", valueKind: "date" }), [is("eq", "2026-10")])).toBe(
      undefined,
    );
  });

  it("a decimal is the same with other zeros, a text is not", () => {
    const decimal = column({ valueKind: "decimal" });
    expect(isSameValue(decimal, "9.5", "9.50")).toBe(true);
    expect(isSameValue(text, "9.5", "9.50")).toBe(false);
  });
});

describe("a period", () => {
  const write = (label: string, unit: Parameters<typeof periodRange>[1], clock = berlin) =>
    rangeConditions(soldAt, [periodRange(label, unit, clock)], clock);

  it("in the words of the filter bar", () => {
    expect(write("2026-03-01", "month")).toEqual([is("eq", "2026-03")]);
    expect(write("2026-03-29", "day")).toEqual([is("eq", "2026-03-29")]);
    expect(write("2025-12-29", "week")).toEqual([is("bw", "2025-12-29", "2026-01-04")]);
    expect(write("2026-10-01", "quarter")).toEqual([is("bw", "2026-10-01", "2026-12-31")]);
    expect(write("2026-01-01", "year")).toEqual([is("bw", "2026-01-01", "2026-12-31")]);
    expect(write("2026-03-29T03:00", "hour")).toEqual([
      is("bw", "2026-03-29T03:00", "2026-03-29T03:59"),
    ]);
  });

  it("the hour that comes twice has no words", () => {
    expect(write("2026-10-25T02:00", "hour")).toBeUndefined();
    expect(write("2026-10-25T03:00", "hour")).toBeDefined();
  });

  it("is told from other ranges, also in relative words", () => {
    const isMonth = (...conditions: FilterCondition[]) =>
      isOnePeriod(soldAt, conditions, "month", berlin);
    expect(isMonth(is("eq", "2026-03"))).toBe(true);
    expect(isMonth(is("bw", "2026-03-01", "2026-03-31"))).toBe(true);
    expect(isMonth(is("eq", "month"))).toBe(true);
    expect(isMonth(is("eq", "year"))).toBe(false);
    expect(isMonth(is("eq", "2026-03"), is("eq", "2026-05"))).toBe(false);
    expect(isMonth(is("null"))).toBe(false);
    expect(isMonth(is("gte", "2026-03"))).toBe(false);
    const week = [is("bw", "2026-03-02", "2026-03-08")];
    expect(isOnePeriod(soldAt, week, "week", berlin)).toBe(true);
    expect(isOnePeriod(soldAt, week, "week", { ...berlin, weekStart: 7 })).toBe(false);
  });

  it("covers what is all inside", () => {
    const ranges = rangesOfConditions(
      soldAt,
      [is("eq", "2026-03"), is("eq", "2026-04"), is("ne", "2026-04-10")],
      berlin,
    )!;
    expect(ranges).toHaveLength(2);
    expect(hasRanges(ranges, [periodRange("2026-03-01", "month", berlin)])).toBe(true);
    expect(hasRanges(ranges, [periodRange("2026-04-01", "month", berlin)])).toBe(false);
    expect(hasRanges(ranges, [])).toBe(false);
  });

  it("covers a list of times, and all but them", () => {
    const at = column({ type: "number", valueKind: "timestamp" });
    const some = rangesOfConditions(at, [is("eq", 5), is("eq", 9)], berlin)!;
    expect(some).toHaveLength(2);
    expect(rangesOfConditions(at, [is("ne", 5), is("ne", 9)], berlin)).toHaveLength(3);
  });
});

describe("the times a whole filter lets through", () => {
  const ALL = [{ start: -Infinity, end: Infinity }];
  const from = (start: number) => [{ start, end: Infinity }];
  it.each([
    [undefined, ALL],
    [{ country: "DE" }, ALL],
    [{ country: "DE", soldAt: { $gte: 5 } }, from(5)],
    [
      { $and: [{ $or: [{ a: 1 }, { b: 2 }] }, { soldAt: { $gte: 5 } }, { soldAt: { $lt: 9 } }] },
      [{ start: 5, end: 9 }],
    ],
    [
      { $or: [{ soldAt: { $lt: 3 } }, { soldAt: { $gte: 5 } }] },
      [{ start: -Infinity, end: 3 }, ...from(5)],
    ],
    [{ soldAt: { $ne: null } }, ALL],
    // It goes by another field, or by something that is no time.
    [{ $or: [{ country: "DE" }, { soldAt: { $gte: 5 } }] }, undefined],
    [{ $not: { soldAt: { $gte: 5 } } }, undefined],
    [{ soldAt: { $gte: "2026" } }, undefined],
  ])("%j", (filter, ranges) => {
    expect(rangesOfFilter(filter as never, "soldAt")).toEqual(ranges);
  });

  it("dates as text: whole days, and instants in UTC; what the server may read otherwise is not certain", () => {
    const day = (text: string) => Date.parse(`${text}T00:00:00Z`);
    const range = { x: { $gte: "2026-03-01", $lt: "2026-04-01" } };
    const march = [{ start: day("2026-03-01"), end: day("2026-04-01") }];
    expect(rangesOfFilter(range, "x", "date")).toEqual(march);
    expect(rangesOfFilter({ x: { $gt: "2026-02-28", $lte: "2026-03-31" } }, "x", "date")).toEqual(
      march,
    );
    expect(rangesOfFilter({ x: "2026-03-01" }, "x", "date")).toEqual([
      { start: day("2026-03-01"), end: day("2026-03-02") },
    ]);
    // The last day there is means no end.
    expect(rangesOfFilter({ x: { $gte: "2026-03-01", $lte: "9999-12-31" } }, "x", "date")).toEqual([
      { start: day("2026-03-01"), end: Infinity },
    ]);
    expect(rangesOfFilter({ x: { $gte: "2026-03-01T00:00:00.000Z" } }, "x", "isoDate")).toEqual([
      { start: day("2026-03-01"), end: Infinity },
    ]);
    for (const value of ["2026-03-01T00:00:00+01:00", "2026-03-01", "03/01/2026", 5]) {
      expect(rangesOfFilter({ x: { $gte: value } } as never, "x", "isoDate")).toBeUndefined();
    }
    expect(rangesOfFilter({ x: { $gte: "03/01/2026" } }, "x", "date")).toBeUndefined();
  });

  it("conditions that stand beside the filter of the field limit it further", () => {
    const from = [is("gte", "2026-03-01")];
    const until = { x: { $lt: "2026-04-01" } };
    for (const valueKind of ["timestamp", "isoDate", "date"] as const) {
      const own = column({ type: valueKind === "date" ? "date" : "datetime", valueKind });
      const month = rangesOfConditions(own, [is("eq", "2026-03")], berlin);
      expect(month).toHaveLength(1);
      expect(rangesOfConditions(own, from, berlin, [until])).toEqual(month);
    }
  });
});
