import type { GroupingField } from "@atscript/ui-table";
import { bucketLabel } from "@uniqu/core";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { CHOICES, choicesOver, MONTH, SCORE } from "../../__tests__/chart-choices-helpers";
import { openSales, saleRows, settle, type Row, type Sales } from "../../__tests__/sales-helpers";
import { createTableChart, type TableChartOptions } from "./chart";
import { chartMenu } from "./chart-choices";

// Another question for a chart: `byChoices` and `totalChoices`.

const DAY: GroupingField = { field: "soldAt", period: "day" };
const TZ = "Europe/Berlin";

const rows: Row[] = saleRows().map((row) => ({
  ...row,
  soldMonth: bucketLabel(row.soldAt, "month", TZ)?.slice(0, 7),
}));
let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});
const { setup, held, without } = choicesOver(() => sales);
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const said = () => (warn.mock.calls as unknown[][]).map(([message]) => String(message));

describe("the choices of a chart", () => {
  it("have the words of the title, and start with the first ones", async () => {
    const { chart, choose } = await setup(CHOICES);
    expect(chart.byChoices.value).toEqual([
      { key: "soldAt:month", label: "Sold At", period: "Month", isChosen: true },
      { key: "country", label: "Country", isChosen: false },
      { key: "channel", label: "Channel", isChosen: false },
    ]);
    expect(chart.totalChoices.value).toEqual([
      { key: "sum(revenue)", label: "Revenue", isChosen: true },
      { key: "sum(weight)", label: "Weight", isChosen: false },
      { key: "avg(score)", label: "Average score", isChosen: false },
    ]);
    expect(chart.title.value).toBe("Revenue by month");
    await choose("avg(score)");
    await choose("country");
    expect(chart.title.value).toBe("Average score by country");
    expect(said()).toEqual([]);
  });

  it("a total has the name the app gives it, in the menu and in the title; its key stays", async () => {
    const COUNT = { fn: "count", field: "*" } as const;
    const totalChoices = [
      { total: "revenue", label: "Turnover" },
      { total: COUNT, label: "Orders" },
      { total: SCORE },
      "weight",
    ];
    const { chart, state, choose, live } = await setup({ ...CHOICES, name: "main", totalChoices });
    const labels = () => chart.totalChoices.value.map(({ key, label }) => [key, label]);
    expect(labels()).toEqual([
      ["sum(revenue)", "Turnover"],
      ["count(*)", "Orders"],
      ["avg(score)", "Average score"],
      ["sum(weight)", "Weight"],
    ]);
    expect(chart.title.value).toBe("Turnover by month");
    await choose("count(*)");
    await choose("country");
    expect(chart.title.value).toBe("Orders by country");
    const kept = { main: { by: "country", total: "count(*)" } };
    expect(state.charts.value).toEqual(kept);

    // Another language, for example: the words follow, and what the user has chosen stays.
    live.value = { ...live.value, totalChoices: ["revenue", { total: COUNT, label: "Aufträge" }] };
    expect(chart.title.value).toBe("Aufträge by country");
    expect([labels()[0], state.charts.value]).toEqual([["sum(revenue)", "Revenue"], kept]);
    live.value = { ...live.value, label: "Where we sell" };
    expect(chart.title.value).toBe("Where we sell");
    expect(said()).toEqual([]);
  });

  it("the name of a choice counts for the total of the page, too, which hears no name", async () => {
    const { chart, choose, told, live } = await held({
      by: "country",
      total: SCORE,
      totalChoices: [
        { total: "revenue", label: "Turnover" },
        { total: SCORE, label: "Rating" },
      ],
    });
    expect(chart.title.value).toBe("Rating by country");
    await choose("sum(revenue)");
    expect([told, chart.title.value]).toEqual([["revenue"], "Turnover by country"]);
    live.value = { ...live.value, total: "weight" };
    await settle();
    expect(chart.title.value).toBe("Weight by country");
  });

  it("a chart without them has none, and follows the page as ever", async () => {
    const { chart, live } = await setup({ by: "country", total: "revenue" });
    expect([chart.byChoices.value, chart.totalChoices.value]).toEqual([[], []]);
    live.value = { by: "channel", total: SCORE };
    await settle();
    expect(chart.title.value).toBe("Average score by channel");
    chart.setBy("country");
    expect(chart.title.value).toBe("Average score by channel");
  });

  it("months become columns, countries bars; the old points stay until the new ones are there", async () => {
    const { chart, choose, gate } = await setup(CHOICES);
    const months = chart.points.value;
    expect(chart.type.value).toBe("columns");
    gate.close();
    await choose("country");
    expect([chart.outdated.value, chart.type.value]).toEqual([true, "columns"]);
    expect(chart.points.value).toEqual(months);
    gate.open();
    await settle();
    expect([chart.outdated.value, chart.type.value]).toEqual([false, "bars"]);
  });

  it("one can have its own type, order and limit; those of the chart count for all others", async () => {
    const { chart, choose, live } = await setup({
      byChoices: [
        MONTH,
        { by: "country", type: "donut" },
        { by: "customerId", sort: "group", limit: 3 },
      ],
      type: "line",
      totalChoices: [{ fn: "count", field: "*" }, SCORE],
    });
    // The months have holes: no line can be drawn through them.
    expect(["line", "columns"]).toContain(chart.type.value);
    await choose("country");
    expect(chart.type.value).toBe("donut");
    await choose("customerId");
    expect(chart.type.value).toBe("bars");
    expect(chart.points.value.map((point) => point.value)).toEqual([10, 11, 12]);
    expect(said()).toEqual([]);
    live.value = { ...live.value, byChoices: [MONTH, { by: "country", type: "line" }] };
    await choose("country");
    // This pair is the page's own.
    expect(said()).toEqual([expect.stringContaining('by "country" is no line')]);
  });

  it("says nothing of a pair that the user has made", async () => {
    const { choose } = await setup({
      ...CHOICES,
      byChoices: ["country", MONTH, "channel"],
      type: "donut",
      trend: true,
      sort: "group",
      limit: 20,
    });
    for (const key of ["soldAt:month", "avg(score)", "channel", "country"]) await choose(key);
    expect(said()).toEqual([]);
  });

  it("two periods of one field are two, the same one twice is one, and a developer hears of it", async () => {
    const { by, choose, chart } = await setup({
      total: "revenue",
      byChoices: ["soldAt", DAY, MONTH, { field: "soldMonth", period: "month" }],
    });
    expect(by()).toEqual([">soldAt:month", "soldAt:day", "soldMonth:month"]);
    expect(said()).toEqual([expect.stringContaining('"soldAt:month" twice')]);
    await choose("soldMonth:month");
    expect(chart.title.value).toBe("Revenue by month");
    expect(by()).toEqual(["soldAt:month", "soldAt:day", ">soldMonth:month"]);
  });

  it("without anything to show it by a developer hears of it", async () => {
    const { chart } = await setup({ total: "revenue" });
    expect(chart.hasNothing.value).toBe(true);
    expect(said()).toEqual([expect.stringContaining("A chart needs `by`")]);
  });
});

