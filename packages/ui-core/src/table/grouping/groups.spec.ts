import type { FieldFilters, TableGroupingInput } from "@atscript/ui-table";
import { totalKey } from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { computed, nextTick, ref, watch } from "vue";
import {
  bundlesOf,
  limitServer,
  openSales,
  saleRows,
  settle,
  startSales,
  stopTime,
  type Row,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import { createMockMeta, stubClient } from "../../__tests__/table-helpers";
import type { ReactiveTableState } from "../types";
import {
  createTableGroups,
  nearestGroup,
  rowCountOf,
  tallOf,
  type GroupRow,
  type TableGroups,
} from "./groups";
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
  { pageSize, own, ...opts }: SalesTableOptions & { pageSize?: number; own?: Sales } = {},
  isLoaded = true,
) {
  const table = await startSales(own ?? sales, { grouping, ...opts });
  const groups = createTableGroups(table.state, () => ({ pageSize }));
  const stop = groups.start();
  if (isLoaded) await table.load();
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
/** Sets the filters as a user does, whose typing has come to its end. */
async function typeFilters(state: ReactiveTableState, filters: FieldFilters): Promise<void> {
  vi.useFakeTimers();
  state.filters.value = filters;
  await nextTick();
  vi.advanceTimersByTime(500);
  vi.useRealTimers();
}
/** Sales of 10 each: `A EUR`. */
const salesOf = (names: string[], from = 1): Row[] =>
  names.map((name, i) => {
    const [country, currency] = name.split(" ");
    return { ...rows[0]!, id: from + i, country, currency, revenue: "10" };
  });
const count = (fits: (row: Row) => boolean) => rows.filter(fits).length;

it("the focus of a group that is gone goes to the nearest one there is", async () => {
  const { groups } = await setup({ by: ["country", "channel"], totals: [COUNT] });
  groups.toggle(rowOf(groups, "DE"));
  await settle();
  const web = rowOf(groups, "web");
  expect(nearestGroup(groups.rows.value, web)).toBe(web.key);
  groups.closeAll();
  const { rows } = groups;
  expect(nearestGroup(rows.value, web)).toBe(rowOf(groups, "DE").key);
  expect(nearestGroup(rows.value.slice(3), web)).toBe(rowOf(groups, "FR").key);
  expect(nearestGroup([], web)).toBeUndefined();
});

describe("what says the same is the same object", () => {
  it("the other rows while one opens or closes; the headers; all of it after a silent refresh", async () => {
    const { state, groups, sent } = await setup({
      by: ["country", "channel"],
      totals: [COUNT, REVENUE],
    });
    const before = groups.rows.value;
    const headers = groups.totals.value;
    groups.toggle(rowOf(groups, "DE"));
    await settle();
    const open = groups.rows.value;
    expect(open).toHaveLength(7);
    expect(open.filter((row) => before.includes(row)).map((row) => (row as GroupRow).text)).toEqual(
      ["empty", "(empty text)", "FR", "NL"],
    );
    expect(groups.totals.value).toBe(headers);
    const asked = sent.length;
    state.query({ silent: true });
    await settle();
    expect(sent.length).toBeGreaterThan(asked);
    expect(groups.rows.value).toBe(open);
  });

  it("`filterOf` is followed also where no row changes", async () => {
    const { state, groups } = await setup({ by: ["country"], totals: [COUNT] });
    const [first] = groups.rows.value;
    const filter = computed(() => JSON.stringify(groups.filterOf(first)));
    expect(filter.value).not.toContain("-1000");
    state.filters.value = { score: [{ type: "gt", value: [-1000] }] };
    state.query();
    await settle();
    expect(groups.rows.value[0]).toMatchObject({ key: first!.key, outdated: false });
    expect(filter.value).toContain("-1000");
  });
});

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

  it("a filter taken back before its answer came: the numbers there are stay", async () => {
    const { state, groups, gate, sent } = await setup({
      by: ["country", "channel"],
      totals: [COUNT],
    });
    groups.toggle(rowOf(groups, "DE"));
    await settle();
    const before = shown(groups);
    sent.length = 0;
    gate.close();
    await typeFilters(state, { channel: eq("web") });
    expect(sent).toHaveLength(2);
    await typeFilters(state, {});
    expect([shown(groups), groups.loading.value]).toEqual([before, false]);
    expect(sent.map(({ signal }) => signal.aborted)).toEqual([true, true]);
    gate.open();
    await settle();
    expect(shown(groups)).toEqual(before);
    expect(groups.total.value!.cells[0]!.lines[0]!.text).toBe("120");
    expect(sent).toHaveLength(2);
  });

  it("another filter begins with the first page; a refresh, a sort or a total keeps what is there", async () => {
    const { state, groups } = await setup({ by: ["customerId"], totals: [COUNT] }, { pageSize: 5 });
    const more = async () => {
      await groups.loadMore(groups.rows.value.at(-1)!);
      expect(groups.rows.value).toHaveLength(11);
    };
    await more();
    await groups.refresh();
    expect(groups.rows.value).toHaveLength(11);
    groups.sortBy("group");
    await settle();
    expect(groups.rows.value).toHaveLength(11);
    state.grouping.value = { ...state.grouping.value!, totals: [COUNT, SCORE] };
    await settle();
    expect(groups.rows.value).toHaveLength(11);
    await typeFilters(state, { channel: eq("web") });
    await settle();
    expect(groups.rows.value).toHaveLength(6);
    await more();
    state.searchTerm.value = "";
    state.resetFilters();
    state.query();
    await settle();
    expect(groups.rows.value).toHaveLength(6);
  });

  it("the sort by an amount does not go by the currency of the filter before", async () => {
    const sort = { total: REVENUE, direction: "desc" as const };
    const { state, groups } = await setup({ by: ["country"], totals: [REVENUE] });
    await typeFilters(state, { currency: [{ type: "contains", value: ["EU"] }] });
    await settle();
    expect(groups.canSort(REVENUE)).toBe(true);
    // The filter still waits when the sort is chosen, and the sort takes it along.
    state.filters.value = { currency: [{ type: "contains", value: ["US"] }] };
    await nextTick();
    state.grouping.value = { ...state.grouping.value!, sort };
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await settle();
    const values = groups.rows.value.map((r) =>
      Number((r as GroupRow).cells[0]!.lines[0]!.entry!.value),
    );
    expect(values.length).toBeGreaterThan(2);
    expect(values).toEqual(values.toSorted((a, b) => b - a));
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

describe("a second currency", () => {
  const lineTexts = (groups: TableGroups, text: string) =>
    rowOf(groups, text).cells[0]!.lines.map((l) => l.entry!.refs!.currency);

  it("comes in with another filter, right behind the end of a page", async () => {
    const own = await openSales(salesOf(["A EUR", "B EUR", "B USD", "C EUR"]));
    const { state, groups, gate } = await setup(
      { by: ["country"], totals: [REVENUE] },
      { own, pageSize: 2 },
    );
    await typeFilters(state, { currency: [{ type: "contains", value: ["EU"] }] });
    await settle();
    gate.close();
    await typeFilters(state, {});
    gate.open();
    await settle();
    expect(lineTexts(groups, "B")).toEqual(["EUR", "USD"]);
    await groups.loadMore(groups.rows.value.at(-1)!);
    expect(shown(groups).map((line) => line[0])).toEqual(["A", "B", "C"]);
    expect(lineTexts(groups, "B")).toEqual(["EUR", "USD"]);
  });

  it("was sold after the first page came: the level is loaded again", async () => {
    const own = await openSales(salesOf(["A EUR", "B EUR", "C EUR", "D EUR", "E EUR"]));
    const { groups } = await setup({ by: ["country"], totals: [REVENUE] }, { own, pageSize: 2 });
    await own.insert(salesOf(["B USD"], 10));
    // As before the page came: the line over all rows is not loaded again.
    const known = groups.rows.value.length;
    expect(known).toBe(3);
    await groups.loadMore(groups.rows.value.at(-1)!);
    expect(lineTexts(groups, "B")).toEqual(["EUR", "USD"]);
    await groups.loadMore(groups.rows.value.at(-1)!);
    expect(shown(groups).map((line) => line[0])).toEqual(["A", "B", "C", "D", "E"]);
  });
});

describe("many levels at once", () => {
  const isInner = ({ query }: { query: { filter?: object } }) =>
    Object.keys(query.filter ?? {}).length > 0;

  // WHY: 36 requests one after the other at three levels: a server with a limit answered 429.
  it("three requests at a time, sent together, after the first level and the line over all rows", async () => {
    const { state, groups, gate, sent } = await setup({
      by: ["customerId", "country"],
      totals: [COUNT],
    });
    const bundles = bundlesOf(state);
    gate.close();
    await groups.openAll();
    await settle();
    expect([sent.length, gate.held(), bundles]).toEqual([5, 3, [3]]);
    for (const held of [2, 1]) {
      gate.answer(0);
      await settle();
      expect([sent.length, gate.held()]).toEqual([5, held]);
    }
    gate.answer(0);
    await settle();
    expect([sent.length, gate.held(), bundles]).toEqual([8, 3, [3, 3]]);

    // What waits and is not needed any more is never sent, and the refresh does not queue behind it.
    sent.length = 0;
    bundles.length = 0;
    void groups.refresh();
    await settle();
    expect(sent.map(isInner)).toEqual([false, false]);
    gate.open();
    await vi.waitFor(() => expect(sent).toHaveLength(2 + 13));
    await settle();
    expect(bundles.every((size) => size <= 3)).toBe(true);
    expect(groups.rows.value.some((row) => row.kind === "group" && row.loading)).toBe(false);
  });

  // WHY: with three at a time and an answer in 25 ms, a server that takes 40 a second still said 429.
  it("a server with a limit gets them all in the end, and nothing says failed", async () => {
    const all = {
      by: ["country", "channel", { field: "soldAt", period: "month" }, "isPaid"],
      totals: [COUNT],
    } as const;
    const free = await setup(all);
    await free.groups.openAll();
    await vi.waitFor(() =>
      expect(free.groups.rows.value.some((row) => row.kind === "group" && row.loading)).toBe(false),
    );
    const { state, groups } = await setup(all);
    const problems = vi.fn();
    state.grouped.reportError = problems;
    stopTime();
    const { seen, run } = limitServer(state, 40);
    const isLoading = () => groups.rows.value.some((row) => row.kind === "group" && row.loading);
    const work = groups.openAll().then(async () => {
      while (isLoading()) await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await run(work);
    expect(seen.refused).toBeGreaterThan(0);
    expect(seen.sent - seen.refused).toBeGreaterThanOrEqual(75);
    expect(shown(groups)).toEqual(shown(free.groups));
    expect(problems).not.toHaveBeenCalled();
  });

  // WHY: a group stood there with a spinner for up to 20 seconds, and nothing said why.
  it("says that the server is busy after two seconds, until the groups are there", async () => {
    const { state, groups } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    stopTime();
    const { aggregate } = state.grouped;
    state.grouped.aggregate = () =>
      Promise.reject(
        Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 6 } }] }),
      );
    await groups.openAll();
    await vi.advanceTimersByTimeAsync(1900);
    expect([groups.note.value, groups.message.value]).toEqual(["", ""]);
    await vi.advanceTimersByTimeAsync(200);
    const busy = "The server is busy, waiting…";
    expect([groups.note.value, groups.message.value]).toEqual([busy, busy]);
    state.grouped.aggregate = aggregate;
    await vi.advanceTimersByTimeAsync(5000);
    expect([groups.note.value, groups.message.value]).toEqual(["", ""]);
    expect(groups.rows.value.length).toBeGreaterThan(6);
  });

  it("other rows asked for while it waits: the wait is over", async () => {
    const { state, groups, sent } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    stopTime();
    const { aggregate } = state.grouped;
    state.grouped.aggregate = () =>
      Promise.reject(Object.assign(new Error("Too many requests"), { status: 429 }));
    groups.toggle(rowOf(groups, "DE"));
    await settle();
    expect(rowOf(groups, "DE").loading).toBe(true);
    state.grouped.aggregate = aggregate;
    sent.length = 0;
    void groups.refresh();
    await settle();
    await settle();
    // Without the time having gone on.
    expect(sent.length).toBeGreaterThanOrEqual(3);
    expect(rowOf(groups, "DE").loading).toBe(false);
  });

  it("two groups opened one after the other load side by side", async () => {
    const { groups, gate } = await setup({ by: ["country", "channel"], totals: [COUNT] });
    gate.close();
    for (const [i, name] of ["DE", "FR", "NL"].entries()) {
      groups.toggle(rowOf(groups, name));
      await settle();
      expect(gate.held()).toBe(i + 1);
    }
    gate.open();
    await settle();
  });

  it("a level that fails says so, and the others go on", async () => {
    const { groups, gate, sent } = await setup({
      by: ["customerId", "country"],
      totals: [COUNT],
    });
    gate.close();
    await groups.openAll();
    await settle();
    gate.answer(1, new Error("no"));
    gate.open();
    await vi.waitFor(() => expect(sent).toHaveLength(2 + 13));
    await settle();
    expect(groups.rows.value.filter((row) => row.kind === "failed")).toHaveLength(1);
    expect(groups.rows.value.some((row) => row.kind === "group" && row.loading)).toBe(false);
  });

  it("the levels at the top overtake those that wait", async () => {
    const { state, groups, gate, sent } = await setup({
      by: ["customerId", "country"],
      totals: [COUNT],
    });
    gate.close();
    await groups.openAll();
    await settle();
    sent.length = 0;
    const others = ["channel", "currency", "unit", "country"];
    for (const by of others) createTableTotals(state, () => ({ by })).start();
    await settle();
    // Six in all.
    expect(sent.map(({ query }) => query.controls.$groupBy)).toEqual(
      others.slice(0, 3).map((by) => [by]),
    );
    // Those of the groups are held first.
    for (let i = 0; i < 3; i++) gate.answer(0);
    await settle();
    expect(sent[3]!.query.controls.$groupBy).toEqual(["country"]);
    expect(isInner(sent[3]!)).toBe(false);
    gate.open();
    await vi.waitFor(() =>
      expect(groups.rows.value.some((row) => row.kind === "group" && row.loading)).toBe(false),
    );
  });
});

