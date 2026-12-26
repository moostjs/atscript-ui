import type { FieldFilters, TableGroupingInput } from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import { createTableChart } from "./chart";
import { createTableTotals, type TableTotalsOptions } from "./totals";

const rows = saleRows();
let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const COUNT = { fn: "count" as const, field: "*" };
const SCORE = { fn: "sum" as const, field: "score" };
const REVENUE = { fn: "sum" as const, field: "revenue" };
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];

async function setup(
  options: TableTotalsOptions,
  grouping: TableGroupingInput = { by: ["country"], totals: [COUNT] },
  opts: SalesTableOptions = {},
) {
  const table = await startSales(sales, { grouping, ...opts });
  const live = shallowRef(options);
  const totals = createTableTotals(table.state, () => live.value);
  const stop = totals.start();
  return { ...table, live, totals, stop };
}

const lines = ({ lines }: { lines: { text: string }[] }) => lines.map((l) => l.text);

describe("the totals of one place", () => {
  it("those of the grouping, as numbers: labels first, then a line per currency", async () => {
    const { totals, load, gate, sent } = await setup({}, { totals: [COUNT, REVENUE] });
    expect([totals.loading.value, totals.outdated.value]).toEqual([true, false]);
    gate.close();
    await load();
    expect(totals.numbers.value.map((n) => [n.label, n.lines, n.loading])).toEqual([
      ["Rows", [], true],
      [totals.totals.value[1]!.label, [], true],
    ]);
    gate.open();
    await settle();
    const [count, revenue] = totals.numbers.value;
    expect([lines(count!), count!.loading]).toEqual([["120"], false]);
    expect(lines(revenue!)).toEqual([
      expect.stringMatching(/^€/),
      expect.stringMatching(/^¥/),
      expect.stringMatching(/^\$/),
    ]);
    expect(totals.rows.value).toHaveLength(1);
    expect(sent.map(({ query }) => query.controls.$groupBy)).toEqual([[], ["currency"]]);
  });

  it("no value is a dash", async () => {
    const { totals, load } = await setup(
      { totals: [REVENUE, SCORE, COUNT] },
      {},
      { query: { forceFilters: { id: 0 } } },
    );
    await load();
    expect(totals.numbers.value.map(lines)).toEqual([["–"], ["–"], ["0"]]);
  });

  it("keeps room for the most lines there were, anew with other totals or another currency", async () => {
    const eur = await setup({}, { totals: [COUNT, REVENUE] });
    const { totals, load, state, live, gate } = eur;
    const counts = () => totals.numbers.value.map((n) => n.lineCount);
    const filter = async (filters: FieldFilters) => {
      state.filters.value = filters;
      state.grouped.settleFilters();
      await settle();
      return [totals.numbers.value.map((n) => n.lines.length), counts()];
    };
    expect(counts()).toEqual([]);
    await load();
    expect(counts()).toEqual([1, 3]);
    expect(await filter({ id: [{ type: "eq", value: [1] }] })).toEqual([
      [1, 1],
      [1, 3],
    ]);
    // The user has asked for one currency: no hole below it, once its numbers are there.
    gate.close();
    await filter({ currency: eq("EUR") });
    expect(counts()).toEqual([1, 3]);
    gate.open();
    await settle();
    expect(counts()).toEqual([1, 1]);
    expect(await filter({})).toEqual([
      [1, 3],
      [1, 3],
    ]);
    // In a chart a second click is to hit the same bar.
    const chart = createTableChart(state, () => ({ by: "currency", total: COUNT }));
    chart.start();
    await settle();
    chart.choose(chart.points.value[0]!);
    await settle();
    expect([state.filters.value.currency, counts()]).toEqual([eq("EUR"), [1, 3]]);
    live.value = { totals: [REVENUE] };
    await settle();
    expect(counts()).toEqual([1]);
  });

  it("keeps the width of the longest text of each currency for as long", async () => {
    const { totals, load, state } = await setup({}, { totals: [COUNT, REVENUE] });
    const room = () => totals.numbers.value.map((n) => n.roomLines);
    const filter = async (filters: FieldFilters) => {
      state.filters.value = filters;
      state.grouped.settleFilters();
      await settle();
    };
    await load();
    const all = totals.numbers.value.map(lines);
    expect(room()).toEqual(all);
    // Each currency for itself: dollars do not take the room of yen, whose line they get.
    for (let id = 1; id < 12; id++) {
      await filter({ id: [{ type: "eq", value: [id] }] });
      expect(totals.numbers.value.map(lines)).not.toEqual(all);
      expect(room()).toEqual(all);
    }
    await filter({ currency: eq("EUR") });
    expect(room()).toEqual(totals.numbers.value.map(lines));
    // Longer ones take the place of theirs.
    const [, [one]] = room() as [string[], string[]];
    await filter({ currency: eq("EUR"), id: [{ type: "eq", value: [1] }] });
    expect(room()[1]).toEqual([one]);
  });

  it("by a field: groups in their order, up to a limit", async () => {
    const { totals, load, sent, live } = await setup({
      by: "country",
      totals: [SCORE],
      sort: { total: SCORE, direction: "desc" },
      limit: 3,
    });
    await load();
    expect(sent).toHaveLength(1);
    const values = totals.rows.value.map((row) => Number(row.cells[0]!.lines[0]!.entry!.value));
    expect(values).toEqual(values.toSorted((a, b) => b - a));
    expect([values.length, totals.more.value]).toEqual([3, true]);
    live.value = { by: { field: "soldAt", period: "year" } };
    await settle();
    expect(totals.rows.value.map((row) => row.text)).toEqual(["empty", "2026"]);
    expect(totals.more.value).toBe(false);
  });

  it("`ownFilter: false` leaves out the user's filter on its field, never one of the app", async () => {
    const { totals, load, state, sent } = await setup(
      { by: "country", ownFilter: false },
      undefined,
      {
        query: { forceFilters: { country: { $ne: "NL" } } },
      },
    );
    await load();
    const names = () => totals.rows.value.map((row) => row.text);
    expect(names()).not.toContain("NL");
    const before = names();
    sent.length = 0;
    state.filters.value = { country: eq("DE") };
    state.setResidualFilters([{ country: { $ne: "FR" } }]);
    await nextTick();
    // No other scope, so nothing to ask.
    await settle();
    expect([names(), sent.length]).toEqual([before, 0]);
    state.setFieldFilter("channel", eq("web"));
    state.query();
    await settle();
    expect(names()).toEqual(before);
    const filter = JSON.stringify(sent[0]!.query.filter);
    expect([filter.includes("web"), filter.includes("DE")]).toEqual([true, false]);
  });

  it("the old numbers stay while new ones load; an error takes their place", async () => {
    const { totals, load, state, gate } = await setup({});
    await load();
    gate.close();
    totals.refresh();
    expect([totals.loading.value, totals.outdated.value]).toEqual([true, true]);
    expect(totals.numbers.value.map((n) => [lines(n), n.loading])).toEqual([[["120"], false]]);
    gate.open();
    await settle();
    gate.fail(new Error("down"));
    totals.refresh();
    await settle();
    expect([totals.error.value!.message, totals.rows.value]).toEqual(["down", []]);
    expect(state.lastError.value!.error.message).toBe("down");
    gate.fail(null);
    totals.refresh();
    await settle();
    expect([totals.error.value, totals.rows.value.length]).toEqual([null, 1]);
  });

  it("a filter taken back before its answer came: the numbers there are stay", async () => {
    const { totals, load, state, gate, sent } = await setup({});
    await load();
    gate.close();
    state.filters.value = { channel: eq("web") };
    state.query();
    await nextTick();
    expect(sent).toHaveLength(2);
    vi.useFakeTimers();
    state.filters.value = {};
    await nextTick();
    vi.advanceTimersByTime(500);
    vi.useRealTimers();
    gate.open();
    await settle();
    expect([totals.numbers.value.map(lines), totals.outdated.value]).toEqual([[["120"]], false]);
    // The refresh counted, so it asks again; a filter alone does not.
    expect(sent).toHaveLength(3);

    sent.length = 0;
    gate.close();
    vi.useFakeTimers();
    for (const value of [[eq("web")], []]) {
      state.filters.value = value.length > 0 ? { channel: value[0]! } : {};
      await nextTick();
      vi.advanceTimersByTime(500);
    }
    vi.useRealTimers();
    gate.open();
    await settle();
    expect(sent.map(({ signal }) => signal.aborted)).toEqual([true]);
    expect([totals.numbers.value.map(lines), totals.outdated.value]).toEqual([[["120"]], false]);
  });

  it("a refresh is not answered by a request from before it", async () => {
    const { totals, load, sent, gate, state } = await setup({});
    await load();
    gate.close();
    totals.refresh();
    state.query({ silent: true });
    await nextTick();
    expect(sent).toHaveLength(3);
    expect(sent.map(({ signal }) => signal.aborted)).toEqual([false, true, false]);
    gate.open();
    await settle();
    expect(totals.loading.value).toBe(false);
  });

  it("a field this user does not have: nothing is asked, and it is reported", async () => {
    const onFieldsDropped = vi.fn();
    const { totals, load, sent } = await setup({ by: "secret" }, undefined, {
      query: { onFieldsDropped },
    });
    await load();
    expect([totals.rows.value, totals.loading.value, sent]).toEqual([[], false, []]);
    expect(onFieldsDropped).toHaveBeenCalledTimes(1);
    expect(onFieldsDropped.mock.calls[0]![0]).toMatchObject({
      source: "model",
      fields: ["secret"],
    });
  });

  it("two places by different fields share nothing, the same twice is one request", async () => {
    const { state, load, sent } = await setup({ by: "country" });
    for (const by of ["country", "channel"]) createTableTotals(state, () => ({ by })).start();
    await load();
    expect(sent.map(({ query }) => query.controls.$groupBy)).toEqual([["country"], ["channel"]]);
  });
});
