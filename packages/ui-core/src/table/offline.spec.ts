import type { TTableActionInfo } from "@atscript/ui-table";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { noAnswer, setBrowserOnline } from "../__tests__/dom-helpers";
import { openSales, saleRows, settle, startSales, type Sales } from "../__tests__/sales-helpers";
import {
  flushPromises,
  mockColumn,
  mockTableDef,
  rows as rowsFrom,
  startTableState,
  stubClient,
} from "../__tests__/table-helpers";
import { shallowRef } from "../reactivity";
import { createExportButton } from "./export-button";
import { createTableChart } from "./grouping/chart";
import { createTableGroups } from "./grouping/groups";
import { createTableKpis } from "./grouping/kpis";
import { createRowsPart } from "./page-parts";
import type { ReactiveTableState } from "./types";
import { createWindowRows } from "./window-rows";

const AT = new Date("2026-06-10T12:05:00Z");
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: AT }));
let stops: (() => void)[] = [];
afterEach(() => {
  setBrowserOnline(true);
  for (const stop of stops) stop();
  stops = [];
  vi.useRealTimers();
});

const COLUMNS = [mockColumn("id"), mockColumn("name"), mockColumn("city")];

/** A table of 60 rows whose connection the test can cut, and what it asks for. */
async function setup({ blockSize = 25, actions = {} as Partial<Record<string, unknown>> } = {}) {
  let isLost = false;
  let failure: Error | undefined;
  const pages = vi.fn(async (_query: unknown, page: number, size: number) => {
    if (isLost) throw noAnswer();
    if (failure) throw failure;
    const data = rowsFrom((page - 1) * size, Math.min(size, 60 - (page - 1) * size));
    return { data, count: 60, page, itemsPerPage: size, pages: 3 };
  });
  const calls = { action: vi.fn(async () => ({})), remove: vi.fn(async () => ({})) };
  const def = { ...mockTableDef(COLUMNS), ...actions };
  const { state, stop } = startTableState({
    columns: COLUMNS,
    client: stubClient({ pages, ...calls } as never),
    def,
    blockSize,
    timeZone: "Europe/Berlin",
  });
  const part = createRowsPart(state);
  stops.push(stop, part.start());
  state.columnNames.value = ["id", "name"];
  await state.queryImmediate();
  await flushPromises();
  pages.mockClear();
  return {
    state,
    pages,
    ...calls,
    note: () => part.offlineNote.value,
    lose: () => void (isLost = true),
    /** The connection is there again; the browser says it when `isTold`. */
    find: async ({ isTold = true } = {}) => {
      isLost = false;
      if (isTold) setBrowserOnline(true);
      await flushPromises();
    },
    fail: (error: Error) => void (failure = error),
  };
}
const ids = (state: ReactiveTableState) => state.results.value.map(({ id }) => id);