describe("answers one soon after the other", () => {
  it("are shown together; the first one and the last one at once", async () => {
    const { groups, gate } = await setup({ by: ["customerId", "country"], totals: [COUNT] });
    let updates = 0;
    const stopWatch = watch(groups.rows, () => updates++, { flush: "sync" });
    gate.close();
    await groups.openAll();
    const isLoading = () =>
      groups.rows.value.filter((row) => row.kind === "group" && row.loading).length;
    expect(isLoading()).toBe(13);
    updates = 0;
    vi.useFakeTimers();
    const answerOne = async () => {
      gate.answer(0);
      await settle();
    };
    await answerOne();
    expect([updates, isLoading()]).toEqual([1, 12]);
    for (let i = 0; i < 5; i++) await answerOne();
    expect([updates, isLoading()]).toEqual([1, 12]);
    vi.advanceTimersByTime(100);
    expect([updates, isLoading()]).toEqual([2, 7]);
    for (let i = 0; i < 7; i++) await answerOne();
    expect([updates, isLoading()]).toEqual([3, 0]);
    vi.advanceTimersByTime(1000);
    expect(updates).toBe(3);
    stopWatch();
  });

  it("what waits for a page goes on when its groups are there", async () => {
    const { groups, gate } = await setup(
      { by: ["customerId", "country"], totals: [COUNT] },
      { pageSize: 5 },
    );
    gate.close();
    await groups.openAll();
    const more = groups.loadMore(groups.rows.value.at(-1)!);
    vi.useFakeTimers();
    gate.answer(0);
    await settle();
    const known = groups.rows.value.length;
    let key: string | undefined;
    void more.then((first) => (key = first));
    gate.answer(2);
    await settle();
    expect([key, groups.rows.value.length]).toEqual([undefined, known]);
    vi.advanceTimersByTime(100);
    await settle();
    expect(groups.rows.value.some((row) => row.key === key)).toBe(true);
  });
});

