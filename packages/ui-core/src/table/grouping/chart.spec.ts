import type { PeriodUnit, TableDef } from "@atscript/ui";
import type { FieldFilters, FilterCondition, GroupingTotal } from "@atscript/ui-table";
import { bucketLabel } from "@uniqu/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef, watch } from "vue";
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
import { inSentence } from "./texts";
import { createTableTotals } from "./totals";

const TZ = "Europe/Berlin";
const rows = saleRows();
let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const is = (type: FilterCondition["type"], ...value: FilterCondition["value"]) => [{ type, value }];
const UNITS: PeriodUnit[] = ["hour", "day", "week", "month", "quarter", "year"];
const withPeriods = (def: TableDef, over = {}): TableDef => ({
  ...def,
  totals: { ...def.totals!, periods: UNITS, ...over },
});

async function setup(options: TableChartOptions, opts: SalesTableOptions = {}, from = sales) {
  const table = await startSales(from, { def: withPeriods(from.def), ...opts });
  const live = shallowRef(options);
  const chart = createTableChart(table.state, () => live.value);
  const stop = chart.start();
  /** A filter of the user, without the wait for the next letter. */
  const filter = async (filters: FieldFilters) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    table.state.filters.value = filters;
    await nextTick();
    vi.advanceTimersByTime(500);
    vi.useRealTimers();
    await settle();
  };
  const point = (value: unknown) => chart.points.value.find((p) => p.value === value)!;
  const marked = () => chart.points.value.filter((p) => p.isChosen).map((p) => p.value);
  /** The rows that the filter of the table finds now. */
  const found = () => from.find(table.state.grouped.scope().filter ?? {});
  return { ...table, live, chart, stopChart: stop, filter, point, marked, found };
}

// ── What the rows say ────────────────────────────────────────

const text = (value: unknown) => (value === undefined ? null : value);
const isIn = (unit: PeriodUnit, label: unknown) => (row: Row) =>
  bucketLabel(row.soldAt, unit, TZ) === label;

function calculate(list: Row[], { fn, field }: GroupingTotal): number | null {
  if (field === "*") return list.length;
  const values = list.map((r) => r[field]).filter((v) => v !== undefined);
  if (fn === "countDistinct") return new Set(values).size;
  if (fn === "count") return values.length;
  if (values.length === 0) return null;
  const numbers = values.map(Number);
  if (fn === "min") return Math.min(...numbers);
  if (fn === "max") return Math.max(...numbers);
  const sum = numbers.reduce((a, b) => a + b, 0);
  return fn === "avg" ? sum / numbers.length : sum;
}

const COUNT = { fn: "count", field: "*" } as const;
const REVENUE = { fn: "sum", field: "revenue" } as const;
const total = (fn: GroupingTotal["fn"], field: string): GroupingTotal => ({ fn, field });

const expectSize = (size: number | null, expected: number | null, digits = 6) =>
  expected === null ? expect(size).toBeNull() : expect(size).toBeCloseTo(expected, digits);

