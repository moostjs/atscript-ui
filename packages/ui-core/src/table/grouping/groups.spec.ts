import type { TableGroupingInput } from "@atscript/ui-table";
import { totalKey } from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Row,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import { createMockMeta, stubClient } from "../../__tests__/table-helpers";
import { createTableGroups, type GroupRow, type TableGroups } from "./groups";
import { createTableTotals } from "./totals";

// Against a real database, whose answers the test can hold back.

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
  grouping: TableGroupingInput,
  { pageSize, ...opts }: SalesTableOptions & { pageSize?: number } = {},
) {
  const table = await startSales(sales, { grouping, ...opts });
  const groups = createTableGroups(table.state, () => ({ pageSize }));
  const stop = groups.start();
  await table.load();
  return { ...table, groups, stop };
}

/** What is seen, a line per row: `> open`, `+ can be opened`, `~ outdated`. */
const shown = (groups: TableGroups) =>
  groups.rows.value.map((row) => {
    const indent = "  ".repeat(row.level);
    if (row.kind !== "group") return `${indent}${row.kind}`;
    const mark = row.open ? "> " : row.canOpen ? "+ " : "";
    const cells = row.cells.map(({ lines }) => lines.map((l) => l.text || "_").join("|"));
    return `${indent}${mark}${row.text}: ${cells.join(", ")}${row.outdated ? " ~" : ""}${row.loading ? " ..." : ""}`;
  });
const rowOf = (groups: TableGroups, text: string) =>
  groups.rows.value.find((row) => row.kind === "group" && row.text === text) as GroupRow;
const count = (fits: (row: Row) => boolean) => rows.filter(fits).length;

