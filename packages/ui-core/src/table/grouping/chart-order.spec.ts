import type { TableDef } from "@atscript/ui";
import type { FieldFilters, FilterCondition } from "@atscript/ui-table";
import { bucketLabel } from "@uniqu/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Row,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import { createTableChart, type TableChartOptions } from "./chart";

// The order of what stands in a chart: periods that are a text, and `sort: "group"`.

const TZ = "Europe/Berlin";
const COUNT = { fn: "count", field: "*" } as const;
const MONTHS = { field: "soldMonth", period: "month" } as const;
const is = (type: FilterCondition["type"], ...value: FilterCondition["value"]) => [{ type, value }];

const day = (row: Row) => bucketLabel(row.soldAt, "day", TZ) ?? undefined;
/** The time of each sale three times more: the day, the month and the year. */
const rows = saleRows().map((row) => ({
  ...row,
  soldOn: day(row),
  soldMonth: day(row)?.slice(0, 7),
  soldYear: day(row) && Number(day(row)!.slice(0, 4)),
}));
/** One euro in each of these months. */
const inMonths = (months: (string | undefined)[], over: Row = {}): Row[] =>
  months.map((soldMonth, i) => ({
    ...saleRows()[0]!,
    id: i + 1,
    currency: "EUR",
    revenue: "1",
    ...over,
    soldMonth: soldMonth!,
  }));
/** `count` months in a row, from January 2020 on. */
const many = (count: number) =>
  Array.from({ length: count }, (_, i) => new Date(Date.UTC(2020, i)).toISOString().slice(0, 7));

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** As most OData services are: no periods, and a text or a day by its value alone. */
const odata = (def: TableDef, filterOps = ["$eq", "$in"]): TableDef => ({
  ...def,
  columns: def.columns.map((column) =>
    column.path.startsWith("sold") ? { ...column, filterOps } : column,
  ),
  totals: { ...def.totals!, periods: [] },
});

async function setup(options: TableChartOptions, opts: SalesTableOptions = {}, from = sales) {
  const table = await startSales(from, opts);
  const live = shallowRef(options);
  const chart = createTableChart(table.state, () => live.value);
  chart.start();
  const filter = async (filters: FieldFilters) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    table.state.filters.value = filters;
    await nextTick();
    vi.advanceTimersByTime(500);
    vi.useRealTimers();
    await settle();
  };
  await table.load();
  const values = () => chart.points.value.map((point) => point.value);
  const point = (value: unknown) => chart.points.value.find((one) => one.value === value)!;
  const marked = () => chart.points.value.filter((one) => one.isChosen).map((one) => one.value);
  const found = () => from.find(table.state.grouped.scope().filter ?? {});
  return { ...table, live, chart, filter, values, point, marked, found };
}

