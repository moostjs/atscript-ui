import { beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { CHOICES, choicesOver, MONTH } from "../../__tests__/chart-choices-helpers";
import { openSales, saleRows, settle, type Sales } from "../../__tests__/sales-helpers";
import { createTableChart, type TableChartOptions } from "./chart";

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});
const { setup, held, without } = choicesOver(() => sales);

const NAMED: TableChartOptions = { ...CHOICES, name: "main" };
const VISIT = { onUrlQueryChange: () => {} };

describe("what the user has chosen in a chart, in the address", () => {
  it("is in the address, and an address sets it; one without it is the start", async () => {
    const urls: string[] = [];
    const { state, choose, by, totals } = await setup(NAMED, {
      query: { onUrlQueryChange: (url) => urls.push(url) },
    });
    await choose("country");
    await choose("sum(weight)");
    expect(urls.map((url) => /\$chart[^&]*/.exec(url)?.[0])).toEqual([
      "$chart.main=country",
      "$chart.main=country/weight",
    ]);
    const start = urls[0]!.replace("$chart.main=country&", "");
    // Back, to before the first choice.
    state.applyUrlQuery(start);
    await settle();
    expect([by()[0], totals()[0]]).toEqual([">soldAt:month", ">sum(revenue)"]);
    state.applyUrlQuery(urls[1]!);
    await settle();
    expect([by()[1], totals()[1]]).toEqual([">country", ">sum(weight)"]);
    // Nothing of that is a change of the user.
    expect(urls).toHaveLength(2);
  });

  it("an address with what it does not offer changes nothing, and stays for others", async () => {
    const { state, by, totals, chart, choose } = await setup(NAMED, { query: VISIT });
    state.applyUrlQuery("$chart.main=branch/fee&$chart.other=country&$snapshot");
    await settle();
    expect([by()[0], totals()[0]]).toEqual([">soldAt:month", ">sum(revenue)"]);
    expect(chart.title.value).toBe("Revenue by month");
    expect(state.charts.value.other).toEqual({ by: "country" });
    // The half that is offered counts.
    state.applyUrlQuery("$chart.main=branch/weight&$snapshot");
    await settle();
    expect(chart.title.value).toBe("Weight by month");
    await choose("country");
    expect(state.charts.value).toEqual({ main: { by: "country", total: "sum(weight)" } });
  });

  it("an address with a field that this user may not see: the first one left", async () => {
    const { state, chart } = await setup(NAMED, { def: without("country"), query: VISIT });
    state.applyUrlQuery("$chart.main=country&$snapshot");
    await settle();
    expect(chart.title.value).toBe("Revenue by month");
  });
  it("the page holds the choice: it hears what the address says, and what the start is", async () => {
    const options = { ...NAMED, by: MONTH, total: "revenue" };
    const { state, told, live } = await held(options, { query: VISIT });
    state.applyUrlQuery("$chart.main=country/weight&$snapshot");
    await settle();
    expect(told).toEqual(["country", "weight"]);
    expect(live.value.by).toBe("country");
    state.applyUrlQuery("$snapshot");
    await settle();
    expect(told.slice(2)).toEqual([MONTH, "revenue"]);
    live.value = { ...live.value, by: "channel" };
    await nextTick();
    expect(state.charts.value).toEqual({ main: { by: "channel" } });
  });

  it("a chart that comes later on the page tells the page of it, too", async () => {
    const { state } = await setup({ by: "country", total: "revenue" }, { query: VISIT });
    state.applyUrlQuery("$chart.late=country&$snapshot");
    await settle();
    const onByChange = vi.fn();
    const late = createTableChart(state, () => ({
      ...CHOICES,
      name: "late",
      by: MONTH,
      onByChange,
    }));
    const stop = late.start();
    await settle();
    expect(onByChange.mock.calls).toEqual([["country"]]);
    expect(late.title.value).toBe("Revenue by country");
    stop();
  });
  it("stays out of it with `charts: false`", async () => {
    const onUrlQueryChange = vi.fn();
    const { state, choose, chart } = await setup(NAMED, {
      query: { onUrlQueryChange, urlQuerySync: { charts: false } },
    });
    await choose("country");
    expect(onUrlQueryChange).not.toHaveBeenCalled();
    state.applyUrlQuery("$chart.main=channel&$snapshot");
    await settle();
    expect(chart.title.value).toBe("Revenue by country");
  });
});