describe("what is old", () => {
  const marks = (groups: TableGroups) => [groups.loading.value, groups.outdated.value];

  it("nothing during the first load, whichever part comes first", async () => {
    for (const first of [0, 1]) {
      const { groups, gate, load } = await setup({ by: ["country"], totals: [COUNT] }, {}, false);
      gate.close();
      await load();
      expect(marks(groups)).toEqual([true, false]);
      gate.answer(first);
      await settle();
      // The line alone: the groups are still to come. The groups alone are enough to show.
      expect([marks(groups), groups.rows.value.length]).toEqual(
        first === 0 ? [[true, false], 0] : [[false, false], 5],
      );
      gate.open();
      await settle();
      expect(marks(groups)).toEqual([false, false]);
      expect(groups.total.value).not.toBeNull();
    }
  });

  it("each part until it has come, but no error and no empty table", async () => {
    const { state, groups, gate } = await setup({ by: ["country"], totals: [COUNT] });
    for (const first of [0, 1]) {
      gate.close();
      state.query();
      await nextTick();
      gate.answer(first);
      await settle();
      expect(marks(groups)).toEqual([true, true]);
      gate.open();
      await settle();
      expect(marks(groups)).toEqual([false, false]);
    }

    gate.close();
    state.query();
    await nextTick();
    gate.answer(0, new Error("down"));
    gate.open();
    await settle();
    gate.close();
    state.query();
    await nextTick();
    expect(marks(groups)).toEqual([true, false]);
    // The groups are there; the error stays until the line has come too.
    gate.answer(1);
    await settle();
    expect([marks(groups), groups.error.value?.message]).toEqual([[true, false], "down"]);
    gate.open();
    await settle();
    expect(marks(groups)).toEqual([false, false]);

    await typeFilters(state, { country: eq("nowhere") });
    await settle();
    expect(groups.isEmpty.value).toBe(true);
    gate.close();
    await typeFilters(state, {});
    expect([marks(groups), groups.total.value]).toEqual([[true, false], null]);
  });
});