describe("a user who may not see all of them", () => {
  it("has the others, and the page hears what is missing", async () => {
    const onFieldsDropped = vi.fn();
    const { by, totals, chart } = await setup(CHOICES, {
      def: without("soldAt", "weight"),
      query: { onFieldsDropped },
    });
    expect([by(), totals()]).toEqual([
      [">country", "channel"],
      [">sum(revenue)", "avg(score)"],
    ]);
    expect(chart.title.value).toBe("Revenue by country");
    expect(onFieldsDropped.mock.calls.map(([{ fields }]) => fields)).toEqual([
      ["soldAt", "weight"],
    ]);
  });

  it("the chosen one is gone: the start counts again, and comes back with the right", async () => {
    const { by, choose, internals } = await setup(CHOICES);
    await choose("country");
    internals.init(without("country"));
    await settle();
    expect(by()).toEqual([">soldAt:month", "channel"]);
    internals.init(sales.def);
    await settle();
    expect(by()).toEqual(["soldAt:month", ">country", "channel"]);
  });

  it("without any of them has no chart", async () => {
    const { chart } = await setup(
      { byChoices: ["country", "channel"], total: "revenue" },
      { def: without("country", "channel") },
    );
    expect([chart.hasNothing.value, chart.byChoices.value]).toEqual([true, []]);
  });
});