describe("bars", () => {
  const cases: [GroupingTotal, (row: Row) => boolean, factor?: number][] = [
    [COUNT, () => true],
    [total("avg", "score"), () => true],
    [total("countDistinct", "customerId"), () => true],
    [REVENUE, (r) => r.currency === "EUR"],
    [total("avg", "revenue"), (r) => r.currency === "EUR"],
    // In cents, shown in euros.
    [total("sum", "fee"), (r) => r.currency === "EUR", 1 / 100],
    [total("sum", "weight"), (r) => r.unit === "kg"],
  ];
  it.each(cases)(
    "%o: every bar and the rest are what the rows say",
    async (wanted, fits, by = 1) => {
      for (const limit of [1, 2, 3, 10]) {
        const { chart, load, stop } = await setup({ by: "country", total: wanted, limit });
        await load();
        const scope = rows.filter(fits);
        const { points } = chart;
        const names = points.value.filter((p) => !p.isRest).map((p) => p.value);
        expect(names).toHaveLength(limit < 4 ? limit : 5);
        for (const point of points.value) {
          const own = scope.filter((r) =>
            point.isRest ? !names.includes(text(r.country)) : text(r.country) === point.value,
          );
          const expected = calculate(own, wanted);
          expectSize(point.size, expected === null ? null : expected * by);
        }
        expect(points.value.some((p) => p.isRest)).toBe(limit < 4);
        const sizes = points.value.filter((p) => !p.isRest).map((p) => p.size!);
        expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
        stop();
      }
    },
  );

  it("the empty group is among the shown ones or in the rest, once", async () => {
    // By the count of rows all are equal, so the empty one comes first; by the score it is not.
    const above = await setup({ by: "country", total: COUNT, limit: 2 });
    await above.load();
    expect(above.chart.points.value.map((p) => [p.value, p.text, p.size, p.isEmptyGroup])).toEqual([
      [null, "empty", 24, true],
      ["", "(empty text)", 24, true],
      [undefined, "Others", 72, false],
    ]);
    const below = await setup(
      { by: "country", total: COUNT, limit: 1 },
      {
        query: {
          forceFilters: {
            $or: [
              { country: "DE" },
              { country: null, isPaid: true },
              { country: "", isPaid: true },
            ],
          },
        },
      },
    );
    await below.load();
    expect(below.chart.points.value.map((p) => [p.text, p.size])).toEqual([
      ["DE", 24],
      ["Others", rows.filter((r) => !r.country && r.isPaid).length],
    ]);
  });

  it("names that differ in case are one bar, and none of them is in the rest", async () => {
    const { chart, load } = await setup(
      { by: "branch", total: COUNT, limit: 1 },
      {
        query: { forceFilters: { id: { $lte: 118 } } },
      },
    );
    await load();
    // Two groups: the second is shown in place of a rest of one.
    expect(chart.points.value.map((p) => p.size)).toEqual([89, 29]);
  });

  it("nothing to draw for a user who may not see the field or the total; before /meta it loads", async () => {
    const without = (path: string) =>
      withPeriods({ ...sales.def, columns: sales.def.columns.filter((c) => c.path !== path) });
    const seen = async (path: string) => {
      const { chart, load, sent, stop } = await setup(
        { by: "country", total: "score" },
        { def: without(path) },
      );
      const says = () => [chart.hasNothing.value, chart.loading.value, chart.isEmpty.value];
      const first = says();
      await load();
      stop();
      return [first, says(), sent.length > 0];
    };
    const before = [false, true, false];
    expect(await seen("country")).toEqual([before, [true, false, false], false]);
    expect(await seen("score")).toEqual([before, [true, false, false], false]);
    expect(await seen("channel")).toEqual([before, [false, false, false], true]);
  });

  it("the title, the texts and the axis", async () => {
    const { chart, load, live } = await setup({ by: "country", total: "revenue" });
    expect([chart.loading.value, chart.title.value, chart.points.value]).toEqual([true, "", []]);
    await load();
    expect(chart.title.value).toBe("Revenue by country");
    expect(chart.points.value[0]!.label).toMatch(/^€\d/);
    expect(chart.points.value[0]!.share).toBe(100);
    expect([chart.type.value, chart.ticks.value, chart.zero.value]).toEqual(["bars", [], 0]);
    live.value = { by: "address.city", total: total("avg", "score"), type: "columns" };
    await settle();
    expect(chart.title.value).toBe("Average score by city");
    expect(chart.ticks.value.map((tick) => tick.text)).toEqual(["0", "2", "4", "6", "8", "10"]);
    live.value = { ...live.value, label: "Mine" };
    expect(chart.title.value).toBe("Mine");
  });

  it("keeps the count of the most points while a filter leaves fewer; another field starts anew", async () => {
    const { chart, load, filter, live } = await setup({ by: "country", total: COUNT });
    expect(chart.pointCount.value).toBe(0);
    await load();
    expect(chart.pointCount.value).toBe(5);
    await filter({ id: is("lt", 3) });
    expect([chart.points.value.length, chart.pointCount.value]).toEqual([2, 5]);
    await filter({ id: is("lt", 0) });
    expect([chart.points.value.length, chart.pointCount.value]).toEqual([0, 5]);
    live.value = { by: "channel", total: COUNT };
    await settle();
    expect(chart.pointCount.value).toBe(0);
    await filter({});
    expect([chart.points.value.length, chart.pointCount.value]).toEqual([2, 2]);
  });

  it("without `total` the first of the grouping; a field alone by its own", async () => {
    const { chart, load, live } = await setup({ by: "channel" }, { grouping: { totals: [COUNT] } });
    await load();
    expect(chart.title.value).toBe("Rows by channel");
    live.value = { by: "channel", total: "weight" };
    await settle();
    expect([chart.title.value, chart.refLabel.value]).toEqual(["Weight by channel", "Unit"]);
  });
});