describe("the rows", () => {
  it("stay after a refresh without an answer, with the time they are from", async () => {
    const { state, note, lose, find, pages } = await setup();
    const before = ids(state);
    expect(note()).toBe("");
    vi.setSystemTime(new Date(AT.getTime() + 3_600_000));
    lose();
    await state.queryImmediate();
    expect(ids(state)).toEqual(before);
    expect([state.queryError.value, state.totalCount.value]).toEqual([null, 60]);
    expect(note()).toMatch(/^Offline, data from 2:05\sPM$/u);
    expect(state.lastError.value?.kind).toBe("query");

    pages.mockClear();
    await find();
    expect(pages).toHaveBeenCalledTimes(1);
    expect(note()).toBe("");
    expect(state.rowsAge.value).toMatchObject({ at: AT.getTime() + 3_600_000, isOld: false });
  });

  it("of another day have the date, too", async () => {
    const { state, note, lose } = await setup();
    vi.setSystemTime(new Date(AT.getTime() + 86_400_000));
    lose();
    await state.queryImmediate();
    expect(note()).toMatch(/^Offline, data from Jun 10, 2026, 2:05\sPM$/u);
  });

  it("of a filter that was never loaded are not available, and it stays; without it they are back", async () => {
    const { state, note, lose } = await setup();
    const before = ids(state);
    lose();
    const filter = { name: [{ type: "eq" as const, value: ["x"] }] };
    state.filters.value = filter;
    await state.queryImmediate();
    expect(ids(state)).toEqual([]);
    expect(state.queryError.value).toMatchObject({
      name: "OfflineError",
      message: "Not available offline",
      cause: { name: "TransportError" },
    });
    expect(state.filters.value).toEqual(filter);
    expect(note()).toBe("");

    state.filters.value = {};
    await state.queryImmediate();
    expect([ids(state), state.queryError.value]).toEqual([before, null]);
    expect(note()).toContain("Offline");
  });

  it("of another page are not available; back on the first one they are there", async () => {
    const { state, lose } = await setup();
    const before = ids(state);
    lose();
    state.pagination.value = { ...state.pagination.value, page: 2 };
    await settle();
    expect(state.queryError.value?.name).toBe("OfflineError");
    state.pagination.value = { ...state.pagination.value, page: 1 };
    await settle();
    expect([ids(state), state.queryError.value]).toEqual([before, null]);
  });

  it("are the same with fewer columns, and not with one that was never loaded", async () => {
    const { state, lose } = await setup();
    lose();
    state.columnNames.value = ["id"];
    await state.queryImmediate();
    expect(state.queryError.value).toBeNull();
    state.columnNames.value = ["id", "city"];
    await state.queryImmediate();
    expect(state.queryError.value?.name).toBe("OfflineError");
  });

  it("not available, they load by themselves when the connection is back: once, as a load", async () => {
    const { state, lose, find, pages } = await setup();
    lose();
    state.searchTerm.value = "x";
    await state.queryImmediate();
    pages.mockClear();
    const back = find();
    await Promise.resolve();
    expect(state.querying.value).toBe(true);
    await back;
    expect(pages).toHaveBeenCalledTimes(1);
    expect([state.queryError.value, state.results.value.length]).toEqual([null, 25]);
  });

  it("an answer that is an error is one as ever, while offline and not", async () => {
    const { state, fail, note } = await setup();
    fail(Object.assign(new Error("Boom"), { status: 500 }));
    await state.queryImmediate();
    expect([state.queryError.value?.message, note()]).toEqual(["Boom", ""]);
    expect(state.results.value).toEqual([]);
  });
});

describe("a window table", () => {
  it("rows that were never scrolled to say it once, and come with the network", async () => {
    const { state, note, lose, find } = await setup();
    state.navMode.value = "window";
    state.viewportRowCount.value = 10;
    await state.queryImmediate();
    await settle();
    lose();
    state.topIndex.value = 45;
    await state.loadRange(45, 10);
    await flushPromises();
    const window = createWindowRows(state, {
      columns: () => COLUMNS,
      select: () => "none",
      hooks: () => ({}),
      peekRow: () => false,
    });
    const notes = window.slots.value.map((slot) => [slot.errored, slot.note]);
    const first = notes.findIndex(([errored]) => errored);
    expect(first).toBeGreaterThan(-1);
    expect(notes.map(([, note]) => note).filter(Boolean)).toEqual(["Not available offline"]);
    expect(notes[first]![1]).toBe("Not available offline");
    expect(note()).toContain("Offline, data from");
    await find();
    await settle();
    expect(window.slots.value.every(({ row }) => row !== undefined)).toBe(true);
    expect(state.topIndex.value).toBe(45);
  });
});

