import type { ColumnDef } from "@atscript/ui";
import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import {
  canReverse,
  loadTotals,
  planTotals,
  totalSortIssue,
  type TotalsInput,
  type TotalsSource,
} from "./totals-query";

// The numbers against a real database: `totals-db.spec.ts` in `ui-core`.

const amount = (path: string, over?: Partial<ColumnDef>) =>
  mockColumn(path, { valueKind: "decimal", measure: true, currencyRefField: "currency", ...over });
const source: TotalsSource = {
  flatMap: new Map(),
  columns: [
    mockColumn("city"),
    mockColumn("rate", { valueKind: "decimal" }),
    mockColumn("currency"),
    mockColumn("unit"),
    amount("revenue"),
    amount("price", { unitRefField: "unit" }),
    amount("weight", { currencyRefField: undefined, unitRefField: "unit" }),
    amount("order.total"),
    mockColumn("order.currency"),
    amount("a.b", { currencyRefField: undefined }),
    amount("a_b", { currencyRefField: undefined }),
    mockColumn("Sum_A_B"),
  ],
};
const input = (over: Partial<TotalsInput>): TotalsInput => ({ scope: {}, totals: [], ...over });
const COUNT = { fn: "count" as const, field: "*" };
const REVENUE = { fn: "sum" as const, field: "revenue" };

describe("the queries", () => {
  it("names are stable, valid, and none is that of a field", () => {
    const plan = planTotals(
      source,
      input({ totals: ["a.b", "a_b"].map((field) => ({ fn: "sum", field })) }),
    );
    expect(plan.first!.controls.$select).toEqual([
      { $fn: "sum", $field: "a.b", $as: "sum_a_b_2" },
      { $fn: "sum", $field: "a_b", $as: "sum_a_b_3" },
    ]);
  });

  it("search, its index, the path above, the clock and one group more go with the query", () => {
    const { first } = planTotals(
      source,
      input({
        scope: { filter: { rate: { $gt: "1" } }, search: "tea", index: "main" },
        totals: [COUNT],
        by: { field: "soldAt", period: "week" },
        parent: [{ field: "city", value: null }],
        sort: { total: COUNT, direction: "desc" },
        limit: 10,
        skip: 20,
        clock: { timeZone: "Europe/Berlin", weekStart: 7 },
      }),
    );
    expect(first).toEqual({
      filter: { $and: [{ rate: { $gt: "1" } }, { city: { $exists: false } }] },
      controls: {
        $groupBy: ["by_week_soldAt"],
        $select: [
          {
            $bucket: "week",
            $field: "soldAt",
            $tz: "Europe/Berlin",
            $weekStart: "sun",
            $as: "by_week_soldAt",
          },
          { $fn: "count", $field: "*", $as: "count_rows" },
        ],
        $sort: { count_rows: -1, by_week_soldAt: 1 },
        $limit: 11,
        $skip: 20,
        $search: "tea",
        $index: "main",
      },
    });
    expect(Object.keys(first!.controls.$sort!)).toEqual(["count_rows", "by_week_soldAt"]);
  });

  it("a query for each kind of currency and unit, and only for the groups of the page", () => {
    const totals = ["revenue", "price", "weight", "order.total"].map((field) => ({
      fn: "avg" as const,
      field,
    }));
    const plan = planTotals(source, input({ totals: [COUNT, ...totals], by: { field: "city" } }));
    const { groups } = plan.readFirst([{ city: null }, { city: "Bonn" }, { city: "Ulm" }]);
    const rest = plan.rest(groups);
    expect(rest.map((q) => q.controls.$groupBy)).toEqual([
      ["city", "currency"],
      ["city", "currency", "unit"],
      ["city", "unit"],
      ["city", "order.currency"],
    ]);
    expect(rest[0]!.filter).toEqual({
      $or: [{ city: { $in: ["Bonn", "Ulm"] } }, { city: { $exists: false } }],
    });
    expect(rest[0]!.controls.$sort).toEqual({ city: 1, currency: 1 });
  });
});

describe("the amounts of periods", () => {
  const from = Date.parse("2026-01-01T00:00:00Z");
  const [february, march] = ["2026-02-01", "2026-03-01"].map((day) => Date.parse(day));
  const year = { soldAt: { $gte: from, $lt: march } };
  const filterOf = (filter: FilterExpr | undefined, months: string[]) => {
    const by = { field: "soldAt", period: "month" } as const;
    const plan = planTotals(
      source,
      input({ scope: { filter }, totals: [REVENUE], by, clock: { timeZone: "UTC" } }),
    );
    const groups = months.map((value) => ({ path: [{ ...by, value }], totals: {} }));
    return plan.rest(groups)[0]!.filter;
  };

  it("the range of the filter does not stand there twice", () => {
    const all = ["2026-01-01", "2026-02-01"];
    expect(filterOf(year, all)).toEqual(year);
    const both = { $and: [{ city: "Rome" }, year] } as FilterExpr;
    expect(filterOf(both, all)).toEqual(both);
  });
  it("another one does: only the groups of the page are asked for", () => {
    const late = { soldAt: { $gte: february, $lt: march } };
    expect(filterOf(year, ["2026-02-01"])).toEqual({ $and: [year, late] });
    expect(filterOf(undefined, ["2026-02-01"])).toEqual(late);
    // One of several that may hold is no condition for all rows.
    const either = { $or: [late, { city: "Rome" }] } as FilterExpr;
    expect(filterOf(either, ["2026-02-01"])).toEqual({ $and: [either, late] });
  });
});