describe("a month that is a text", () => {
  it.each(["revenue", { fn: "avg", field: "score" }, COUNT] as const)(
    "looks like that of a timestamp, by %j",
    async (total) => {
      const def = { ...sales.def, totals: { ...sales.def.totals!, periods: ["month"] as const } };
      const real = await setup(
        { by: { field: "soldAt", period: "month" }, total, trend: true },
        { def: def as unknown as TableDef },
      );
      const { chart } = await setup({ by: MONTHS, total, trend: true }, { def: odata(sales.def) });
      const plain = ({ points, ...one }: typeof chart) => ({
        points: points.value.map((point) => ({ ...point, key: "" })),
        type: one.type.value,
        period: one.period.value,
        ticks: one.ticks.value,
        trend: one.trend.value,
        refs: one.refs.value,
        more: one.moreText.value,
        title: one.title.value,
      });
      // This server cannot ask for "empty", and a timestamp has none for the years before 1971.
      const expected = plain(real.chart);
      expect(plain(chart)).toEqual(expected);
      expect(expected.type).toBe("columns");
      expect(expected.points[0]!.text).toBe("January 2026");
      expect(expected.points.at(-1)!.isEmptyGroup).toBe(true);
    },
  );

  it.each([[["$eq", "$in"]], [undefined]])(
    "a click finds exactly its rows, with the operators %j",
    async (ops) => {
      const def = ops ? odata(sales.def, ops) : odata(sales.def, undefined);
      const { chart, marked, found, state, sent } = await setup(
        { by: MONTHS, total: COUNT },
        { def },
      );
      sent.length = 0;
      expect(chart.points.value).toHaveLength(12);
      for (const { key, value, size, isEmptyGroup, canChoose } of chart.points.value) {
        if (isEmptyGroup && !canChoose) continue;
        expect(canChoose).toBe(true);
        chart.choose({ key });
        expect(marked()).toEqual([value]);
        expect(await found()).toHaveLength(size!);
        if (!isEmptyGroup) {
          expect(state.filters.value).toEqual({
            soldMonth: is("eq", (value as string).slice(0, 7)),
          });
        }
      }
      // The chart keeps its months, and asks for nothing.
      await settle();
      expect([chart.points.value.length, sent.length]).toEqual([12, 0]);
      chart.clear();
      expect([state.filters.value, marked()]).toEqual([{}, []]);
    },
  );

  it("reads a choice of the filter bar; another condition limits it", async () => {
    const { chart, filter, marked, values, point, state } = await setup({
      by: MONTHS,
      total: COUNT,
    });
    await filter({ soldMonth: [...is("eq", "2026-02"), ...is("eq", "2026-05")] });
    expect([marked(), values().length]).toEqual([["2026-02-01", "2026-05-01"], 12]);
    const year = { soldMonth: is("starts", "2026-0") };
    await filter(year);
    expect([chart.hasChoice.value, values().at(-1), values()[0]]).toEqual([
      false,
      "2026-04-01",
      "2026-01-01",
    ]);
    chart.choose(point("2026-03-01"));
    expect(marked()).toEqual(["2026-03-01"]);
    chart.choose(point("2026-03-01"));
    expect(state.filters.value).toEqual(year);
  });

  it("more than fit: the last ones, in words, and no rest", async () => {
    const months = many(20);
    const from = await openSales([
      ...inMonths(months.toSpliced(15, 1)),
      { ...inMonths([undefined])[0]!, id: 50 },
    ]);
    const { chart, values, sent, live } = await setup(
      { by: MONTHS, total: "revenue", limit: 12 },
      { def: odata(from.def) },
      from,
    );
    // The months of the calendar: one of them is empty.
    expect(values()).toEqual([...months.slice(-12).map((month) => `${month}-01`), null]);
    expect(chart.points.value.map((point) => point.size)).toEqual([
      ...months.slice(-12).map((_, i) => (i === 7 ? 0 : 1)),
      1,
    ]);
    expect([chart.more.value, chart.moreText.value]).toEqual([true, "only the last 12"]);
    expect(chart.points.value.some((point) => point.isRest)).toBe(false);
    // The currencies, the months and those without a month.
    expect(sent).toHaveLength(3);

    live.value = { by: MONTHS, total: "revenue" };
    await settle();
    expect([values().length, chart.moreText.value]).toEqual([21, undefined]);
  });

  it("60 at most, without a hole that nobody sees", async () => {
    const months = many(80).toSpliced(70, 1);
    const from = await openSales(inMonths(months));
    const { chart, values } = await setup({ by: MONTHS, total: COUNT, limit: 100 }, {}, from);
    expect(values()).toHaveLength(60);
    expect([values().at(-1), chart.period.value]).toEqual(["2026-08-01", "month"]);
    expect(chart.points.value.filter((point) => point.size === 0)).toHaveLength(1);
    expect(chart.moreText.value).toBe("only the last 60");
  });

  it("the last one far from all others: only those with rows, and no line", async () => {
    const from = await openSales(inMonths(["2026-01", "2026-03", "9999-12"]));
    const { chart, values } = await setup({ by: MONTHS, total: COUNT, type: "line" }, {}, from);
    expect([values().length, chart.type.value, chart.moreText.value]).toEqual([
      3,
      "columns",
      undefined,
    ]);
  });

  it("a line and a trend; a value that is no month stands behind and has none", async () => {
    const from = await openSales(inMonths(["2026-01", "2026-02", "2026-03", "2026-05", "open"]));
    const { chart, marked, found } = await setup(
      { by: MONTHS, total: COUNT, type: "line", trend: true },
      {},
      from,
    );
    expect([chart.type.value, chart.trend.value !== undefined]).toEqual(["line", true]);
    const last = chart.points.value.at(-1)!;
    expect([last.text, last.isNoPeriod, last.isEmptyGroup]).toEqual(["open", true, false]);
    chart.choose(last);
    expect([marked(), (await found()).length]).toEqual([["open"], 1]);
  });

  it("only rows without a month: one column, and no word on the form", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { chart, filter, values } = await setup({ by: MONTHS, total: COUNT });
    // The rows without a time.
    await filter({ soldAt: is("null") });
    expect([values(), chart.type.value, chart.title.value]).toEqual([
      [null],
      "columns",
      "Rows by month",
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("one currency at a time, each with its own months", async () => {
    const from = await openSales([
      ...inMonths(many(14)),
      ...inMonths(["2019-01", "2019-02"], { currency: "USD" }).map((row, i) => ({
        ...row,
        id: 100 + i,
      })),
    ]);
    const { chart, values } = await setup({ by: MONTHS, total: "revenue", limit: 12 }, {}, from);
    expect([chart.ref.value, values().length, chart.more.value]).toEqual(["EUR", 12, true]);
    chart.setRef("USD");
    await settle();
    expect([values(), chart.moreText.value]).toEqual([["2019-01-01", "2019-02-01"], undefined]);
    expect(chart.points.value[0]!.label).toBe("$1.00");
  });

  it("nobody can total what is searched: nothing is asked", async () => {
    const def = odata(sales.def);
    const { chart, state, sent } = await setup(
      { by: MONTHS, total: COUNT },
      { def: { ...def, totals: { ...def.totals!, search: false } } as TableDef },
    );
    sent.length = 0;
    state.searchTerm.value = "tea";
    state.query();
    await settle();
    expect([chart.searchNote.value, sent.length]).toEqual(["says", 0]);
  });

  it("no rows, and an error, are as ever", async () => {
    const { chart, filter, gate } = await setup({ by: MONTHS, total: COUNT });
    await filter({ id: is("eq", 0) });
    expect([chart.isEmpty.value, chart.moreText.value, chart.period.value]).toEqual([
      true,
      undefined,
      "month",
    ]);
    gate.fail(new Error("down"));
    chart.refresh();
    await settle();
    expect(chart.error.value!.message).toBe("down");
  });
});

describe("other fields with a period", () => {
  it("a year that is a number", async () => {
    const { chart, marked, found } = await setup({
      by: { field: "soldYear", period: "year" },
      total: COUNT,
    });
    expect(chart.points.value.map((point) => point.text)).toEqual(["2026", "empty"]);
    chart.choose(chart.points.value[0]!);
    expect(marked()).toEqual(["2026-01-01"]);
    expect(await found()).toHaveLength(chart.points.value[0]!.size!);
  });

  it("days, only when the page says so: without a period the largest stay first", async () => {
    const def = odata(sales.def);
    const { chart, live, values, point, marked, found } = await setup(
      { by: "soldOn", total: COUNT },
      { def },
    );
    const sizes = chart.points.value.map((one) => one.size!);
    expect(chart.type.value).toBe("bars");
    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));

    live.value = { by: { field: "soldOn", period: "day" }, total: COUNT, limit: 9 };
    await settle();
    expect([chart.type.value, chart.title.value]).toEqual(["columns", "Rows by day"]);
    // The last day of all in the rows.
    const last = "2026-11-01";
    expect([values().at(-2), values().length]).toEqual([last, 10]);
    expect(chart.moreText.value).toBe("only the last 9");
    chart.choose(point(last));
    expect(marked()).toEqual([last]);
    expect(await found()).toHaveLength(point(last).size!);
  });

  it("what cannot be one is drawn as without it, and the console says so, once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { live, chart } = await setup({ by: "country", total: COUNT, limit: 2 });
    const picture = () => [
      chart.type.value,
      chart.title.value,
      chart.period.value,
      chart.moreText.value,
      chart.points.value.map(({ text, label, isRest }) => [text, label, isRest]),
    ];
    const before = picture();
    // The values are none.
    live.value = { by: { field: "country", period: "month" }, total: COUNT, limit: 2 };
    await settle();
    expect(picture()).toEqual(before);
    chart.refresh();
    await settle();
    expect(warn.mock.calls).toEqual([
      [expect.stringMatching(/^\[atscript-ui\] No value of "country" is a month .*2026-11/)],
    ]);
    live.value = { ...live.value, type: "donut" };
    await settle();
    expect(chart.type.value).toBe("donut");

    // The type of the field says it already.
    for (const by of [
      { field: "soldOn", period: "month" },
      { field: "isPaid", period: "day" },
      { field: "country", period: "week" },
    ] as const) {
      warn.mockClear();
      live.value = { by, total: COUNT };
      await settle();
      expect(chart.period.value).toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toMatch(/are no periods by/);
    }
  });
});