describe("how many rows a group has", () => {
  it("as its total says, while that is no old number", async () => {
    const { state, groups, gate } = await setup({ by: ["country"], totals: [REVENUE, COUNT] });
    expect(rowCountOf(rowOf(groups, "DE"))).toBe(count((row) => row.country === "DE"));
    gate.close();
    state.query();
    await nextTick();
    expect(rowCountOf(rowOf(groups, "DE"))).toBeUndefined();
  });

  it("unknown without that total", async () => {
    const { groups } = await setup({ by: ["country"], totals: [REVENUE] });
    expect(rowCountOf(rowOf(groups, "DE"))).toBeUndefined();
  });
});

describe("refreshes, while the rows are held back", () => {
  it("a silent one does not swallow a page the user has asked for, nor its error", async () => {
    const { state, groups, gate } = await setup(
      { by: ["customerId"], totals: [COUNT] },
      { pageSize: 5 },
    );
    gate.close();
    const loaded = groups.loadMore(groups.rows.value.at(-1)!);
    state.query({ silent: true });
    await nextTick();
    expect(groups.rows.value.at(-1)).toMatchObject({ kind: "more", loading: true });
    gate.open();
    expect(await loaded).toBe(groups.rows.value[5]!.key);
    expect(groups.rows.value).toHaveLength(11);

    state.query({ silent: true });
    await settle();
    gate.fail(new Error("down"));
    await groups.loadMore(groups.rows.value.at(-1)!);
    expect(groups.rows.value.at(-1)).toMatchObject({ kind: "failed" });
    expect(groups.rows.value).toHaveLength(11);
  });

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

  it("`blockQuery` holds everything back: nothing loads or is empty, then all goes out once", async () => {
    const isHeld = ref(true);
    const { state, groups, sent, pages, gate } = await setup(
      { by: ["country", "channel"], totals: [COUNT] },
      { query: { blockQuery: () => isHeld.value, queryRows: true } },
    );
    const numbers = createTableTotals(state);
    numbers.start();
    const marks = () => [
      ...[groups, numbers].flatMap((unit) => [unit.loading.value, unit.outdated.value]),
      groups.isEmpty.value,
      groups.message.value,
    ];
    const nothing = [false, false, false, false, false, ""];
    state.query();
    await groups.refresh();
    await settle();
    expect([sent.length, pages.mock.calls.length, shown(groups), marks()]).toEqual([
      0,
      0,
      [],
      nothing,
    ]);
    isHeld.value = false;
    await settle();
    expect([sent.length, pages.mock.calls.length, shown(groups).length]).toEqual([2, 1, 5]);

    // Held back again, what is under way too: the numbers there are stay.
    gate.close();
    groups.toggle(rowOf(groups, "DE"));
    await settle();
    const [open] = sent.splice(0).slice(2);
    isHeld.value = true;
    await nextTick();
    expect(open!.signal.aborted).toBe(true);
    gate.open();
    expect(shown(groups)).toContain("> DE: 24");
    state.filters.value = { channel: eq("web") };
    state.query();
    groups.toggle(rowOf(groups, "FR"));
    await settle();
    expect([sent.length, marks()]).toEqual([0, nothing]);
    isHeld.value = false;
    await settle();
    expect(sent).toHaveLength(4);
    expect(shown(groups)).toHaveLength(7);
    expect(rowOf(groups, "DE").cells[0]!.lines[0]!.text).toBe(
      String(count((r) => r.country === "DE" && r.channel === "web")),
    );
  });

  it("`queryRows: false` leaves the rows alone, also on a refresh, until it is `true`", async () => {
    const wantsRows = ref(false);
    const { state, sent, pages } = await setup(
      { by: ["country"], totals: [COUNT] },
      { query: { queryRows: () => wantsRows.value } },
    );
    expect(state.loading.value).toBe(false);
    state.query();
    await settle();
    expect([sent.length, pages.mock.calls.length]).toEqual([4, 0]);
    wantsRows.value = true;
    await settle();
    expect([sent.length, pages.mock.calls.length]).toEqual([4, 1]);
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

  it("a silent refresh of that line fails: the order stays, and a level that needs it asks again", async () => {
    const sort = { total: REVENUE, direction: "desc" as const };
    const { state, groups, gate, sent } = await setup(
      { by: ["country"], totals: [REVENUE] },
      { query: { forceFilters: { currency: { $regex: "/eur/i" } } } },
    );
    const values = () =>
      groups.rows.value.map((r) => Number((r as GroupRow).cells[0]!.lines[0]!.entry!.value));
    const refreshBadly = async () => {
      gate.close();
      state.query({ silent: true });
      await nextTick();
      gate.answer(gate.held() - 1);
      gate.answer(0, new Error("down"));
      gate.open();
      await settle();
    };
    await refreshBadly();
    expect(groups.error.value).toBeNull();
    sent.length = 0;
    state.grouping.value = { ...state.grouping.value!, sort };
    await settle();
    expect(sent.map(({ query }) => query.controls.$groupBy)).toEqual([
      ["currency"],
      ["country", "currency"],
    ]);
    const sorted = values().toSorted((a, b) => b - a);
    expect(values()).toEqual(sorted);

    gate.close();
    state.query({ silent: true });
    await nextTick();
    gate.answer(0, new Error("down"));
    gate.open();
    await settle();
    expect([values(), groups.loading.value, groups.error.value]).toEqual([sorted, false, null]);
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

  it("a code with a `@ui.valueLabel` takes its text from the dictionary, arranged as in the lists", async () => {
    const label = { field: "name", arrangement: "keyText" as const };
    const valueHelpInfo = { url: "/customers", targetField: "id", label };
    const valueLabel = { path: "customerName", arrangement: "text" as const };
    const def = {
      ...sales.def,
      columns: sales.def.columns.map((column) =>
        column.path === "customerId" ? { ...column, valueHelpInfo, valueLabel } : column,
      ),
    };
    const query = async () => rows.map(({ id }) => ({ id: id - 1, name: `Customer ${id}` }));
    const meta = async () => createMockMeta(["id", "name"]);
    const { groups } = await setup(
      { by: ["customerId"], totals: [COUNT] },
      { def, clientFactory: () => stubClient({ query, meta } as never) },
    );
    await settle();
    expect(shown(groups)[0]).toMatch(/^\W*Customer 1:/u);
  });
});

it("the line over all rows stays in view with up to 4 lines, on a phone with 2", () => {
  const tall = (...counts: number[]) =>
    tallOf({
      cells: counts.map((length, i) => ({
        key: String(i),
        lines: Array.from({ length }, (_, n) => ({ key: String(n), text: "", entry: undefined })),
      })),
    });
  expect([tall(), tall(1, 2), tall(1, 3), tall(4), tall(5, 1)]).toEqual([
    undefined,
    undefined,
    "phone",
    "phone",
    "always",
  ]);
});
