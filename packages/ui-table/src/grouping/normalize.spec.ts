import type { ColumnDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import { defaultTotals, resolveGrouping, ROW_COUNT, sameGrouping, totalFnsOf } from "./normalize";
import type { GroupingSource } from "./types";

const measure = (path: string, over?: Partial<ColumnDef>) =>
  mockColumn(path, { type: "number", valueKind: "number", measure: true, total: "sum", ...over });
const dimension = (path: string, over?: Partial<ColumnDef>) =>
  mockColumn(path, { valueKind: "string", dimension: true, ...over });

const source: GroupingSource = {
  columns: [
    dimension("country"),
    dimension("address.city"),
    dimension("soldAt", { valueKind: "timestamp", period: "quarter" }),
    dimension("customerId", { total: "countDistinct" }),
    measure("revenue", { valueKind: "decimal", currencyRefField: "currency" }),
    dimension("currency"),
    measure("price", { total: "avg" }),
    measure("deliveredAt", { valueKind: "timestamp" }),
    measure("weight", { unitRefField: "unit" }),
    mockColumn("unit"),
    mockColumn("note"),
  ],
  totals: {
    fns: ["sum", "avg", "min", "max", "count", "countDistinct"],
    periods: ["day", "month", "quarter", "year"],
  },
};
const resolve = (input: Parameters<typeof resolveGrouping>[0], from = source) =>
  resolveGrouping(input, from);

describe("resolveGrouping", () => {
  it("fills in periods and totals: every column with a total, then the number of rows", () => {
    expect(resolve({ by: ["country", "soldAt"] })).toEqual({
      grouping: {
        by: [{ field: "country" }, { field: "soldAt", period: "quarter" }],
        totals: [
          { fn: "countDistinct", field: "customerId" },
          { fn: "sum", field: "revenue" },
          { fn: "avg", field: "price" },
          // A sum of moments says nothing.
          { fn: "min", field: "deliveredAt" },
          { fn: "count", field: "*" },
        ],
      },
      dropped: null,
    });
  });

  it("a whole grouping comes back the same, without what changes nothing", () => {
    const grouping = {
      by: [
        { field: "soldAt", period: "year" as const },
        { field: "soldAt", period: "month" as const },
      ],
      totals: [{ fn: "max" as const, field: "price" }],
      sort: { total: { fn: "max" as const, field: "price" }, direction: "desc" as const },
    };
    expect(resolve(grouping)).toEqual({ grouping, dropped: null });
    const twice = {
      by: ["country", { field: "country", period: "month" as const }],
      totals: [...grouping.totals, ...grouping.totals],
      sort: { direction: "asc" as const },
    };
    expect(resolve(twice)).toStrictEqual({
      grouping: { by: [{ field: "country" }], totals: grouping.totals },
      dropped: null,
    });
    expect(resolve({ by: [], totals: [] }).grouping).toStrictEqual({ by: [], totals: [] });
  });

  it("leaves out and reports what the user or the database does not have", () => {
    const { grouping, dropped } = resolve({
      by: ["secret", "note", { field: "soldAt", period: "week" }, "country"],
      totals: [
        { fn: "sum", field: "secret" },
        { fn: "sum", field: "customerId" },
        { fn: "sum", field: "*" },
        // Its unit is no dimension: the server refuses it.
        { fn: "sum", field: "weight" },
        { fn: "min", field: "price" },
      ],
      sort: { total: { fn: "sum", field: "secret" }, direction: "desc" },
    });
    expect(grouping).toStrictEqual({
      by: [{ field: "country" }],
      totals: [{ fn: "min", field: "price" }],
    });
    expect(dropped).toEqual({
      by: [{ field: "secret" }, { field: "note" }, { field: "soldAt", period: "week" }],
      totals: [
        { fn: "sum", field: "secret" },
        { fn: "sum", field: "customerId" },
        { fn: "sum", field: "*" },
        { fn: "sum", field: "weight" },
      ],
      sort: { total: { fn: "sum", field: "secret" }, direction: "desc" },
    });
  });

  it("a sort by a total that is not chosen goes, and nothing is missing", () => {
    const totals = [{ fn: "min" as const, field: "price" }];
    for (const total of [ROW_COUNT, { fn: "max" as const, field: "price" }]) {
      expect(resolve({ totals, sort: { total, direction: "desc" } })).toStrictEqual({
        grouping: { by: [], totals },
        dropped: null,
      });
    }
  });

  it("a server without totals has no groups", () => {
    const none = { grouping: { by: [], totals: [] } };
    for (const totals of [undefined, { fns: [], periods: [] }]) {
      expect(resolve({ by: ["country"] }, { ...source, totals })).toMatchObject(none);
    }
  });
});

it("a column has the totals that fit it; a default that is not there gives way", () => {
  const fnsOf = (path: string) =>
    totalFnsOf(
      source.columns.find((c) => c.path === path)!,
      source,
    );
  expect(fnsOf("price")).toEqual(source.totals!.fns);
  expect(fnsOf("deliveredAt")).toEqual(["min", "max", "count", "countDistinct"]);
  expect(fnsOf("customerId")).toEqual(["countDistinct"]);
  expect(fnsOf("note")).toEqual([]);
  const few = { ...source, totals: { fns: ["min" as const], periods: [] } };
  expect(defaultTotals(few).map((t) => `${t.fn} ${t.field}`)).toEqual([
    "min revenue",
    "min price",
    "min deliveredAt",
  ]);
});

it("two groupings are the same when they show the same", () => {
  const a = resolve({ by: ["country"] }).grouping;
  expect(sameGrouping(a, { ...a, sort: { direction: "asc" } })).toBe(true);
  expect(sameGrouping(a, structuredClone(a))).toBe(true);
  expect(sameGrouping(a, { ...a, sort: { direction: "desc" } })).toBe(false);
  expect(sameGrouping(a, { ...a, totals: a.totals.toReversed() })).toBe(false);
  expect(sameGrouping(a, resolve({ by: ["soldAt"] }).grouping)).toBe(false);
});