describe("totalSortIssue", () => {
  const issue = (filter: object | undefined, over = {}, field = "revenue") =>
    totalSortIssue(source, { fn: "sum", field }, { scope: { filter }, ...over });

  it("an amount needs one currency, by the filter, a group above or what the rows show", () => {
    expect(issue(undefined)).toBe("currencies");
    expect(issue({ currency: { $in: ["EUR", "USD"] } })).toBe("currencies");
    expect(issue({ currency: { $ne: "EUR" } })).toBe("currencies");
    expect(issue({ $or: [{ currency: "EUR" }, { city: "Ulm" }] })).toBe("currencies");
    expect(issue({ currency: "EUR" })).toBeUndefined();
    expect(issue({ $and: [{ currency: { $in: ["EUR", "USD"] } }, { currency: "EUR" }] })).toBe(
      undefined,
    );
    expect(issue(undefined, { parent: [{ field: "currency", value: "EUR" }] })).toBeUndefined();
    expect(issue(undefined, { settled: ["currency"] })).toBeUndefined();
    expect(issue({ currency: "EUR" }, {}, "price")).toBe("units");
    expect(issue(undefined, {}, "weight")).toBe("units");
    expect(issue(undefined, {}, "a_b")).toBeUndefined();
  });

  it("the groups are sorted by their name instead", () => {
    const sort = { total: REVENUE, direction: "desc" as const };
    const { first } = planTotals(source, input({ totals: [REVENUE], by: { field: "city" }, sort }));
    expect(first!.controls.$sort).toEqual({ city: 1 });
  });
});

describe("canReverse", () => {
  /** Groups `0`, `1`, … with these totals of `field`; a list for several currencies. */
  const can = (values: unknown[], field = "revenue", fn: "sum" | "min" | "count" = "sum") => {
    const total = { fn, field };
    const groups = values.map((value, i) => ({
      path: [{ field: "city", value: String(i) }],
      totals: {
        [`${fn}(${field})`]: (Array.isArray(value) ? value : [value]).map((one) => ({
          value: one,
        })),
      },
    }));
    return canReverse(source, groups, total);
  };
  const named = (...values: unknown[]) =>
    canReverse(
      source,
      values.map((value) => ({ path: [{ field: "city", value }], totals: {} })),
    );

  it("by the group: not with one that has no value", () => {
    expect(named("Ulm", "Bonn", "")).toBe(true);
    expect(named(2, 1, 0)).toBe(true);
    expect(named(false, true)).toBe(true);
    expect(named("Ulm", null)).toBe(false);
    expect(named(undefined, "Ulm")).toBe(false);
  });

  it("by a total: only by numbers, each of which stands once", () => {
    expect(can(["10", "9.5", "-9.5", "0"])).toBe(true);
    expect(can([3, 2.5, 1, 0], "a_b")).toBe(true);
    expect(can([3, 2, 1], "*", "count")).toBe(true);
    expect(can([3, 2, 2], "*", "count")).toBe(false);
    expect(can(["9.50", "9.5"])).toBe(false);
    expect(can(["0", "-0.0"])).toBe(false);
    expect(can([0, -0], "a_b")).toBe(false);
    expect(can(["1", null])).toBe(false);
    expect(can([["1", "2"], "3"])).toBe(false);
    expect(can([[], "3"])).toBe(false);
    // `Ulm` and `ulm` are equal in some databases.
    expect(can(["Ulm", "ulm"], "city", "min")).toBe(false);
  });

  it("what is alone has no order", () => {
    expect([named(), named(null), can([null])]).toEqual([true, true, true]);
  });
});