describe("columns", () => {
  it.each(["month", "quarter", "year"] as const)(
    "by %s: as the rows say, without gaps",
    async (unit) => {
      for (const wanted of [COUNT, REVENUE, total("avg", "score"), total("max", "fee")]) {
        const { chart, load, stop } = await setup({
          by: { field: "soldAt", period: unit },
          total: wanted,
        });
        await load();
        expect(chart.period.value).toBe(unit);
        const scope =
          wanted.field in { revenue: 1, fee: 1 } ? rows.filter((r) => r.currency === "EUR") : rows;
        for (const { value, size, entry, label } of chart.points.value) {
          const own = scope.filter(isIn(unit, value));
          const isZero = own.length === 0 && (wanted.fn === "sum" || wanted.fn === "count");
          const expected = isZero ? 0 : calculate(own, wanted);
          expectSize(size, expected && wanted.field === "fee" ? expected / 100 : expected);
          expect(entry === undefined).toBe(expected === null);
          if (expected === null) expect(label).toBe("no value");
        }
        const labels = chart.points.value.map((p) => p.value as string);
        // Those without a date, or with one of 1970, stand last.
        expect(labels.pop()).toBeNull();
        expect(labels).toEqual(labels.toSorted());
        expect(labels.length).toBe({ month: 11, quarter: 4, year: 1 }[unit]);
        stop();
      }
    },
  );

  it("too fine for 60: three queries once, one at a refresh, and fine again with a filter", async () => {
    const { chart, load, sent, filter, state } = await setup({
      by: { field: "soldAt", period: "hour" },
      total: COUNT,
    });
    await load();
    // From January to the end of October: 44 weeks.
    expect([chart.period.value, chart.title.value]).toEqual(["week", "Rows by week"]);
    expect(chart.points.value).toHaveLength(45);
    // All hours came, and tell the range.
    expect(sent).toHaveLength(2);
    sent.length = 0;
    chart.refresh();
    await settle();
    expect([sent.length, chart.period.value]).toEqual([1, "week"]);
    sent.length = 0;
    await filter({ id: is("lte", 2) });
    expect([sent.length, chart.period.value, chart.points.value.length]).toEqual([1, "hour", 2]);
    state.filters.value = {};
    state.query();
    await settle();
    expect(chart.period.value).toBe("week");
  });

  it("more groups than places: first and last tell the period, else step by step", async () => {
    const many = Array.from({ length: 100 }, (_, i) => ({
      ...rows[0]!,
      id: i + 1,
      soldAt: Date.UTC(2026, 0, 1 + i, 12),
    }));
    const other = await openSales(many);
    const by = { field: "soldAt", period: "hour" } as const;
    const { chart, load, sent } = await setup({ by, total: "revenue" }, {}, other);
    await load();
    expect([chart.period.value, sent.length]).toEqual(["week", 4]);
    expect(sent[2]!.query.controls.$rowOrder).toEqual({ soldAt: 1 });
    const steps = await setup(
      { by, total: COUNT },
      { def: withPeriods(other.def, { firstLast: undefined }) },
      other,
    );
    await steps.load();
    // The first 60 hours are 60 days long, so days need not be asked for.
    expect([steps.chart.period.value, steps.sent.length]).toEqual(["week", 2]);
  });
});

describe("a line and its trend", () => {
  const months = (values: number[], from = 0, more: Partial<Row> = {}): Row[] =>
    values.map((score, i) => ({
      ...rows[0]!,
      id: i + 1,
      soldAt: Date.UTC(2026, from + i, 15),
      score,
      ...more,
    }));
  const by = { field: "soldAt", period: "month" } as const;

  it("the points of columns, drawn as a line; another drawing asks nothing", async () => {
    const { chart, load, live, sent } = await setup({ by, total: "revenue", type: "line" });
    await load();
    const ticks = chart.ticks.value;
    expect([chart.type.value, ticks[0]!.value, chart.trend.value]).toEqual(["line", 0, undefined]);
    const points = chart.points.value;
    sent.length = 0;
    live.value = { by, total: "revenue", trend: true };
    await settle();
    expect([chart.type.value, chart.points.value, chart.ticks.value]).toEqual([
      "columns",
      points,
      ticks,
    ]);
    expect([chart.trend.value === undefined, sent.length]).toEqual([false, 0]);
    live.value = { by, total: "revenue", trend: true, type: "bars" };
    await settle();
    expect(chart.trend.value).toBeUndefined();
  });

  it("the change per period in words, without the month that is not over", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 3, 30, 22, 30) });
    // In Berlin it is May already, which has little so far.
    const other = await openSales(months([10, 20, 30, 40, 1]));
    const options = { by, total: "score", type: "line", trend: true } as const;
    const { chart, load } = await setup(options, {}, other);
    await load();
    const { from, to, perStep, label } = chart.trend.value!;
    expect([perStep, label]).toEqual([10, "Trend: +10 per month"]);
    // It would say 50 for May, and the axis ends at 40.
    expect([from.x, to]).toEqual([10, { x: 70, y: 0 }]);
    // A choice in the chart changes nothing in it.
    chart.choose(chart.points.value[0]!);
    expect(chart.trend.value!.perStep).toBe(10);
  });

  it("cents in the main unit, a fall with its sign, and too few periods", async () => {
    const list = [500, 400, 300].map((fee, i) => ({ ...months([1], i)[0]!, id: i + 1, fee }));
    const other = await openSales(list);
    const { chart, load, filter } = await setup({ by, total: "fee", trend: true }, {}, other);
    await load();
    expect([chart.trend.value!.perStep, chart.trend.value!.label]).toEqual([
      -1,
      "Trend: -€1.00 per month",
    ]);
    await filter({ id: is("lte", 2) });
    expect([chart.points.value.length, chart.trend.value]).toEqual([2, undefined]);
  });
});

