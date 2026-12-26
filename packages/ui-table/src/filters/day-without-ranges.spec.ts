import { valuePickerMode, type ColumnDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import { chosenValues, valueConditions } from "../grouping/chart-filter";
import {
  columnDefaultCondition,
  columnFilter,
  columnFilterConditions,
  columnTemporalShortcuts,
  isColumnFilterable,
} from "./column-filter";
import { encodeFilterExpr } from "./encode-expr";
import { parseColumnFilterInput } from "./filter-input-format";
import type { FilterCondition } from "./filter-types";
import { createColumnValueEncoder } from "./value-encoder";

// WHY: SAP services mark a date field "single value" or "multiple values": it takes `$eq` / `$in`,
// and a day sent as `$gte` and `$lt` is refused.

const day = (filterOps?: string[], over: Partial<ColumnDef> = {}) =>
  mockColumn("day", { type: "text", valueKind: "date", nullable: true, filterOps, ...over });
const single = day(["$eq", "$in"]);
const withNot = day(["$eq", "$ne", "$in", "$nin"]);
const ranges = ["$eq", "$ne", "$gt", "$gte", "$lt", "$lte", "$in", "$nin"];
const opts = { timeZone: "Europe/Berlin", now: Date.UTC(2026, 9, 5, 22, 30) };
const sent = (column: ColumnDef, type: FilterCondition["type"], ...value: (string | number)[]) =>
  createColumnValueEncoder([column], opts)("day", { type, value });

describe("a column of days on a server without ranges", () => {
  it("offers what `$eq` and `$ne` say", () => {
    expect(columnFilterConditions(single)).toEqual(["eq"]);
    expect(columnFilterConditions(withNot)).toEqual(["eq", "ne"]);
    expect(columnDefaultCondition(single)).toBe("eq");
    expect(columnFilterConditions(day(["$eq", "$exists"]))).toEqual(["eq", "null", "notNull"]);
    // Half of a range: "on or after" works, "on" needs the day itself.
    expect(columnFilterConditions(day(["$eq", "$gte"]))).toEqual(["eq", "gt", "gte"]);
  });

  it("sends the day itself", () => {
    expect(sent(single, "eq", "2026-10-05")).toEqual({ day: "2026-10-05" });
    expect(sent(withNot, "ne", "2026-10-05")).toEqual({ day: { $ne: "2026-10-05" } });
    // Already the next day in Berlin.
    expect(sent(single, "eq", "today")).toEqual({ day: "2026-10-06" });
    expect(sent(single, "eq", "today-1")).toEqual({ day: "2026-10-05" });
    expect(sent(single, "eq", "2026-10-05T14:30")).toEqual({ day: "2026-10-05" });
    expect(sent(single, "eq", opts.now)).toEqual({ day: "2026-10-06" });
    expect(sent(single, "eq", "9999-12-31")).toEqual({ day: "9999-12-31" });
  });

  it("a month of an address stays a range, which the server refuses in words", () => {
    expect(sent(single, "eq", "2026-10")).toEqual({
      day: { $gte: "2026-10-01", $lt: "2026-11-01" },
    });
  });

  it("a list in a filter of the app stays a list", () => {
    const encode = createColumnValueEncoder([single], opts);
    const expr = { day: { $in: ["2026-10-05", "today"] } } as never;
    expect(encodeFilterExpr(expr, encode, opts.now)).toEqual({
      day: { $in: ["2026-10-05", "2026-10-06"] },
    });
  });

  it("takes a typed day, and no month or comparison", () => {
    const typed = (text: string, column = single) => parseColumnFilterInput(text, column);
    expect(typed("2026-10-05")).toEqual({ type: "eq", value: ["2026-10-05"] });
    expect(typed("=today-1")).toEqual({ type: "eq", value: ["today-1"] });
    for (const text of ["2026-10", "=2026-10", "month", "week-1", "year", ">2026-10-05"]) {
      expect(typed(text)).toBeUndefined();
    }
    expect(typed("2026-10-01...2026-10-05")).toBeUndefined();
    expect(typed("!=2026-10-05")).toBeUndefined();
    expect(typed("!=2026-10-05", withNot)).toEqual({ type: "ne", value: ["2026-10-05"] });
    expect(typed("!=2026-10", withNot)).toBeUndefined();
  });

  it("has the quick filters of a single day", () => {
    const ids = (column: ColumnDef) => columnTemporalShortcuts(column).map(({ id }) => id);
    expect(ids(single)).toEqual(["today", "yesterday"]);
    expect(ids(day(ranges))).toHaveLength(9);
    expect(ids(day())).toHaveLength(9);
    expect(ids(mockColumn("name"))).toEqual([]);
  });

  it("can be chosen in a chart", () => {
    const conditions = valueConditions(single, "2026-10-05")!;
    expect(conditions).toEqual([{ type: "eq", value: ["2026-10-05"] }]);
    expect(chosenValues(single, conditions)).toEqual(["2026-10-05"]);
    expect(chosenValues(single, [{ type: "eq", value: ["today"] }])).toBeUndefined();
  });
});

it("with ranges a day stays a range", () => {
  for (const column of [day(), day(ranges), day(["$eq", "$gte", "$lt"])]) {
    expect(sent(column, "eq", "2026-10-05")).toEqual({
      day: { $gte: "2026-10-05", $lt: "2026-10-06" },
    });
    expect(columnFilterConditions(column)).toEqual(expect.arrayContaining(["eq", "ne", "gte"]));
    expect(parseColumnFilterInput("2026-10", column)).toEqual({ type: "eq", value: ["2026-10"] });
  }
});

it("a moment has no single day: no condition for it; a picker only where a pick is sent as it is", () => {
  const picks = {
    date: "2026-10-05",
    isoDate: "2026-10-05T10:00:00Z",
    timestamp: opts.now,
    number: opts.now,
    integer: opts.now,
    string: "2026-10-05",
  } as const;
  const info = { url: "/t", targetField: "day" };
  const sources = [{ distinct: { url: "/t", field: "day" } }, { valueHelpInfo: info }];
  for (const [kind, pick] of Object.entries(picks)) {
    for (const type of ["text", "date", "datetime", "number"]) {
      for (const source of sources) {
        const valueKind = kind as keyof typeof picks;
        const column = day(["$eq", "$in"], { type, valueKind, ...source });
        const at = `${kind} as ${type}, ${Object.keys(source)[0]}`;
        const { encoding, conditions } = columnFilter(column);
        const isMoment = ["epoch", "iso", "dateText"].includes(encoding!);
        expect([at, conditions.includes("eq")]).toEqual([at, !isMoment]);
        expect([at, isColumnFilterable(column)]).toEqual([at, !isMoment]);
        // As the query sends it: without an encoding of its own the value stays as it is.
        const expr = sent(column, "eq", pick) as { day: unknown } | undefined;
        const isRange = typeof expr?.day === "object";
        expect([at, valuePickerMode(column) !== undefined]).toEqual([at, !isRange]);
      }
    }
  }
});