describe("the levels of a table with totals", () => {
  it("open one by one, each with its own numbers, and are kept", async () => {
    const { groups, sent } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    expect(sent).toHaveLength(2);
    expect(shown(groups)).toEqual([
      "+ empty: 24",
      "+ (empty text): 24",
      "+ DE: 24",
      "+ FR: 24",
      "+ NL: 24",
    ]);
    expect(groups.total.value!.cells[0]!.lines.map((l) => l.text)).toEqual(["120"]);
    expect(groups.message.value).toBe("");

    groups.toggle(rowOf(groups, "DE"));
    expect(rowOf(groups, "DE")).toMatchObject({ open: true, loading: true });
    await settle();
    const web = count((r) => r.country === "DE" && r.channel === "web");
    expect(shown(groups).slice(2, 5)).toEqual(["> DE: 24", `  shop: ${24 - web}`, `  web: ${web}`]);
    expect(groups.message.value).toBe("DE: 2 groups");
    expect(rowOf(groups, "web")).toMatchObject({
      level: 1,
      canOpen: false,
      parents: "DE",
      pathText: "DE / web",
      isEmpty: false,
    });
    expect(rowOf(groups, "empty").isEmpty).toBe(true);

    groups.toggle(rowOf(groups, "DE"));
    expect([shown(groups).length, groups.message.value]).toEqual([5, ""]);
    groups.toggle(rowOf(groups, "DE"));
    expect(shown(groups)).toHaveLength(7);
    expect(sent).toHaveLength(3);
  });

  it("the filter of a group finds its rows, with the filters of the table and the search beside", async () => {
    const forceFilters = { score: { $gt: 3 } };
    const { state, groups } = await setup(
      { by: ["country", { field: "soldAt", period: "month" }], totals: [COUNT] },
      { query: { forceFilters } },
    );
    state.filters.value = { channel: eq("web") };
    state.query();
    await settle();
    for (const name of ["empty", "(empty text)"]) {
      groups.toggle(rowOf(groups, name));
      await settle();
    }
    const all = groups.rows.value.filter((row) => row.kind === "group");
    expect(all.length).toBeGreaterThan(8);
    for (const row of all) {
      const found = await sales.find(groups.filterOf(row).filter!);
      expect(`${row.text} ${found.length}`).toBe(`${row.text} ${row.cells[0]!.lines[0]!.text}`);
    }
    expect((await sales.find(groups.filterOf().filter!)).length).toBe(
      count((r) => r.score > 3 && r.channel === "web"),
    );
    state.searchTerm.value = "tea";
    void groups.refresh();
    expect(groups.filterOf(all[0]!).search).toBe("tea");
  });

  it("two currencies: lines in the same order in every cell; page by page, then the rows", async () => {
    const fee = { fn: "sum" as const, field: "fee" };
    const weight = { fn: "sum" as const, field: "weight" };
    const { groups } = await setup(
      { by: ["customerId", "country"], totals: [REVENUE, COUNT, fee, weight] },
      {
        pageSize: 5,
        query: { forceFilters: { currency: { $in: ["EUR", "USD"] } } },
      },
    );
    const inScope = rows.filter((r) => r.currency !== "JPY");
    expect(groups.rows.value.map((r) => r.kind)).toEqual([...Array(5).fill("group"), "more"]);
    const more = groups.rows.value.at(-1)!;
    const loaded = groups.loadMore(more);
    expect(groups.rows.value.at(-1)).toMatchObject({ kind: "more", loading: true });
    expect(await loaded).toBe(groups.rows.value[5]!.key);
    expect(groups.rows.value).toHaveLength(11);
    await groups.loadMore(groups.rows.value.at(-1)!);
    expect(groups.rows.value.map((r) => (r as GroupRow).value)).toEqual(
      [...new Set(inScope.map((r) => r.customerId))].toSorted((a, b) => a - b),
    );

    const row = groups.rows.value[1] as GroupRow;
    const own = inScope.filter((r) => r.customerId === row.value);
    const codes = ["EUR", "USD"].filter((code) => own.some((r) => r.currency === code));
    expect(codes).toEqual(["EUR", "USD"]);
    const [revenue, rowCount, fees, weights] = row.cells;
    expect(revenue!.lines.map((l) => l.entry!.refs!.currency)).toEqual(codes);
    expect(fees!.lines.map((l) => l.entry!.refs!.currency)).toEqual(codes);
    expect(revenue!.lines.map((l) => Number(l.entry!.value))).toEqual(
      codes.map((code) =>
        own.filter((r) => r.currency === code).reduce((sum, r) => sum + Number(r.revenue), 0),
      ),
    );
    expect(rowCount!.lines.map((l) => l.text)).toEqual([String(own.length)]);
    expect(weights!.lines).toHaveLength(2);
    expect(await sales.find(groups.filterOf(row).filter!)).toHaveLength(own.length);
  });

  it("a level that fails has a row to try again; the others stay", async () => {
    const { groups, gate, state } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    gate.fail(new Error("down"));
    groups.toggle(rowOf(groups, "DE"));
    await settle();
    const failed = groups.rows.value[3]!;
    expect(failed).toMatchObject({
      kind: "failed",
      level: 1,
      parents: "DE",
      parentKey: rowOf(groups, "DE").key,
      error: { message: "down" },
    });
    expect([groups.error.value, groups.message.value]).toEqual([null, ""]);
    expect(state.lastError.value).toMatchObject({ kind: "query" });
    gate.fail(null);
    const first = await groups.loadMore(failed);
    expect(shown(groups).slice(2, 5)).toEqual([
      "> DE: 24",
      expect.stringContaining("shop"),
      expect.stringContaining("web"),
    ]);
    expect(first).toBe(groups.rows.value[3]!.key);
  });

  it("the first level fails: nothing but the error, until a refresh", async () => {
    const { groups, gate, state } = await setup({ by: ["country"], totals: [COUNT] });
    gate.fail(new Error("down"));
    state.query();
    await settle();
    expect(groups.error.value!.message).toBe("down");
    expect([groups.rows.value, groups.total.value, groups.isEmpty.value]).toEqual([
      [],
      null,
      false,
    ]);
    gate.fail(null);
    expect(await groups.refresh()).toBe(groups.rows.value[0]!.key);
    expect(groups.error.value).toBeNull();
  });

  it("no rows is no error, and has no total", async () => {
    const { groups } = await setup(
      { by: ["country"], totals: [COUNT] },
      { query: { forceFilters: { id: 0 } } },
    );
    expect([groups.isEmpty.value, groups.rows.value, groups.total.value]).toEqual([true, [], null]);
  });

  it("without levels there are the totals alone", async () => {
    const { groups, sent } = await setup({ by: [], totals: [COUNT] });
    expect([groups.rows.value, groups.isEmpty.value, sent.length]).toEqual([[], false, 1]);
    expect(groups.total.value).not.toBeNull();
  });

  it("asks for 100 groups at most, and says so once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sent } = await setup({ by: ["country"], totals: [COUNT] }, { pageSize: 1000 });
    const limits = sent.flatMap(({ query }) => query.controls.$limit ?? []);
    expect(limits).toEqual([101]);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe("changes", () => {
  it("a filter being typed waits; open groups stay open, and old numbers until the new ones come", async () => {
    const { state, groups, gate, sent } = await setup({
      by: ["country", "channel"],
      totals: [COUNT],
    });
    groups.toggle(rowOf(groups, "DE"));
    groups.toggle(rowOf(groups, "FR"));
    await settle();
    const before = shown(groups);
    sent.length = 0;
    vi.useFakeTimers();
    for (const value of ["we", "web"]) {
      state.filters.value = { channel: eq(value) };
      await nextTick();
      vi.advanceTimersByTime(300);
    }
    expect([sent.length, groups.loading.value]).toEqual([0, false]);
    gate.close();
    vi.advanceTimersByTime(200);
    expect(sent).toHaveLength(2);
    expect([groups.loading.value, groups.outdated.value]).toEqual([true, true]);
    expect(shown(groups).map((line) => line.replace(/( ~)?( \.\.\.)?$/, ""))).toEqual(before);
    expect(groups.rows.value.every((row) => (row as GroupRow).outdated)).toBe(true);

    // A newer change wins over the older answer.
    state.setFieldFilter("country", eq("DE"));
    await nextTick();
    vi.advanceTimersByTime(500);
    expect(sent.slice(0, 2).every(({ signal }) => signal.aborted)).toBe(true);
    vi.useRealTimers();
    gate.open();
    await settle();
    const web = count((r) => r.country === "DE" && r.channel === "web");
    expect(shown(groups)).toEqual([`> DE: ${web}`, `  web: ${web}`]);
    expect(groups.loading.value).toBe(false);

    // Groups that are back are open as before.
    state.resetFilters();
    state.query();
    await settle();
    expect(shown(groups)).toEqual(before);
  });

  it("another total, sort or level closes nothing and loads only what is needed", async () => {
    const { state, groups, sent } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    groups.toggle(rowOf(groups, "DE"));
    await settle();
    const change = async (next: object) => {
      sent.length = 0;
      state.grouping.value = { ...state.grouping.value!, ...next };
      await nextTick();
      const during = groups.rows.value.length;
      await settle();
      return [during, sent.length, groups.rows.value.length];
    };
    // The line over all rows, the first level and the open one.
    expect(await change({ totals: [COUNT, SCORE] })).toEqual([7, 3, 7]);
    // In another order the numbers are the same.
    expect(await change({ totals: [SCORE, COUNT] })).toEqual([7, 0, 7]);
    // Not the line over all rows.
    expect(await change({ sort: { total: SCORE, direction: "desc" } })).toEqual([7, 2, 7]);
    // A level more, below the open one; then another one in its place.
    const by = state.grouping.value!.by;
    expect(await change({ by: [...by, { field: "isPaid" }] })).toEqual([7, 0, 7]);
    expect(rowOf(groups, "web").canOpen).toBe(true);
    expect(await change({ by: [by[0]!, { field: "isPaid" }] })).toEqual([5, 1, 7]);
    expect(rowOf(groups, "DE").open).toBe(true);
  });

  it("a level with several pages is loaded again page by page", async () => {
    const { state, groups, sent } = await setup(
      { by: ["customerId"], totals: [COUNT] },
      { pageSize: 5 },
    );
    await groups.loadMore(groups.rows.value.at(-1)!);
    sent.length = 0;
    state.query();
    await settle();
    const pages = sent
      .map(({ query }) => query.controls)
      .filter((c) => c.$groupBy!.length > 0)
      .map(({ $limit, $skip }) => [$limit, $skip]);
    expect(pages).toEqual([
      [6, undefined],
      [6, 5],
    ]);
    expect(groups.rows.value.map((r) => r.kind)).toEqual([...Array(10).fill("group"), "more"]);
  });

  it("the zone counts only where there are periods", async () => {
    const timeZone = ref("Europe/Berlin");
    const { state, sent } = await setup(
      { by: ["country"], totals: [COUNT] },
      { query: { timeZone } },
    );
    timeZone.value = "Asia/Tokyo";
    await settle();
    expect(sent).toHaveLength(2);
    state.grouping.value = { ...state.grouping.value!, by: [{ field: "soldAt", period: "day" }] };
    await settle();
    expect(sent).toHaveLength(3);
    timeZone.value = "Europe/Berlin";
    await settle();
    expect(sent).toHaveLength(4);
  });
});

describe("refreshes, while the rows are held back", () => {
  it("a loud one shows, a silent one does not, and one that fails keeps the numbers", async () => {
    const { state, groups, gate, sent, pages } = await setup({ by: ["country"], totals: [COUNT] });
    const refresh = async (run: () => void) => {
      sent.length = 0;
      gate.close();
      run();
      await nextTick();
      const loading = groups.loading.value;
      gate.open();
      await settle();
      return [loading, sent.length];
    };
    expect(await refresh(() => state.query())).toEqual([true, 2]);
    expect(await refresh(() => state.invalidate())).toEqual([true, 2]);
    expect(await refresh(() => void state.queryImmediate())).toEqual([true, 2]);
    expect(await refresh(() => state.query({ silent: true }))).toEqual([false, 2]);
    // Loud wins.
    expect(
      await refresh(() => {
        state.query({ silent: true });
        state.query();
      }),
    ).toEqual([true, 2]);

    gate.fail(new Error("down"));
    const before = shown(groups);
    expect(await refresh(() => state.query({ silent: true }))).toEqual([false, 2]);
    expect([shown(groups), groups.error.value]).toEqual([before, null]);
    const told = state.lastError.value;
    expect(told).toMatchObject({ kind: "refresh" });
    await refresh(() => state.query({ silent: true }));
    expect(state.lastError.value).toBe(told);
    expect(pages).not.toHaveBeenCalled();
  });

  it("a silent one after a failure is loud: there are no numbers that could stay", async () => {
    const { state, groups, gate } = await setup({ by: ["country"], totals: [COUNT] });
    gate.fail(new Error("down"));
    state.query();
    await settle();
    gate.fail(null);
    gate.close();
    state.query({ silent: true });
    await nextTick();
    expect(groups.loading.value).toBe(true);
    gate.open();
    await settle();
    expect([groups.error.value, groups.rows.value.length]).toEqual([null, 5]);
  });

  it("a silent one that takes the place of a loud one is loud", async () => {
    const { state, groups, gate } = await setup({ by: ["country"], totals: [COUNT] });
    gate.close();
    state.query();
    await nextTick();
    state.query({ silent: true });
    await nextTick();
    expect(groups.loading.value).toBe(true);
    gate.open();
    await settle();
    expect(groups.loading.value).toBe(false);
  });

  it("the first request waits for the URL and is sent once", async () => {
    const urlQueryReady = ref(false);
    const { state, groups, sent } = await setup(
      { by: ["country"], totals: [COUNT] },
      { query: { urlQueryReady } },
    );
    expect([sent.length, groups.loading.value]).toEqual([0, true]);
    state.applyUrlQuery("channel=web&$group=currency");
    urlQueryReady.value = true;
    await settle();
    expect(sent).toHaveLength(2);
    expect(sent.every(({ query }) => JSON.stringify(query.filter).includes("web"))).toBe(true);
    // Back: at once, without the wait of a filter being typed.
    state.applyUrlQuery("channel=shop");
    await settle();
    expect(sent).toHaveLength(4);
  });

  it("with `queryOnMount: false` it waits for the first refresh", async () => {
    const { state, groups, sent } = await setup(
      { by: ["country"], totals: [COUNT] },
      { query: { queryOnMount: false } },
    );
    expect([sent.length, groups.loading.value]).toEqual([0, false]);
    state.query();
    await settle();
    expect(sent).toHaveLength(2);
  });

  it("the same numbers in two places are asked for once; a stop and start asks nothing", async () => {
    const { state, sent, stop, groups, gate } = await setup({ by: ["country"], totals: [COUNT] });
    const numbers = createTableTotals(state);
    const stopNumbers = numbers.start();
    await settle();
    sent.length = 0;
    gate.close();
    state.query();
    await nextTick();
    expect(sent).toHaveLength(2);
    // As StrictMode does.
    stop();
    stopNumbers();
    groups.start();
    numbers.start();
    await settle();
    expect(sent).toHaveLength(2);
    expect(sent.some(({ signal }) => signal.aborted)).toBe(false);
    gate.open();
    await settle();
    expect([groups.loading.value, numbers.loading.value]).toEqual([false, false]);
  });

  it("a stop for good cancels, and a later start asks for what is missing", async () => {
    const { state, sent, stop, groups, gate } = await setup({ by: ["country"], totals: [COUNT] });
    gate.close();
    state.query();
    await nextTick();
    stop();
    await settle();
    expect(sent.slice(2).every(({ signal }) => signal.aborted)).toBe(true);
    gate.open();
    groups.start();
    await settle();
    expect(sent).toHaveLength(6);
    expect(groups.loading.value).toBe(false);
  });
});

it("the totals land before the first groups: that is still the first load", async () => {
  const { groups, state, aggregate } = await setup({ by: ["country"], totals: [COUNT] });
  const answer = aggregate.getMockImplementation()!;
  let open = () => {};
  aggregate.mockImplementation(async (query, options) => {
    if (JSON.stringify(query.controls).includes("currency")) {
      await new Promise<void>((resolve) => (open = resolve));
    }
    return answer(query, options);
  });
  state.grouping.value = { by: [{ field: "currency" }], totals: [COUNT] };
  await settle();
  expect(groups.total.value).not.toBeNull();
  expect([groups.loading.value, groups.outdated.value]).toEqual([true, false]);
  open();
  await settle();
  expect(groups.rows.value).toHaveLength(3);
  state.grouping.value = { by: [], totals: [COUNT] };
  state.query();
  await nextTick();
  expect(groups.outdated.value).toBe(true);
});

describe("open all", () => {
  it("opens level by level, stops at 100, and goes on with the next call", async () => {
    const by = ["customerId", { field: "soldAt", period: "day" as const }, "channel"];
    const { groups, state, gate } = await setup({ by, totals: [COUNT] }, { pageSize: 100 });
    const groupRows = () => groups.rows.value.filter((r) => r.kind === "group");
    const isOpen = () => groupRows().filter((r) => r.open).length;
    expect(await groups.openAll()).toEqual({ opened: 100, stopped: true });
    const told = "Opened the first 100 groups. Press Open all again for more.";
    expect([isOpen(), groups.message.value, groups.note.value]).toEqual([100, told, told]);
    // Gone with the next change.
    groups.toggle(groupRows().find((r) => r.level === 0)!);
    expect(groups.note.value).toBe("");
    groups.toggle(groupRows().find((r) => r.level === 0)!);
    const next = await groups.openAll();
    expect(next.stopped).toBe(false);
    expect([groups.message.value, groups.note.value]).toEqual(["", ""]);
    expect(next.opened).toBeGreaterThan(0);
    await settle();
    expect(groupRows().every((r) => r.open || !r.canOpen)).toBe(true);

    groups.closeAll();
    expect(groups.rows.value).toHaveLength(13);
    // Called off by closing again.
    gate.close();
    state.query();
    await nextTick();
    const called = groups.openAll();
    groups.closeAll();
    gate.open();
    expect(await called).toEqual({ opened: 0, stopped: true });
    await settle();
    expect(groups.rows.value).toHaveLength(13);
  });
});

describe("sorting", () => {
  const header = (groups: TableGroups, total: Parameters<typeof totalKey>[0]) =>
    groups.totals.value.find(({ key }) => key === totalKey(total))!;

  it("changes the model alone: a total the largest first, the group ascending", async () => {
    const { state, groups } = await setup({ by: ["country"], totals: [SCORE] });
    expect(groups.groupDirection.value).toBe("asc");
    groups.sortBy("group");
    expect(state.grouping.value!.sort).toEqual({ direction: "desc" });
    groups.sortBy("group");
    expect(state.grouping.value!.sort).toBeUndefined();
    groups.sortBy(SCORE);
    expect(state.grouping.value!.sort).toEqual({ total: SCORE, direction: "desc" });
    expect([header(groups, SCORE).direction, groups.groupDirection.value]).toEqual([
      "desc",
      undefined,
    ]);
    await settle();
    const values = groups.rows.value.map((r) =>
      Number((r as GroupRow).cells[0]!.lines[0]!.entry!.value),
    );
    expect(values).toEqual(values.toSorted((a, b) => b - a));
    groups.sortBy(SCORE);
    expect(state.grouping.value!.sort!.direction).toBe("asc");
    groups.sortBy(SCORE);
    expect(state.grouping.value!.sort!.direction).toBe("desc");
    groups.sortBy("group");
    expect(state.grouping.value!.sort).toBeUndefined();
  });

  it("not by an amount in several currencies, and the header says why", async () => {
    const weight = { fn: "sum" as const, field: "weight" };
    const { state, groups } = await setup({ by: ["country"], totals: [REVENUE, weight, COUNT] });
    expect(groups.totals.value.map(({ issue, reason }) => [issue, reason])).toEqual([
      ["currencies", "Filter by one currency first"],
      ["units", "Filter by one unit first"],
      [undefined, undefined],
    ]);
    expect(groups.canSort(REVENUE)).toBe(false);
    groups.sortBy(REVENUE);
    expect(state.grouping.value!.sort).toBeUndefined();
    // Below a level of currencies there is one.
    state.grouping.value = {
      ...state.grouping.value!,
      by: [{ field: "currency" }, { field: "country" }],
    };
    await settle();
    expect(groups.canSort(REVENUE)).toBe(true);
  });

  it("one currency is left without the filter naming it: the levels wait for the line that tells", async () => {
    const sort = { total: REVENUE, direction: "desc" as const };
    const { groups, sent } = await setup(
      { by: ["country"], totals: [REVENUE], sort },
      { query: { forceFilters: { currency: { $regex: "/eur/i" } } } },
    );
    expect(sent).toHaveLength(2);
    expect(sent[0]!.query.controls.$groupBy).toEqual(["currency"]);
    expect(groups.canSort(REVENUE)).toBe(true);
    const values = groups.rows.value.map((r) =>
      Number((r as GroupRow).cells[0]!.lines[0]!.entry!.value),
    );
    expect(values).toEqual(values.toSorted((a, b) => b - a));
  });

  it("nothing to wait for: the line and the first level go at once", async () => {
    const { groups, gate, sent, state } = await setup({ by: ["country"], totals: [REVENUE] });
    sent.length = 0;
    gate.close();
    void groups.refresh();
    expect(sent).toHaveLength(2);
    gate.open();
    await settle();
    expect(state.grouping.value).not.toBeNull();
  });
});

describe("the texts", () => {
  it("a function is shown unless it is a sum, or the field has two totals", async () => {
    const avg = { fn: "avg" as const, field: "score" };
    const max = { fn: "max" as const, field: "revenue" };
    const { state, groups } = await setup({ by: [], totals: [SCORE, max, COUNT] });
    const texts = () => groups.totals.value.map(({ label, fn, fnName }) => [label, fn, fnName]);
    const [score, revenue] = groups.totals.value.map(({ label }) => label);
    expect(texts()).toEqual([
      [score, "", "Sum"],
      [revenue, "Maximum", "Maximum"],
      ["Rows", "", ""],
    ]);
    state.grouping.value = { by: [], totals: [SCORE, avg] };
    expect(texts()).toEqual([
      [score, "Sum", "Sum"],
      [score, "Average", "Average"],
    ]);
  });

  it("codes show the texts of their dictionary, asked for in one request", async () => {
    const label = { field: "name", arrangement: "text" as const };
    const valueHelpInfo = { url: "/customers", targetField: "id", label };
    const def = {
      ...sales.def,
      columns: sales.def.columns.map((column) =>
        column.path === "customerId" ? { ...column, valueHelpInfo } : column,
      ),
    };
    const query = vi.fn(async () => rows.map(({ id }) => ({ id: id - 1, name: `Customer ${id}` })));
    const meta = async () => createMockMeta(["id", "name"]);
    const { groups } = await setup(
      { by: ["customerId", "country"], totals: [COUNT] },
      { def, clientFactory: () => stubClient({ query, meta } as never) },
    );
    await settle();
    expect(shown(groups).slice(0, 2)).toEqual([
      expect.stringContaining("Customer 1:"),
      expect.stringContaining("Customer 2:"),
    ]);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