describe("a donut and a pie", () => {
  it("the parts of a whole, with the rest: 5 and no more than 8 of them", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const options = { by: "customerId", total: "revenue", type: "donut" } as const;
    const { chart, load, live, state } = await setup(options);
    const line = createTableTotals(state, () => ({ totals: [REVENUE] }));
    line.start();
    await load();
    const { points, whole, type } = chart;
    expect([type.value, points.value.length, points.value.at(-1)!.isRest]).toEqual([
      "donut",
      6,
      true,
    ]);
    // The whole is the total of the table, to the last digit.
    const all = line.rows.value[0]!.cells[0]!.lines.find((l) => l.entry?.refs?.currency === "EUR")!;
    expect([whole.value!.label, whole.value!.value]).toEqual([all.text, Number(all.entry!.value)]);
    const parts = points.value.map((p) => p.part!);
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    expect(points.value[0]!.partText).toBe(`${Math.round(parts[0]!)}%`);
    expect(chart.ticks.value).toEqual([]);

    live.value = { ...options, type: "pie", limit: 12 };
    await settle();
    expect([type.value, points.value.length]).toEqual(["pie", 9]);
    expect(warn.mock.calls).toEqual([
      ['[atscript-ui] A pie shows 8 values at most, not 12: the others are in "Others".'],
    ]);
  });

  it("never nine slices: one value more than eight is in the rest, in bars it is shown", async () => {
    const other = await openSales(
      Array.from("ABCDEFGHI", (country, i) => ({ ...rows[0]!, id: i + 1, country, score: 9 - i })),
    );
    const options = { by: "country", total: "score", limit: 8 };
    const { chart, load, live, filter } = await setup({ ...options, type: "donut" }, {}, other);
    const shown = () => chart.points.value.map((p) => (p.isRest ? "rest" : p.value)).join("");
    await load();
    expect([chart.type.value, shown()]).toEqual(["donut", "ABCDEFGHrest"]);
    expect([chart.points.value.at(-1)!.size, chart.whole.value!.value]).toEqual([1, 45]);
    // The same limit in bars, and back: not the points of the other one.
    for (const [type, points] of [
      ["bars", "ABCDEFGHI"],
      ["pie", "ABCDEFGHrest"],
    ] as const) {
      live.value = { ...options, type };
      await settle();
      expect([chart.type.value, shown()]).toEqual([type, points]);
    }
    // Eight slices or fewer: a single value left over is shown itself.
    live.value = { ...options, type: "donut", limit: 7 };
    await settle();
    expect(shown()).toBe("ABCDEFGrest");
    await filter({ score: is("gt", 1) });
    expect(shown()).toBe("ABCDEFGH");
  });

  it("an amount below zero, or nothing at all: bars, without a word and without a jump", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const scores = [5, 3, -1, 0];
    const other = await openSales(
      scores.map((score, i) => ({ ...rows[0]!, id: i + 1, country: "ABCD"[i], score })),
    );
    const { chart, load, filter, gate, state } = await setup(
      { by: "country", total: "score", type: "donut" },
      {},
      other,
    );
    /** What was drawn with which points, one after the other. */
    const seen: string[] = [];
    watch(
      [chart.type, chart.points],
      ([type, points]) => seen.push(`${type} ${points.map((p) => p.value).join("")}`),
      { flush: "sync" },
    );
    await load();
    expect([chart.type.value, chart.whole.value, chart.points.value[0]!.part]).toEqual([
      "bars",
      undefined,
      null,
    ]);
    gate.close();
    await filter({ id: is("lte", 2) });
    expect([chart.type.value, chart.outdated.value]).toEqual(["bars", true]);
    gate.open();
    await settle();
    expect([chart.type.value, chart.points.value.map((p) => p.part)]).toEqual([
      "donut",
      [62.5, 37.5],
    ]);
    await filter({ id: is("eq", 4) });
    expect(chart.type.value).toBe("bars");
    state.filters.value = {};
    expect(new Set(seen)).toEqual(new Set(["donut ", "bars ABDC", "donut AB", "bars D"]));
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    [
      { by: "soldAt", type: "pie" },
      "columns",
      'by "soldAt" is no pie: periods are no parts of a whole',
    ],
    [
      { by: "country", type: "line" },
      "bars",
      'by "country" is no line: nothing is between two of its values',
    ],
    [
      { by: "country", type: "donut", total: total("avg", "score") },
      "bars",
      "of avg(score) is no donut: only a sum or a number of rows has parts",
    ],
  ] as const)("%o falls back, and says why once", async (options, drawn, why) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { chart, load } = await setup({ total: COUNT, ...options });
    await load();
    chart.refresh();
    await settle();
    expect(chart.type.value).toBe(drawn);
    expect(warn.mock.calls).toEqual([[`[atscript-ui] A chart ${why}. It is drawn as ${drawn}.`]]);
  });
});