describe("a database that names one group differently in two answers", () => {
  type Row = Record<string, unknown>;
  const row = (city: unknown, currency: string, sum_revenue: string): Row => ({
    city,
    currency,
    sum_revenue,
  });
  /** Answers one query after the other; gives the groups as `{ Berlin: "1 EUR, 2 USD" }`. */
  async function load(names: unknown[], field: string, ...answers: Row[][]) {
    const queue = [names.map((name) => ({ [field]: name })), ...answers];
    const sent: AggregateQuery[] = [];
    const page = await loadTotals(
      source,
      input({ totals: [REVENUE], by: { field } }),
      async (q) => {
        sent.push(q);
        return queue.shift()!;
      },
    );
    const texts = page.groups.map((g) => [
      String(g.path[0]!.value),
      g.totals["sum(revenue)"]!.map((e) => [e.value, e.refs!.currency].join(" ")).join(", "),
    ]);
    return { texts: Object.fromEntries(texts), filters: sent.slice(2).map((q) => q.filter) };
  }

  it("exact first, then without case and accents", async () => {
    const rows = [
      row("BERLIN ", "EUR", "1"),
      row("berlin", "USD", "2"),
      row("Köln", "EUR", "3"),
      row("koln", "USD", "4"),
      row(null, "EUR", "5"),
      row("STRASSE", "EUR", "6"),
    ];
    expect(await load(["Berlin", "Köln", null, "Straße"], "city", rows)).toEqual({
      texts: { Berlin: "1 EUR, 2 USD", Köln: "3 EUR, 4 USD", null: "5 EUR", Straße: "6 EUR" },
      filters: [],
    });
  });

  it("numbers as text are compared by their value", async () => {
    const answer = [
      { ...row("", "EUR", "1"), rate: "9.50" },
      { ...row("", "EUR", "2"), rate: "10" },
    ];
    expect((await load(["9.5", "10.00"], "rate", answer)).texts).toEqual({
      "9.5": "1 EUR",
      "10.00": "2 EUR",
    });
  });

  it("not certain: the groups in question are asked one by one, the others are not", async () => {
    const rows = [row("jose", "EUR", "1"), row("José", "USD", "2"), row("Ulm", "EUR", "3")];
    const { texts, filters } = await load(
      ["José", "Jose", "JOSE", "Ulm"],
      "city",
      rows,
      [row("JOSE", "EUR", "4")],
      [row("jose", "EUR", "5"), row("jose", "USD", "6")],
    );
    expect(texts).toEqual({ José: "2 USD", Jose: "4 EUR", JOSE: "5 EUR, 6 USD", Ulm: "3 EUR" });
    expect(filters).toEqual([{ city: "Jose" }, { city: "JOSE" }]);
  });

  it("nothing fits, or a currency comes twice: asked one by one too", async () => {
    const strange = await load(
      ["æ", "b"],
      "city",
      [row("ae", "EUR", "1"), row("b", "EUR", "2")],
      [row("ae", "EUR", "1")],
      [row("b", "EUR", "2")],
    );
    expect(strange.texts).toEqual({ æ: "1 EUR", b: "2 EUR" });
    const twice = await load(
      ["a", "b"],
      "city",
      [row("a", "EUR", "1"), row("A", "EUR", "2")],
      [row("a", "EUR", "3")],
    );
    expect(twice).toEqual({ texts: { a: "3 EUR", b: "" }, filters: [{ city: "a" }] });
  });

  it("a currency that came in since `settled` was read cuts no group, also at the end of a page", async () => {
    const sent: AggregateQuery[] = [];
    const page = await loadTotals(
      source,
      input({ totals: [REVENUE], by: { field: "city" }, limit: 2, settled: ["currency"] }),
      async (query) => {
        sent.push(query);
        const first = [row("A", "EUR", "1"), row("B", "EUR", "2"), row("B", "USD", "3")];
        if (sent.length !== 2) return first;
        return [{ city: "A" }, { city: "B" }, { city: "C" }];
      },
    );
    expect(sent).toHaveLength(3);
    expect(page.groups.map((g) => g.totals["sum(revenue)"]!.length)).toEqual([1, 2]);
    expect([page.more, page.isUnsettled]).toEqual([true, true]);
  });

  // WHY: Node refuses an address that makes the headers longer than 16 KB.
  it("long names are asked for in several queries, each short enough for an address", async () => {
    const names = Array.from({ length: 50 }, (_, i) => `${i} ${"ä".repeat(100)}`);
    const sent: AggregateQuery[] = [];
    const { groups } = await loadTotals(
      source,
      input({ totals: [REVENUE], by: { field: "city" }, limit: 50 }),
      async (query) => {
        sent.push(query);
        if (sent.length === 1) return names.map((city) => ({ city }));
        const { $in } = (query.filter as { city: { $in: string[] } }).city;
        return $in.map((city) => row(city, "EUR", city.split(" ")[0]!));
      },
    );
    expect(groups.map((g) => g.totals["sum(revenue)"]![0]!.value)).toEqual(
      names.map((_, i) => `${i}`),
    );
    const lengths = sent.slice(1).map((q) => encodeURIComponent(JSON.stringify(q.filter)).length);
    expect(lengths.length).toBeGreaterThan(2);
    expect(Math.max(...lengths)).toBeLessThan(5000);
  });
});