describe('sort: "group"', () => {
  it("by the values themselves; the usual order is by the total", async () => {
    const { chart, live, values, sent } = await setup({
      by: "customerId",
      total: COUNT,
      sort: "group",
      limit: 20,
    });
    expect(values()).toEqual(Array.from({ length: 13 }, (_, i) => i));
    expect([chart.type.value, chart.moreText.value]).toEqual(["bars", undefined]);
    live.value = { ...live.value, limit: 5 };
    await settle();
    expect([values(), chart.moreText.value]).toEqual([[8, 9, 10, 11, 12], "only the last 5"]);
    expect(chart.points.value.some((point) => point.isRest)).toBe(false);

    sent.length = 0;
    live.value = { by: "customerId", total: COUNT, limit: 5, sort: "total" };
    await settle();
    const { points } = chart;
    expect(points.value.at(-1)!.isRest).toBe(true);
    const asked = sent.map(({ query }) => query);
    sent.length = 0;
    live.value = { by: "customerId", total: "score", limit: 5 };
    live.value = { by: "customerId", total: COUNT, limit: 5 };
    chart.refresh();
    await settle();
    expect(sent.map(({ query }) => query)).toEqual(asked);
  });

  it("those without a value stand behind; a click works as ever", async () => {
    const { chart, values, marked, found } = await setup({
      by: "country",
      total: "revenue",
      sort: "group",
      limit: 2,
    });
    expect(values().slice(0, 2)).toEqual(["FR", "NL"]);
    expect(new Set(values().slice(2))).toEqual(new Set(["", null]));
    expect([chart.moreText.value, chart.ref.value]).toEqual(["only the last 2", "EUR"]);
    for (const point of chart.points.value) {
      chart.choose(point);
      expect(marked()).toEqual([point.value]);
      const euros = (await found()).filter((row) => row.currency === "EUR");
      expect(point.size).toBeCloseTo(euros.reduce((sum, row) => sum + Number(row.revenue), 0));
    }
  });

  it("not for a ring, and not for periods: the console says so", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { chart, live } = await setup({
      by: "country",
      total: COUNT,
      sort: "group",
      type: "donut",
    });
    const sizes = chart.points.value.map((point) => point.size!);
    expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
    live.value = { by: MONTHS, total: COUNT, sort: "total" };
    await settle();
    expect(chart.points.value[0]!.value).toBe("2026-01-01");
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      expect.stringMatching(/A donut has the largest value first/),
      expect.stringMatching(/in the order of time/),
    ]);
  });
});

it("a timestamp over more than 60 years says it with the same words", async () => {
  const from = await openSales(
    Array.from({ length: 70 }, (_, i) => ({
      ...saleRows()[0]!,
      id: i + 1,
      soldAt: Date.UTC(1975 + i, 5, 15),
    })),
  );
  const { chart } = await setup(
    { by: { field: "soldAt", period: "year" }, total: COUNT },
    {},
    from,
  );
  expect([chart.points.value.length, chart.moreText.value]).toEqual([60, "only the last 60"]);
});