describe("a trend where there can be none", () => {
  const month = { field: "soldAt", period: "month" } as const;
  it.each([
    [{ by: "country" }, 'A chart by "country" has no trend: only periods have one.'],
    [{ by: month, type: "bars" }, "A chart drawn as bars has no trend: take columns or a line."],
  ] as const)("%o says why, once", async (options, why) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { chart, load } = await setup({ total: COUNT, trend: true, ...options });
    await load();
    chart.refresh();
    await settle();
    expect(chart.trend.value).toBeUndefined();
    expect(warn.mock.calls).toEqual([[`[atscript-ui] ${why}`]]);
  });

  it("columns and a line by periods have one, also in place of a donut: not a word on it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const type of [undefined, "line", "donut"] as const) {
      const { load } = await setup({ by: month, total: COUNT, trend: true, type });
      await load();
    }
    expect(warn.mock.calls.filter(([text]) => String(text).includes("no trend"))).toEqual([]);
  });
});

it("a total with a function reads as a phrase in the title", async () => {
  const { chart, load, live } = await setup({ by: "channel", total: total("max", "score") });
  await load();
  const titleOf = async (one: GroupingTotal) => {
    live.value = { by: "channel", total: one };
    await settle();
    return chart.title.value;
  };
  expect(chart.title.value).toBe("Maximum score by channel");
  expect(await titleOf(total("min", "revenue"))).toBe("Minimum revenue by channel");
  expect(await titleOf(total("avg", "revenue"))).toBe("Average revenue by channel");
  expect(await titleOf(total("countDistinct", "score"))).toBe(
    "Number of different score values by channel",
  );
  expect(await titleOf(REVENUE)).toBe("Revenue by channel");
  expect(await titleOf(COUNT)).toBe("Rows by channel");
});