describe("the page and the choice", () => {
  it("`by` and `total` say what it starts with", async () => {
    const { by, totals } = await setup({ ...CHOICES, by: "channel", total: SCORE });
    expect(by()).toEqual(["soldAt:month", "country", ">channel"]);
    expect(totals()).toEqual(["sum(revenue)", "sum(weight)", ">avg(score)"]);
  });

  it("shows a `by` that is no choice, and marks none", async () => {
    const { by, chart, choose } = await setup({ ...CHOICES, by: "branch" });
    expect(chart.title.value).toBe("Revenue by branch");
    expect(by()).toEqual(["soldAt:month", "country", "channel"]);
    await choose("country");
    expect(chart.title.value).toBe("Revenue by country");
  });

  it("the page holds it: it hears the choice as it has written it, and gives it back", async () => {
    const { told, by, choose, live } = await held({ ...CHOICES, by: MONTH, total: "revenue" });
    expect(told).toEqual([]);
    await choose("country");
    await choose("sum(weight)");
    expect(told).toEqual(["country", "weight"]);
    expect([live.value.by, live.value.total]).toEqual(["country", "weight"]);
    expect(by()).toEqual(["soldAt:month", ">country", "channel"]);
    await choose("soldAt:month");
    expect(told.at(-1)).toBe(MONTH);
  });

  it("a page that does not give it back keeps its own", async () => {
    const onByChange = vi.fn();
    const { by, choose } = await setup({ ...CHOICES, by: MONTH, onByChange });
    await choose("country");
    expect(onByChange.mock.calls).toEqual([["country"]]);
    expect(by()).toEqual([">soldAt:month", "country", "channel"]);
  });

  it("a page that only listens hears it, and the chart keeps it", async () => {
    const { told, by, choose } = await held(CHOICES);
    expect(told).toEqual([]);
    await choose("country");
    expect(told).toEqual(["country"]);
    expect(by()).toEqual(["soldAt:month", ">country", "channel"]);
  });

  it("the page changes `by` itself: that is what the chart shows, also after a choice", async () => {
    const { by, choose, live, chart } = await setup({ ...CHOICES, by: MONTH });
    await choose("country");
    live.value = { ...live.value, by: "channel" };
    await nextTick();
    expect(by()).toEqual(["soldAt:month", "country", ">channel"]);
    // Its first one again, in other words.
    live.value = { ...live.value, by: "soldAt" };
    await nextTick();
    expect(by()).toEqual([">soldAt:month", "country", "channel"]);
    live.value = { ...live.value, by: "branch" };
    await settle();
    expect([chart.title.value, by()]).toEqual([
      "Revenue by branch",
      ["soldAt:month", "country", "channel"],
    ]);
    // A new object that says the same is no change.
    await choose("country");
    live.value = { ...live.value };
    await nextTick();
    expect(by()).toEqual(["soldAt:month", ">country", "channel"]);
  });

  it("other choices: the chosen one stays while it is among them", async () => {
    const { by, choose, live } = await setup(CHOICES);
    await choose("country");
    live.value = { ...live.value, byChoices: ["channel", "country"] };
    await nextTick();
    expect(by()).toEqual(["channel", ">country"]);
    live.value = { ...live.value, byChoices: ["channel", "branch"] };
    await nextTick();
    expect(by()).toEqual([">channel", "branch"]);
  });
});

