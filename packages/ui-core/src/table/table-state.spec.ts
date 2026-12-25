import { getUiTexts, resetMetaCache, type ClientFactory, type SortControl } from "@atscript/ui";
import type { Client } from "@atscript/db-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { createTable, type Table, type TableOptions } from "./create-table";
import { createTableRenderer } from "./renderer";
import { createStaticTableCore, createTableCore, type TableCoreOptions } from "./table-state";
import {
  createMockClient,
  createMockMeta,
  mockColumn,
  mockTableDef,
} from "../__tests__/table-helpers";

const env = { texts: getUiTexts() };
const DATA = [
  { id: 1, name: "a" },
  { id: 2, name: "b" },
];
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];

beforeEach(() => {
  vi.useFakeTimers();
  // The presets' capabilities, which nothing here needs.
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 500 }));
});
afterEach(() => {
  vi.restoreAllMocks();
  resetMetaCache();
  localStorage.clear();
  vi.useRealTimers();
});

/** Lets the watchers, the requests and the filter debounce run. */
const settle = () => vi.advanceTimersByTimeAsync(1000);

function mockClient() {
  const mock = createMockClient({ meta: createMockMeta(["id", "name"]), data: DATA, count: 100 });
  const meta = vi.spyOn(mock.client, "meta");
  /** The last page request: its filter, sort, `$search` and page. */
  const last = () => {
    const [query, page, size] = mock.pagesFn.mock.lastCall!;
    const { $sort, $search } = query.controls;
    return { filter: query.filter, sort: $sort, search: $search, page, size };
  };
  return { ...mock, meta, last };
}

function newCore(query: TableCoreOptions["query"] = {}, opts: Partial<TableCoreOptions> = {}) {
  const mock = mockClient();
  const table = createTableCore({ client: () => mock.client, query, limit: 10, ...opts }, env);
  const def = mockTableDef([mockColumn("id"), mockColumn("name")]);
  return { ...mock, ...table, table, load: () => table.internals.init(def) };
}