describe("currencies", () => {
  it("one at a time, that of the most rows first; the switch changes no filter", async () => {
    const { chart, load, sent, state, live } = await setup({ by: "country", total: "revenue" });
    await load();
    expect(chart.refs.value.map((r) => r.value)).toEqual(["EUR", "JPY", "USD"]);
    expect([chart.ref.value, chart.refLabel.value, sent.length]).toEqual(["EUR", "Currency", 2]);
    sent.length = 0;
    chart.setRef("USD");
    expect([chart.ref.value, chart.outdated.value]).toEqual(["USD", true]);
    await nextTick();
    expect([chart.outdated.value, chart.points.value[0]!.label[0]]).toEqual([true, "€"]);
    await settle();
    expect(chart.points.value[0]!.label).toMatch(/^\$/);
    // The currencies are known.
    expect([sent.length, state.filters.value]).toEqual([1, {}]);
    chart.setRef("CHF");
    expect(chart.ref.value).toBe("USD");
    live.value = { by: "channel", total: "fee" };
    await settle();
    expect([chart.ref.value, sent.length]).toEqual(["USD", 2]);
  });

  it("the choice stays while it exists, and comes back; other counts change nothing", async () => {
    const { chart, load, filter } = await setup({ by: "country", total: "revenue" });
    await load();
    const shown = async (filters: FieldFilters) => {
      await filter(filters);
      return [chart.ref.value, chart.refs.value.length];
    };
    // USD and JPY have more rows here than EUR.
    const few = { id: is("lte", 2).concat(is("eq", 4), is("eq", 6), is("eq", 8)) };
    expect(await shown(few)).toEqual(["EUR", 3]);
    chart.setRef("JPY");
    await settle();
    expect(await shown({ currency: is("ne", "JPY") })).toEqual(["EUR", 2]);
    expect(await shown({})).toEqual(["JPY", 3]);
  });

  it("by a link with a choice: the currency of most of the chosen rows", async () => {
    // Branch "Jena" sells in JPY alone.
    const options = { by: "branch", total: "revenue" };
    const { chart, load, state, sent, marked, live } = await setup(options);
    const other = createTableChart(state, () => ({ by: "branch", total: "fee" }));
    other.start();
    state.filters.value = { branch: is("eq", "Jena") };
    await load();
    expect([chart.ref.value, other.ref.value, marked()]).toEqual(["JPY", "JPY", ["Jena"]]);
    // The switch has all of them: one query for these, one for the currency to start with.
    expect(chart.refs.value.map((r) => r.value)).toEqual(["EUR", "JPY", "USD"]);
    expect(sent).toHaveLength(4);

    // Only at the start: a click elsewhere, or a switch, is not undone.
    chart.setRef("USD");
    await settle();
    state.filters.value = { branch: is("null") };
    live.value = { ...options, limit: 3 };
    await settle();
    expect(chart.ref.value).toBe("USD");
    sent.length = 0;
    other.refresh();
    await settle();
    expect([other.ref.value, sent.length]).toEqual(["JPY", 2]);

    const nothing = await setup(options);
    nothing.state.filters.value = { branch: is("eq", "nowhere") };
    await nothing.load();
    expect([nothing.chart.ref.value, nothing.chart.hasChoice.value]).toEqual(["EUR", true]);
  });

  it("the filter, or the totals of all rows, say the only one: no query for it", async () => {
    const { chart, load, sent, state, filter } = await setup({ by: "country", total: "revenue" });
    const line = createTableTotals(state, () => ({ totals: [REVENUE] }));
    line.start();
    state.filters.value = { currency: is("eq", "USD") };
    await load();
    expect(chart.refs.value).toEqual([{ value: "USD", text: "USD" }]);
    // One query for the chart, one for the line.
    expect(sent).toHaveLength(2);
    await filter({ currency: is("contains", "US") });
    sent.length = 0;
    const second = createTableChart(state, () => ({ by: "channel", total: "revenue" }));
    second.start();
    await settle();
    expect([second.ref.value, sent.length]).toEqual(["USD", 1]);
  });

  it("several charts ask for them once", async () => {
    const { state, load, sent } = await setup({ by: "country", total: "revenue" });
    createTableChart(state, () => ({ by: "channel", total: "fee" })).start();
    createTableChart(state, () => ({ by: "soldAt", total: "revenue" })).start();
    await load();
    const counts = sent.filter(({ query }) => query.controls.$groupBy!.join() === "currency");
    expect([counts.length, sent.length]).toEqual([1, 4]);
  });

  it("no rows: nothing to show, and no error", async () => {
    const { chart, load } = await setup(
      { by: "country", total: "revenue" },
      { query: { forceFilters: { id: 0 } } },
    );
    expect(chart.isEmpty.value).toBe(false);
    await load();
    expect([chart.isEmpty.value, chart.error.value, chart.refs.value]).toEqual([true, null, []]);
  });
});

