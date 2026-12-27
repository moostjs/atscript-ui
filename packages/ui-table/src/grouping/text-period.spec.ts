import type { ColumnValueKind, PeriodUnit } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import { canBePeriods, textPeriods } from "./text-period";

const read = (values: unknown[], unit: PeriodUnit, max = 60) => {
  const groups = values.map((value) => ({ path: [{ field: "f", value }], totals: {} }));
  const found = textPeriods(groups, unit, max);
  return (
    found && {
      ...found,
      groups: found.groups.map((group) => group.path[0]!.value),
      values: [...found.values.values()],
    }
  );
};

describe("the forms of a period", () => {
  const forms: [PeriodUnit, unknown, first: string, before: unknown][] = [
    ["day", "2026-03-01", "2026-03-01", "2026-02-28"],
    ["day", "20260301", "2026-03-01", "20260228"],
    ["month", "2026-01", "2026-01-01", "2025-12"],
    ["month", "202601", "2026-01-01", "202512"],
    ["month", 202601, "2026-01-01", 202512],
    ["quarter", "2026-Q1", "2026-01-01", "2025-Q4"],
    ["quarter", "2026Q1", "2026-01-01", "2025Q4"],
    ["quarter", "20261", "2026-01-01", "20254"],
    ["year", "2026", "2026-01-01", "2025"],
    ["year", 2026, "2026-01-01", 2025],
  ];
  it.each(forms)("%s %j", (unit, value, first, before) => {
    expect(read([value], unit)).toEqual({
      groups: [first],
      labels: [first],
      values: [value],
      hasGaps: false,
      isCut: false,
    });
    // One between two others is written as they are.
    const earlier = read([before], unit)!.labels[0]!;
    const step = { day: "2026-02-27", month: "2025-11-01", quarter: "2025-07-01", year: "2024" };
    const older = read([before, value], unit)!;
    expect([older.labels, older.values]).toEqual([
      [earlier, first],
      [before, value],
    ]);
    expect(earlier > step[unit as keyof typeof step]).toBe(true);
  });

  it.each<[PeriodUnit, unknown[]]>([
    ["month", ["2026-13", "2026-00", "2026", "2026-1", "Nov 2026", "DE", null, "", true]],
    ["day", ["2026-02-30", "2026-02", "2026-02-01T10:00Z"]],
    ["quarter", ["2026-Q5", "2026-5", "Q1"]],
    ["year", ["26", 2026.5, "2026-01"]],
    ["week", ["2026-W01", "202601"]],
    ["hour", ["2026-01-01T10:00"]],
  ])("%s: none of these is one", (unit, values) => {
    for (const value of values) expect(read([value], unit)).toBeUndefined();
    expect(read([], unit)).toBeUndefined();
  });

  it("by the type of the field", () => {
    const can = (valueKind: ColumnValueKind | undefined, unit: PeriodUnit) =>
      canBePeriods(mockColumn("f", { valueKind }), unit);
    for (const kind of [undefined, "string", "integer", "number"] as const) {
      expect([can(kind, "month"), can(kind, "year"), can(kind, "week")]).toEqual([
        true,
        true,
        false,
      ]);
    }
    expect([can("date", "day"), can("date", "month")]).toEqual([true, false]);
    for (const kind of ["timestamp", "isoDate", "boolean", "decimal"] as const) {
      expect(can(kind, "month")).toBe(false);
    }
  });
});

describe("all periods from the first to the last", () => {
  it("those between are written like the others", () => {
    expect(read(["2025-11", "2026-02"], "month")).toMatchObject({
      groups: ["2025-11-01", "2026-02-01"],
      labels: ["2025-11-01", "2025-12-01", "2026-01-01", "2026-02-01"],
      values: ["2025-11", "2025-12", "2026-01", "2026-02"],
    });
    expect(read([202511, 202601], "month")!.values).toEqual([202511, 202512, 202601]);
    expect(read(["2026-Q1", "2026-Q4"], "quarter")!.values).toEqual([
      "2026-Q1",
      "2026-Q2",
      "2026-Q3",
      "2026-Q4",
    ]);
    // Every day of the calendar, whatever a zone has left out.
    expect(read(["2011-12-29", "2011-12-31"], "day")!.labels).toHaveLength(3);
  });

  it("the last `max` of the calendar, with those between them", () => {
    expect(read(["2025-10", "2025-12", "2026-02"], "month", 3)).toMatchObject({
      groups: ["2025-12-01", "2026-02-01"],
      labels: ["2025-12-01", "2026-01-01", "2026-02-01"],
      isCut: true,
    });
  });

  it("the last one far from all others: only those with rows", () => {
    expect(read(["2026-01", "2026-03", "9999-12"], "month")).toMatchObject({
      labels: ["2026-01-01", "2026-03-01", "9999-12-01"],
      hasGaps: true,
      isCut: false,
    });
    // A wrong first one is only older than the others.
    expect(read(["0001-01", "2026-01", "2026-03"], "month")).toMatchObject({
      hasGaps: false,
      isCut: true,
    });
  });

  it.each<[PeriodUnit, values: string[], first: string]>([
    ["day", ["2025-01-01", "2025-12-30", "2025-12-31"], "2025-11-02"],
    ["month", ["1900-01", "2025-11", "2025-12"], "2021-01-01"],
    ["quarter", ["1900-Q1", "2025-Q3", "2025-Q4"], "2011-01-01"],
    ["year", ["1900", "2025", "2026"], "1967-01-01"],
  ])("the last 60 of the calendar, by %s", (unit, values, first) => {
    const { labels, isCut } = read(values, unit)!;
    expect([labels.length, labels[0], isCut]).toEqual([60, first, true]);
  });

  it("two far apart, few places", () => {
    expect(read(["0001-01", "2026-01", "2026-03"], "month", 2)).toMatchObject({
      labels: ["2026-01-01", "2026-03-01"],
      hasGaps: true,
      isCut: true,
    });
  });

  it("what is none stands behind, as it is; the form of the most counts", () => {
    expect(read(["202512", "2026-01", "2026-02", "open", "", null], "month")).toMatchObject({
      groups: ["2026-01-01", "2026-02-01", "202512", "open", "", null],
      labels: ["2026-01-01", "2026-02-01"],
    });
  });
});