describe("a table without components", () => {
  it("loads, filters, sorts, pages, selects and applies a URL", async () => {
    const urls: string[] = [];
    const { table, state, load, pagesFn, last } = newCore({
      onUrlQueryChange: (url) => urls.push(url),
    });
    const stop = table.start();
    load();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    expect(state.results.value).toEqual(DATA);
    expect(state.loading.value).toBe(false);

    state.pagination.value = { page: 3, itemsPerPage: 10 };
    await settle();
    expect(last()).toMatchObject({ page: 3, size: 10 });

    state.setFieldFilter("name", eq("a"));
    await settle();
    expect(last()).toMatchObject({ filter: { name: "a" }, page: 1 });

    state.sorters.value = [{ field: "name", direction: "desc" }];
    await settle();
    expect(last().sort).toEqual({ name: -1 });
    expect(pagesFn).toHaveBeenCalledTimes(4);
    expect(urls.at(-1)).toContain("name=a");

    state.toggleRow(state.results.value[1]!, 1, "multi");
    expect(state.selectedRows.value).toEqual([DATA[1]]);

    state.applyUrlQuery("name=b&$skip=20");
    await settle();
    expect(last()).toMatchObject({ filter: { name: "b" }, page: 3 });
    expect(pagesFn).toHaveBeenCalledTimes(5);

    stop();
    state.setFieldFilter("name", []);
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(5);
  });

  it("neither asks nor writes before the first start", async () => {
    const sorters = ref<SortControl[]>([]);
    const { table, state, load, pagesFn } = newCore({}, { model: { sorters } });
    load();
    await settle();
    expect(pagesFn).not.toHaveBeenCalled();
    table.start();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    expect(state.results.value).toEqual(DATA);
  });

  it("sends one initial request when it stops and starts again at once", async () => {
    const { table, load, pagesFn, state } = newCore();
    table.start()();
    const stop = table.start();
    load();
    await Promise.resolve();
    // While the initial request is on its way.
    stop();
    table.start();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    expect(state.results.value).toEqual(DATA);
  });

  it("asks for the rows' actions once when its renderer stops and starts with it", async () => {
    const { table, state, load, pagesFn } = newCore();
    const renderer = createTableRenderer(state, {
      select: () => "none",
      rowActionsColumn: () => "last",
    });
    state.rowActions.value = { extra: [{ name: "open", label: "Open", href: () => "#" }] };
    let stops = [table.start(), renderer.start()];
    load();
    await settle();
    expect(state.includeActions.value).toBe(true);
    expect(pagesFn).toHaveBeenCalledTimes(1);
    for (const stop of stops) stop();
    stops = [table.start(), renderer.start()];
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    // Without the column the rows are asked for anew.
    state.rowActions.value = undefined;
    await settle();
    expect(state.includeActions.value).toBe(false);
    expect(pagesFn).toHaveBeenCalledTimes(2);
    for (const stop of stops) stop();
  });

  it("runs the filters, the sort and the page set by a child that starts before it", async () => {
    const { table, state, load, pagesFn, last } = newCore();
    const renderer = createTableRenderer(state, { select: () => "multi" });
    renderer.start();
    state.addFilterField("name");
    state.setFieldFilter("name", eq("a"));
    state.sorters.value = [{ field: "name", direction: "asc" }];
    state.pagination.value = { page: 2, itemsPerPage: 10 };
    state.selectedRows.value = [DATA[0]];
    table.start();
    load();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    expect(last()).toMatchObject({ filter: { name: "a" }, sort: { name: 1 }, page: 2 });
    expect(state.selectMode.value).toBe("multi");
    expect(state.selectedRows.value).toEqual([DATA[0]]);
  });

  it("writes the URL for a filter set before the start", async () => {
    const onUrlQueryChange = vi.fn();
    const { table, state } = newCore({ onUrlQueryChange });
    state.setFieldFilter("name", eq("a"));
    table.start();
    expect(onUrlQueryChange).toHaveBeenCalledTimes(1);
    expect(onUrlQueryChange.mock.lastCall![0]).toContain("name=a");
  });

  it("queries once for what changed while it was stopped", async () => {
    const { table, state, load, pagesFn, last } = newCore();
    const stop = table.start();
    load();
    state.pagination.value = { page: 2, itemsPerPage: 10 };
    await settle();
    // A filter still waiting for its debounce, and changes made while stopped.
    state.setFieldFilter("name", eq("a"));
    await vi.advanceTimersByTimeAsync(10);
    stop();
    state.sorters.value = [{ field: "name", direction: "asc" }];
    await settle();
    const before = pagesFn.mock.calls.length;
    table.start();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(before + 1);
    expect(last()).toMatchObject({ filter: { name: "a" }, sort: { name: 1 }, page: 1 });
  });

  it("keeps the page of a URL applied while it was stopped", async () => {
    const { table, state, load, pagesFn, last } = newCore();
    const stop = table.start();
    load();
    await settle();
    stop();
    state.applyUrlQuery("name=b&$skip=20");
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    table.start();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(2);
    expect(last()).toMatchObject({ filter: { name: "b" }, page: 3 });
  });

  it("keeps an open dialog over a stop and a start at once, and dismisses it when it stays stopped", async () => {
    const { table, state } = newCore();
    const answers: boolean[] = [];
    table.start()();
    const stop = table.start();
    void state.prompt("Delete?").then((ok) => answers.push(ok));
    expect(state.confirmRequest.value).not.toBeNull();
    stop();
    const stopAgain = table.start();
    await settle();
    expect([state.confirmRequest.value?.message, answers]).toEqual(["Delete?", []]);
    stopAgain();
    await settle();
    expect([state.confirmRequest.value, answers]).toEqual([null, [false]]);
  });

  it("serves rows in memory", async () => {
    const table = createStaticTableCore(
      { rows: DATA, columns: [mockColumn("id"), mockColumn("name")], searchPaths: ["name"] },
      env,
    );
    table.start()();
    table.start();
    await settle();
    expect(table.state.results.value).toEqual(DATA);
    table.state.searchTerm.value = "b";
    await settle();
    expect(table.state.results.value).toEqual([DATA[1]]);
  });
});