describe("a choice", () => {
  it.each(["country", "isPaid", "customerId", "rate", "address.city", "currency"])(
    "by %s: the filter finds exactly the rows of the point",
    async (by) => {
      const { chart, load, found, marked, state } = await setup({ by, total: COUNT, limit: 20 });
      await load();
      expect(chart.points.value.length).toBeGreaterThan(1);
      for (const { key, value, size } of chart.points.value) {
        chart.choose({ key });
        expect(marked()).toEqual([value]);
        expect(await found()).toHaveLength(size!);
        expect(Object.keys(state.filters.value)).toEqual([by]);
      }
      chart.choose(chart.points.value.at(-1)!);
      expect([state.filters.value, chart.hasChoice.value]).toEqual([{}, false]);
    },
  );

  it.each(["hour", "day", "week", "month", "quarter", "year"] as const)(
    "by %s: the filter finds exactly the rows of the period, or there is none",
    async (period) => {
      const { chart, load, found, marked } = await setup(
        { by: { field: "soldAt", period }, total: COUNT },
        // Around the end of the summer time, so that hours fit.
        period === "hour" ? { query: { forceFilters: { id: { $in: [5, 6, 16, 17] } } } } : {},
      );
      await load();
      expect(chart.period.value).toBe(period === "day" ? "week" : period);
      for (const { key, value, size, canChoose } of chart.points.value) {
        const isTwice = value === "2026-10-25T02:00";
        expect(canChoose).toBe(value !== null && !isTwice);
        if (!canChoose) continue;
        chart.choose({ key });
        expect(marked()).toEqual([value]);
        expect((await found()).length).toBe(size);
      }
    },
  );

  it("another point keeps the bars and asks nothing; the rest is no choice", async () => {
    const { chart, load, sent, point, marked } = await setup({
      by: "country",
      total: COUNT,
      limit: 2,
    });
    await load();
    sent.length = 0;
    chart.choose(point(null));
    chart.choose(point(""));
    await settle();
    expect([marked(), chart.hasChoice.value, sent.length]).toEqual([[""], true, 0]);
    const rest = chart.points.value.at(-1)!;
    expect([rest.isRest, rest.canChoose]).toEqual([true, false]);
    chart.choose(rest);
    expect(marked()).toEqual([""]);
    chart.clear();
    expect(marked()).toEqual([]);
  });

  it("nothing waits after a click: the rows, the numbers and other charts load at once, once", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { chart, load, sent, pages, state, point } = await setup(
      { by: "country", total: COUNT },
      { query: { queryRows: true } },
    );
    createTableTotals(state).start();
    createTableChart(state, () => ({ by: "channel", total: COUNT })).start();
    await load();
    const asked = () => {
      const counts = [pages.mock.calls.length, sent.length];
      pages.mockClear();
      sent.length = 0;
      return counts;
    };
    asked();
    chart.choose(point("DE"));
    await settle();
    // The totals of the grouping (rows, and per currency and unit) and the other chart.
    const [rowsAsked, partsAsked] = asked();
    expect([rowsAsked, partsAsked! > 1]).toEqual([1, true]);
    vi.advanceTimersByTime(1000);
    await settle();
    expect(asked()).toEqual([0, 0]);
    chart.clear();
    await settle();
    expect(asked()).toEqual([1, partsAsked]);

    // A filter that still waits goes along; without any change nothing is asked.
    state.setFieldFilter("channel", is("eq", "web"));
    await settle();
    expect(asked()).toEqual([0, 0]);
    chart.choose(point("FR"));
    await settle();
    // Now this chart as well.
    expect(asked()).toEqual([1, partsAsked! + 1]);
    state.grouped.settle();
    await settle();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(asked()).toEqual([0, 0]);
  });

  it("is read from the filter, wherever it comes from", async () => {
    const { chart, load, filter, marked, state, point } = await setup({
      by: "country",
      total: COUNT,
    });
    await load();
    await filter({ country: [...is("eq", "DE"), ...is("null")] });
    expect([marked(), chart.points.value.length]).toEqual([[null, "DE"], 5]);
    // One of two: it alone.
    chart.choose(point("DE"));
    expect(state.filters.value.country).toEqual(is("eq", "DE"));
    await filter({ country: is("eq", "nowhere") });
    expect([marked(), chart.hasChoice.value, chart.points.value.length]).toEqual([[], true, 5]);
  });

  it("another condition limits the chart, stays with a choice and comes back", async () => {
    const { chart, load, filter, marked, state, point, sent } = await setup({
      by: "country",
      total: COUNT,
    });
    await load();
    const withF = { country: is("contains", "R") };
    await filter({ country: is("ne", "NL") });
    expect(chart.points.value).toHaveLength(4 - 1);
    await filter(withF);
    expect([chart.points.value.map((p) => p.value), chart.hasChoice.value]).toEqual([
      ["FR"],
      false,
    ]);
    sent.length = 0;
    chart.choose(point("FR"));
    await settle();
    expect([marked(), sent.length]).toEqual([["FR"], 0]);
    chart.choose(point("FR"));
    expect(state.filters.value).toEqual(withF);

    // Changed from elsewhere it is forgotten, also when the same choice comes again.
    chart.choose(point("FR"));
    state.filters.value = {};
    state.filters.value = { country: is("eq", "FR") };
    await filter(state.filters.value);
    expect(chart.points.value).toHaveLength(5);
    chart.clear();
    expect(state.filters.value).toEqual({});
  });

  it("a period is a choice only as one of the chart; a cut one takes the rows it shows", async () => {
    const { chart, load, filter, marked, found, point, state } = await setup({
      by: { field: "soldAt", period: "month" },
      total: COUNT,
    });
    await load();
    const months = () => chart.points.value.length;
    expect(months()).toBe(12);
    await filter({ soldAt: is("eq", "2026-03") });
    expect([months(), marked()]).toEqual([12, ["2026-03-01"]]);
    const year = { soldAt: is("bw", "2026-03-15", "2026-12-31") };
    await filter(year);
    expect([months(), chart.hasChoice.value]).toEqual([9, false]);
    const march = point("2026-03-01");
    chart.choose(march);
    expect(await found()).toHaveLength(march.size!);
    expect(state.filters.value.soldAt).toEqual(is("bw", "2026-03-15", "2026-03-31"));
    chart.choose(point("2026-10-01"));
    await settle();
    expect([months(), marked()]).toEqual([9, ["2026-10-01"]]);
    chart.clear();
    expect(state.filters.value).toEqual(year);
  });

  it("by a link: one month of years limits a chart that needs longer periods", async () => {
    const years = Array.from({ length: 80 }, (_, i) => ({
      ...rows[0]!,
      id: i + 1,
      soldAt: Date.UTC(2010, i * 3, 15),
    }));
    const other = await openSales(years);
    const { chart, load, state, marked } = await setup(
      { by: { field: "soldAt", period: "month" }, total: "revenue" },
      {},
      other,
    );
    state.filters.value = { soldAt: is("eq", "2020-01") };
    /** What stood there, one after the other. */
    const seen: number[] = [];
    watch(chart.points, (points) => seen.push(points.length), { flush: "sync" });
    await load();
    expect([chart.period.value, chart.hasChoice.value]).toEqual(["month", false]);
    expect([...new Set(seen)]).toEqual([0, 1]);
    state.filters.value = {};
    state.query();
    await settle();
    expect([chart.period.value, chart.points.value.length]).toEqual(["year", 20]);
    // A click is a choice whatever the period is afterwards.
    chart.choose(chart.points.value[3]!);
    expect(marked()).toEqual(["2013-01-01"]);
    state.setFieldFilter("id", is("lte", 40));
    state.query();
    await settle();
    expect([chart.period.value, chart.hasChoice.value]).toEqual(["quarter", true]);
    expect(marked()).toEqual(["2013-01-01", "2013-04-01", "2013-07-01", "2013-10-01"]);
  });
});