describe("what needs the server", () => {
  const backend = { name: "ship", label: "Ship", level: "row", processor: "backend", value: "" };
  const link = { name: "open", label: "Open", level: "row", processor: "navigate", value: "/o/$1" };
  const own = { name: "mine", label: "Mine", level: "row", processor: "custom", value: "" };
  const actions = {
    canRemove: true,
    actions: { table: [], row: [backend, link, own], rows: [], default: { row: backend } },
  };

  it("is off with a reason: actions of the server and the delete; links and own actions stay on", async () => {
    const { state, lose, find, action } = await setup({ actions });
    state.rowDelete.value = true;
    const before = state.actions.cellRow;
    const reasons = () =>
      Object.fromEntries(
        state.actions.cellRow.map((one) => [one.name, one.disabledReason ?? "on"]),
      );
    expect(reasons()).toEqual({ ship: "on", open: "on", mine: "on", __remove: "on" });
    lose();
    await state.queryImmediate();
    const off = "Not possible offline";
    expect(reasons()).toEqual({ ship: off, open: "on", mine: "on", __remove: off });
    expect(state.actions.default.row?.disabledReason).toBe(off);
    expect(state.actions.others.row.map(({ name }) => name)).not.toContain("ship");
    // Also one of a list the app has given.
    await state.actions.trigger(backend as TTableActionInfo, { row: { id: 1 } });
    expect(action).not.toHaveBeenCalled();

    await find();
    expect(state.actions.cellRow.map((one, i) => one === before[i])).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("an action whose answer is lost says so in words, and the table is offline", async () => {
    const { state, action } = await setup({ actions });
    action.mockRejectedValue(noAnswer());
    const result = await state.actions.invoke(backend as TTableActionInfo, { id: 1 });
    expect(result).toMatchObject({
      ok: false,
      error: { message: "The server did not answer. Check your connection, then try again." },
    });
    expect(state.actions.cellRow[0]!.disabledReason).toBe("Not possible offline");
  });

  it("the export cannot be started; one that loses the connection says why there is no file", async () => {
    const { state, lose, find, pages } = await setup();
    const button = createExportButton(state, {
      button: shallowRef(null),
      options: () => ({ format: "csv" }),
    });
    lose();
    await button.run();
    expect(button.error.value).toBe(
      "The connection was lost, and nothing was saved. Try again when it is back.",
    );
    expect(button.off.value).toBe("Not possible offline");
    pages.mockClear();
    await button.run();
    button.show();
    expect([pages.mock.calls.length, button.open.value]).toEqual([0, false]);
    await find();
    expect(button.off.value).toBe("");
  });
});

describe("a page with totals", () => {
  let sales: Sales;
  beforeAll(async () => {
    sales = await openSales(saleRows());
  });

  async function page() {
    const table = await startSales(sales, {
      grouping: { by: ["country", "channel"], totals: [{ fn: "sum", field: "revenue" }] },
    });
    stops.push(table.stop);
    const { state } = table;
    const kpis = createTableKpis(state, () => ({ tiles: [{ total: "revenue" }], compare: false }));
    const chart = createTableChart(state, () => ({ by: "channel", total: "revenue" }));
    const groups = createTableGroups(state);
    for (const part of [groups, chart, kpis]) stops.push(part.start());
    await table.load();
    groups.toggle(groups.rows.value[0]!);
    await settle();
    const shown = () => [
      kpis.tiles.value.map(({ text }) => text),
      chart.points.value.map(({ label }) => label),
      groups.rows.value.map(({ key }) => key),
    ];
    return {
      ...table,
      groups,
      shown,
      notes: () => [kpis, chart, groups].map((part) => part.offlineNote.value),
      errors: () => [kpis, chart, groups].map((part) => part.error.value?.message),
    };
  }
  const lost = noAnswer();

  it("the numbers stay, and one part says from when they are", async () => {
    const { state, gate, shown, notes, errors, sent } = await page();
    const before = shown();
    expect(before.flat().length).toBeGreaterThan(8);
    expect(notes()).toEqual(["", "", ""]);
    // All parts together ask for each thing once, as for any refresh.
    const questions = () => sent.map(({ query }) => JSON.stringify(query)).toSorted();
    sent.length = 0;
    state.query();
    await settle();
    const usual = questions();
    expect(new Set(usual).size).toBe(usual.length);
    vi.setSystemTime(new Date(AT.getTime() + 60_000));
    gate.fail(lost);
    state.query();
    await settle();
    expect([shown(), errors()]).toEqual([before, [undefined, undefined, undefined]]);
    expect(notes()).toEqual([expect.stringMatching(/^Offline, data from 2:05/u), "", ""]);

    gate.fail(null);
    sent.length = 0;
    setBrowserOnline(true);
    await settle();
    expect(questions()).toEqual(usual);
    expect([shown(), notes()]).toEqual([before, ["", "", ""]]);
  });

  it("with a filter that was never loaded no part is available; without it they are back", async () => {
    const { state, gate, shown, notes, errors } = await page();
    const before = shown();
    gate.fail(lost);
    state.filters.value = { currency: [{ type: "eq", value: ["EUR"] }] };
    state.grouped.settle();
    await settle();
    const text = "Not available offline";
    expect(errors()).toEqual([text, text, text]);
    expect(notes()).toEqual(["", "", ""]);

    state.filters.value = {};
    state.grouped.settle();
    await settle();
    expect(errors()).toEqual([undefined, undefined, undefined]);
    const [tiles, points, groups] = shown();
    expect([tiles, points]).toEqual(before.slice(0, 2));
    // The groups in the open one have gone with the filter.
    expect(before[2]).toEqual(
      expect.arrayContaining(groups!.filter((key) => !key.includes("failed"))),
    );
    expect(notes()[0]).toContain("Offline");
  });

  it("another question for a chart that was never loaded is not available, and leaves no old numbers", async () => {
    const { state, gate, load, stop } = await startSales(sales, {
      grouping: { by: [], totals: [] },
    });
    const chart = createTableChart(state, () => ({
      byChoices: ["country", "channel"],
      total: "revenue",
    }));
    stops.push(stop, chart.start());
    await load();
    await settle();
    const before = chart.points.value.map(({ label }) => label);
    expect([chart.title.value, before.length > 0]).toEqual(["Revenue by country", true]);

    gate.fail(lost);
    chart.setBy("channel");
    await settle();
    const now = () => [chart.title.value, chart.points.value.length, chart.error.value?.message];
    expect(now()).toEqual(["Revenue by channel", 0, "Not available offline"]);
    chart.setBy("country");
    await settle();
    expect(now()).toEqual(["Revenue by country", before.length, undefined]);
    expect(chart.points.value.map(({ label }) => label)).toEqual(before);

    chart.setBy("channel");
    await settle();
    gate.fail(null);
    setBrowserOnline(true);
    await settle();
    expect(now()).toEqual(["Revenue by channel", chart.points.value.length, undefined]);
    expect(chart.points.value.length).toBeGreaterThan(1);
  });

  it("a group that was never opened is not available, and comes with the network", async () => {
    const { groups, gate } = await page();
    gate.fail(lost);
    const second = groups.rows.value.filter(({ level }) => level === 0)[1]!;
    groups.toggle(second);
    await settle();
    const failed = groups.rows.value.find(({ kind }) => kind === "failed");
    expect(failed).toMatchObject({ error: { message: "Not available offline" } });
    gate.fail(null);
    setBrowserOnline(true);
    await settle();
    expect(groups.rows.value.some(({ kind }) => kind === "failed")).toBe(false);
  });
});

describe("groups with their rows below them", () => {
  const rows = saleRows().map((row, i) => ({
    ...row,
    // Groups without a value are not turned round here.
    country: row.country || "XX",
    soldMonth: `2026-${String((i % 6) + 1).padStart(2, "0")}`,
  }));
  let sales: Sales;
  beforeAll(async () => {
    sales = await openSales(rows);
  });

  async function setupGroups() {
    const table = await startSales(sales, {
      grouping: { by: ["country", "channel"], totals: [{ fn: "sum", field: "revenue" }] },
    });
    const { state, gate, sent } = table;
    let isLost = false;
    table.pages.mockImplementation((async (
      query: { filter?: object },
      page: number,
      size: number,
    ) => {
      if (isLost) throw noAnswer();
      const found = await sales.find((query.filter ?? {}) as never);
      return {
        data: found.slice(0, size),
        count: found.length,
        page,
        itemsPerPage: size,
        pages: 1,
      };
    }) as never);
    const groups = createTableGroups(state, () => ({ singleRows: { limit: 2 } }));
    const chart = createTableChart(state, () => ({
      by: { field: "soldMonth", period: "month" },
      total: "revenue",
      limit: 3,
    }));
    stops.push(table.stop, groups.start(), chart.start());
    await table.load();
    const open = async (level: number) => {
      const closed = groups.rows.value.find(
        (row) => row.kind === "group" && row.level === level && !row.open,
      );
      groups.toggle(closed as never);
      await settle();
    };
    return {
      ...table,
      groups,
      chart,
      open,
      kinds: () => groups.rows.value.map(({ kind }) => kind),
      requests: () => sent.length + table.pages.mock.calls.length,
      lose: () => {
        isLost = true;
        gate.fail(noAnswer());
      },
      find: async () => {
        isLost = false;
        gate.fail(null);
        setBrowserOnline(true);
        await settle();
      },
    };
  }

  it("all stay the same objects, so nothing of them renders; the chart keeps its months", async () => {
    const { state, groups, chart, open, kinds, lose, find } = await setupGroups();
    await open(0);
    await open(1);
    expect(kinds()).toEqual(expect.arrayContaining(["row", "rows"]));
    const before = groups.rows.value;
    const months = chart.points.value.map(({ text }) => text);
    expect([months.length, chart.moreText.value]).toEqual([3, "only the last 3"]);
    lose();
    state.query();
    await settle();
    expect([groups.offlineNote.value, chart.offlineNote.value].join("")).toContain("Offline, data");
    expect(groups.rows.value).toBe(before);
    expect(chart.points.value.map(({ text }) => text)).toEqual(months);
    expect(chart.moreText.value).toBe("only the last 3");

    await find();
    expect(groups.offlineNote.value).toBe("");
    // The rows themselves are new from the server.
    const isGroup = ({ kind }: { kind: string }) => kind === "group";
    expect(groups.rows.value.filter(isGroup)).toEqual(before.filter(isGroup));
    expect(groups.rows.value.every((row, i) => !isGroup(row) || row === before[i])).toBe(true);
  });

  it("another direction of the sort needs no request, so it works", async () => {
    const { state, groups, open, requests, lose } = await setupGroups();
    await open(0);
    lose();
    state.query();
    await settle();
    const asked = requests();
    const keys = () =>
      groups.rows.value.flatMap(({ kind, level, key }) =>
        kind === "group" && level === 0 ? key : [],
      );
    const before = keys();
    groups.sortBy("group");
    await settle();
    expect([requests(), keys()]).toEqual([asked, before.toReversed()]);
    expect(groups.offlineNote.value).toContain("Offline, data");
    // Also after another try: they are the groups in the order of now.
    state.query();
    await settle();
    expect([keys(), groups.error.value]).toEqual([before.toReversed(), null]);
  });

  it("rows that were never opened are not available, nor are all groups; back online they come once", async () => {
    const { groups, open, kinds, pages, lose, find } = await setupGroups();
    await open(0);
    lose();
    await open(1);
    const failed = () => groups.rows.value.filter(({ kind }) => kind === "failed");
    expect(failed()).toMatchObject([{ of: "rows", error: { message: "Not available offline" } }]);
    expect(await groups.openAll()).toMatchObject({ stopped: false });
    await settle();
    expect(failed().length).toBeGreaterThan(1);
    expect(groups.offlineNote.value).toContain("Offline, data");
    pages.mockClear();
    await find();
    expect(failed()).toEqual([]);
    expect(kinds()).toContain("row");
    expect(pages).toHaveBeenCalledTimes(1);
  });
});