describe("a table over an endpoint", () => {
  const PRESETS_URL = "/_presets";

  function newTable(opts: TableOptions = {}) {
    const mock = mockClient();
    const presetRows = {
      data: [
        { id: "conf", type: "userConf", user: "u1", data: { defaultPresetId: "p1" } },
        {
          id: "p1",
          type: "preset",
          user: "u1",
          label: "Mine",
          data: { content: { sorters: [{ field: "name", direction: "desc" }] } },
        },
      ],
      count: 2,
    };
    const presetsQuery = vi.fn(async () => presetRows.data);
    const presetsClient = {
      query: presetsQuery,
      pages: vi.fn(async () => presetRows),
      meta: async () => createMockMeta(["id"]),
    } as unknown as Client;
    const clientFactory = ((url: string) =>
      url.startsWith(PRESETS_URL) ? presetsClient : mock.client) as unknown as ClientFactory;
    const table = createTable(
      "/db/items",
      { clientFactory, ...opts },
      { ...env, presetsApp: "app" },
    );
    return { ...mock, table, presetsQuery };
  }

  const startTwice = (table: Table) => {
    table.start()();
    return table.start();
  };

  it("asks for nothing before the start, and for the metadata and the first page once", async () => {
    const { table, meta, pagesFn } = newTable();
    await settle();
    expect(meta).not.toHaveBeenCalled();

    const stop = startTwice(table);
    await settle();
    expect(table.state.results.value).toEqual(DATA);
    stop();
    table.start();
    await settle();
    expect(meta).toHaveBeenCalledTimes(1);
    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  it("applies the default preset once", async () => {
    const { table, pagesFn, last } = newTable({
      preset: { url: PRESETS_URL, tableKey: "items", persistDrafts: true },
    });
    const { state } = table;
    const stop = startTwice(table);
    await settle();
    expect(state.preset.activeId.value).toBe("p1");
    expect(last().sort).toEqual({ name: -1 });
    expect(pagesFn).toHaveBeenCalledTimes(1);

    state.sorters.value = [{ field: "id", direction: "asc" }];
    await settle();
    stop();
    table.start();
    await settle();
    expect(state.sorters.value).toEqual([{ field: "id", direction: "asc" }]);
    expect(pagesFn).toHaveBeenCalledTimes(2);

    // The draft is still written after the second start.
    localStorage.clear();
    state.sorters.value = [];
    await settle();
    expect(localStorage).toHaveLength(1);
  });

  // WHY: a handler that changes the view and unmounts the table lost the change.
  it("saves the draft of a change made in the tick it stops, and nothing later", async () => {
    const { table } = newTable({
      preset: { url: PRESETS_URL, tableKey: "items", persistDrafts: true },
    });
    const { state } = table;
    const stop = table.start();
    await settle();
    state.sorters.value = [{ field: "id", direction: "asc" }];
    stop();
    await settle();
    expect(localStorage).toHaveLength(1);
    expect(localStorage.getItem(localStorage.key(0)!)).toContain('"id"');

    localStorage.clear();
    state.sorters.value = [{ field: "name", direction: "asc" }];
    await settle();
    expect(localStorage).toHaveLength(0);

    // Stopped and started again in the tick of a change: it is saved, and so is the next one.
    const again = table.start();
    state.sorters.value = [];
    again();
    table.start();
    await settle();
    expect(localStorage).toHaveLength(1);
    localStorage.clear();
    state.sorters.value = [{ field: "id", direction: "asc" }];
    await settle();
    expect(localStorage).toHaveLength(1);
  });
});