describe("what stays when the user chooses another field", () => {
  it("November stays chosen: by country, back again, and the second click takes it back", async () => {
    const { chart, choose, marked, state } = await setup(CHOICES);
    const point = chart.points.value.find(({ value }) => value === "2026-10-01")!;
    chart.choose(point);
    await settle();
    expect(marked()).toEqual(["2026-10-01"]);
    const all = chart.points.value.length;
    await choose("country");
    expect(state.filters.value.soldAt).toBeDefined();
    const inOctober = rows.filter((r) => r.soldMonth === "2026-10" && r.currency === "EUR");
    const sum = chart.points.value.reduce((n, { size }) => n + (size ?? 0), 0);
    expect(sum).toBeCloseTo(
      inOctober.reduce((n, r) => n + Number(r.revenue), 0),
      6,
    );
    await choose("soldAt:month");
    expect([marked(), chart.points.value.length]).toEqual([["2026-10-01"], all]);
    chart.choose(chart.points.value.find(({ value }) => value === "2026-10-01")!);
    await settle();
    expect(state.filters.value.soldAt).toBeUndefined();
  });

  it("the currency of an amount comes back after kilograms", async () => {
    const { chart, choose } = await setup(CHOICES);
    expect(chart.refs.value.map(({ value }) => value)).toEqual(["EUR", "JPY", "USD"]);
    chart.setRef("USD");
    await settle();
    await choose("sum(weight)");
    expect([chart.ref.value, chart.refs.value.length]).toEqual([
      expect.stringMatching(/kg|pcs/),
      2,
    ]);
    chart.setRef("pcs");
    await settle();
    await choose("avg(score)");
    expect(chart.refs.value).toEqual([]);
    await choose("sum(revenue)");
    expect(chart.ref.value).toBe("USD");
    await choose("sum(weight)");
    expect(chart.ref.value).toBe("pcs");
  });
});

describe("a chart with a name", () => {
  const NAMED: TableChartOptions = { ...CHOICES, name: "main" };

  it("writes its choice into the state of the table: nothing for the start", async () => {
    const { state, choose, pages, chart } = await setup(NAMED);
    const calls = pages.mock.calls.length;
    expect(state.charts.value).toEqual({});
    await choose("country");
    expect(state.charts.value).toEqual({ main: { by: "country" } });
    await choose("avg(score)");
    expect(state.charts.value).toEqual({ main: { by: "country", total: "avg(score)" } });
    await choose("soldAt:month");
    await choose("sum(revenue)");
    expect(state.charts.value).toEqual({});
    expect(chart.title.value).toBe("Revenue by month");
    expect(pages.mock.calls).toHaveLength(calls);
  });

  it("two charts with one name show the same, where they can, and a developer hears of it", async () => {
    const { state, choose, chart, live } = await setup({ ...NAMED, name: "twice" });
    const other = createTableChart(state, () => ({
      name: "twice",
      byChoices: ["channel", "country"],
      total: "revenue",
    }));
    const stop = other.start();
    await settle();
    expect(said()).toEqual([expect.stringContaining('name "twice"')]);
    expect(other.title.value).toBe("Revenue by channel");
    await choose("country");
    expect(other.title.value).toBe("Revenue by country");
    other.setBy("channel");
    await settle();
    // Its start: the other one goes back to its own.
    expect([other.title.value, chart.title.value]).toEqual([
      "Revenue by channel",
      "Revenue by month",
    ]);
    stop();
    expect([...state.grouped.chartNames.value]).toEqual([["twice", 1]]);
    live.value = { ...live.value, name: undefined };
    await nextTick();
    expect([...state.grouped.chartNames.value]).toEqual([]);
  });

  it("a chart that comes in place of another one with its name says nothing", async () => {
    const { state, stopChart } = await setup({ ...NAMED, name: "moved" });
    const next = createTableChart(state, () => ({ ...NAMED, name: "moved" }));
    const stop = next.start();
    stopChart();
    await settle();
    expect(said()).toEqual([]);
    stop();
  });
});

describe("the menu at the title", () => {
  const t = (id: string) => id;
  const partsOf = async (options: TableChartOptions) => {
    const { chart } = await setup(options);
    const { byChoices, totalChoices, setBy, setTotal } = chart;
    const now = { byChoices: byChoices.value, totalChoices: totalChoices.value, setBy, setTotal };
    return chartMenu(now, t).map(({ label, choices }) => [label, choices.length]);
  };
  it("has the lists with something to choose; without one there is no button", async () => {
    expect(await partsOf(CHOICES)).toEqual([
      ["UI_CHART_MENU_BY", 3],
      ["UI_CHART_MENU_TOTAL", 3],
    ]);
    expect(await partsOf({ ...CHOICES, totalChoices: ["revenue"] })).toEqual([
      ["UI_CHART_MENU_BY", 3],
    ]);
    expect(await partsOf({ byChoices: ["country"], totalChoices: ["revenue"] })).toEqual([]);
    // Another one is shown: there is a way back.
    expect(await partsOf({ by: "channel", byChoices: ["country"] })).toEqual([
      ["UI_CHART_MENU_BY", 1],
    ]);
  });
});