describe("answers that come late or fail", () => {
  it("the old points stay until all of the new ones are there", async () => {
    const { chart, load, gate, filter } = await setup({
      by: "country",
      total: "revenue",
      limit: 2,
    });
    await load();
    const before = chart.points.value.map((p) => p.label);
    gate.close();
    await filter({ channel: is("eq", "web") });
    // The currencies, the bars, the rest.
    for (let step = 0; step < 3; step++) {
      expect([gate.held(), chart.outdated.value]).toEqual([1, true]);
      expect(chart.points.value.map((p) => p.label)).toEqual(before);
      gate.answer(0);
      await settle();
    }
    expect([gate.held(), chart.outdated.value, chart.loading.value]).toEqual([0, false, false]);
    expect(chart.points.value.map((p) => p.label)).not.toEqual(before);
  });

  it("an error takes the place of the points, a silent one does not", async () => {
    const { chart, load, gate, state } = await setup({ by: "country", total: "revenue" });
    await load();
    gate.fail(new Error("down"));
    state.query({ silent: true });
    await settle();
    expect([chart.error.value, chart.points.value.length]).toEqual([null, 5]);
    chart.refresh();
    await settle();
    expect([chart.error.value!.message, chart.points.value, chart.isEmpty.value]).toEqual([
      "down",
      [],
      false,
    ]);
    gate.fail(null);
    chart.refresh();
    await settle();
    expect([chart.error.value, chart.points.value.length]).toEqual([null, 5]);
  });

  it("a field this user does not have: nothing is asked, and it is reported", async () => {
    const onFieldsDropped = vi.fn();
    const { chart, load, sent } = await setup(
      { by: "secret", total: COUNT },
      { query: { onFieldsDropped } },
    );
    await load();
    expect([chart.points.value, chart.loading.value, sent]).toEqual([[], false, []]);
    // No row is missing: there is no chart for this user.
    expect([chart.isEmpty.value, chart.hasNothing.value]).toEqual([false, true]);
    expect(onFieldsDropped).toHaveBeenCalledTimes(1);
  });

  it("without a listener the console says which name it is, once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { chart, load, live } = await setup({ by: "contry", total: COUNT });
    await load();
    chart.refresh();
    await settle();
    live.value = { by: "country", total: "revenu" };
    await settle();
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      expect.stringMatching(/^\[atscript-ui\] Left out .*\(model\): contry\. .*misspelled/),
      expect.stringMatching(/\(model\): revenu\. /),
    ]);
  });
});

it("a label in a sentence: small only when the field shows that it is a plain word", () => {
  expect(inSentence("Country", "country")).toBe("country");
  expect(inSentence("Sold at", "soldAt", "en-GB")).toBe("sold at");
  expect(inSentence("Customer", "order.customerId")).toBe("customer");
  const others: [label: string, path: string, locale?: string][] = [
    ["VAT code", "vatCode"],
    ["SKU", "sku"],
    ["iPhone model", "iphoneModel"],
    ["Q1 result", "q1Result"],
    ["McDonald's store", "mcdonaldsStore"],
    ["German region", "region"],
    ["Land", "country"],
    ["Land", "land", "de"],
    ["Pays", "pays", "fr-FR"],
    ["", "x"],
  ];
  for (const [label, path, locale] of others) expect(inSentence(label, path, locale)).toBe(label);
});
