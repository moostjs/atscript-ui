import { flushPromises } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { Client } from "@atscript/db-client";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import { useTableExport } from "../composables/use-table-export";
import {
  deferredPages,
  mockColumn,
  mockTableDef,
  mountTableState,
  mountTableStateDeferred,
  mountWithTableContext,
} from "./helpers";

const columns = [mockColumn("id"), mockColumn("name")];

/** A server over `total()` rows, paged. */
function server(total: () => number) {
  return vi.fn(async (_q: unknown, page: number, size: number) => {
    const start = (page - 1) * size;
    const count = total();
    const data = Array.from({ length: Math.max(0, Math.min(size, count - start)) }, (_, i) => ({
      id: start + i,
    }));
    return { data, count, page, itemsPerPage: size, pages: Math.ceil(count / size) };
  });
}

const ids = (rows: Record<string, unknown>[]) => rows.map((r) => r.id);

describe("a silent refresh of a scrolled window table", () => {
  async function scrolled(total: () => number) {
    const pages = server(total);
    const { state } = mountTableState({ columns, pages, blockSize: 100 });
    state.viewportRowCount.value = 20;
    state.query();
    await flushPromises();
    state.topIndex.value = 500;
    await state.loadRange(500, 20);
    await flushPromises();
    pages.mockClear();
    const shown = () =>
      Array.from({ length: 20 }, (_, i) => state.dataAt(state.topIndex.value + i));
    return { state, pages, shown };
  }

  // WHY: it fetched the first block and dropped the rest: every tick blanked the viewport.
  it("replaces the viewport's rows in place", async () => {
    const { state, pages, shown } = await scrolled(() => 1000);
    const before = shown();
    const refreshed = state.queryImmediate({ silent: true });
    expect(shown().every(Boolean)).toBe(true);
    await refreshed;
    // then the read-ahead before it
    expect(pages.mock.calls.map((c) => c[1])).toEqual([6, 5]);
    expect(state.topIndex.value).toBe(500);
    expect(shown().every((row, i) => row && row !== before[i])).toBe(true);
  });

  it("moves up when the rows it showed are gone", async () => {
    let total = 1000;
    const { state, shown } = await scrolled(() => total);
    total = 250;
    await state.queryImmediate({ silent: true });
    expect(state.topIndex.value).toBe(230);
    expect(state.totalCount.value).toBe(250);
    expect(shown().every(Boolean)).toBe(true);
  });

  it("follows a scroll made while it runs", async () => {
    const { state, shown } = await scrolled(() => 1000);
    const refreshed = state.queryImmediate({ silent: true });
    await Promise.resolve();
    state.topIndex.value = 890;
    await refreshed;
    expect(shown().every(Boolean)).toBe(true);
  });
});

describe("a silent refresh while the user's query runs", () => {
  // WHY: it dropped that query and swallowed its own error: old rows under a new filter.
  it("fails like the query it replaces", async () => {
    const pages = vi.fn();
    const { state } = mountTableState({ columns, pages });
    pages.mockReturnValueOnce(new Promise(() => {}));
    pages.mockRejectedValueOnce(new Error("503"));
    void state.queryImmediate();
    await flushPromises();
    expect(state.querying.value).toBe(true);
    await state.queryImmediate({ silent: true });
    expect(state.querying.value).toBe(false);
    expect(state.queryError.value?.message).toBe("503");
  });
});

describe("the page of a paginated table", () => {
  it("past the last one (its rows were deleted) turns to the last", async () => {
    let total = 21;
    const pages = server(() => total);
    const { state } = mountTableState({ columns, pages, limit: 10 });
    state.pagination.value = { page: 3, itemsPerPage: 10 };
    await state.queryImmediate();
    expect(ids(state.results.value)).toEqual([20]);
    total = 20;
    await state.queryImmediate();
    expect(state.pagination.value.page).toBe(2);
    expect(state.results.value).toHaveLength(10);
    await flushPromises();
    expect(pages).toHaveBeenCalledTimes(3);
  });

  it("another page size starts at page 1, once; a page named with it is kept", async () => {
    const pages = server(() => 210);
    const { state } = mountTableState({ columns, pages, limit: 10 });
    state.pagination.value = { page: 3, itemsPerPage: 10 };
    await state.queryImmediate();
    pages.mockClear();
    state.pagination.value = { ...state.pagination.value, itemsPerPage: 50 };
    await flushPromises();
    expect(state.pagination.value).toEqual({ page: 1, itemsPerPage: 50 });
    expect(pages.mock.calls.map((c) => c.slice(1))).toEqual([[1, 50]]);
    state.pagination.value = { page: 2, itemsPerPage: 20 };
    await flushPromises();
    expect(state.pagination.value.page).toBe(2);
  });

  it("stays on a sort change", async () => {
    const { state } = mountTableState({ columns, pages: server(() => 210), limit: 10 });
    state.pagination.value = { page: 3, itemsPerPage: 10 };
    await state.queryImmediate();
    state.sorters.value = [{ field: "name", direction: "asc" }];
    await flushPromises();
    expect(state.pagination.value.page).toBe(3);
  });

  it("in window mode the page's first row keeps its place", async () => {
    const { state } = mountTableState({ columns, pages: server(() => 500), blockSize: 100 });
    state.viewportRowCount.value = 10;
    state.pagination.value = { page: 13, itemsPerPage: 10 };
    await state.queryImmediate();
    expect(state.dataAt(120)).toEqual({ id: 120 });
  });
});

describe("a source that reports no total (crud without pages)", () => {
  function untotalled(total: number, over: Record<string, unknown> = {}) {
    const query = vi.fn(async (q: { controls: { $skip: number; $limit: number } }) => {
      const { $skip, $limit } = q.controls;
      return Array.from({ length: Math.max(0, Math.min($limit, total - $skip)) }, (_, i) => ({
        id: $skip + i,
      }));
    });
    const pages = vi.fn();
    const def = mockTableDef(columns);
    def.crud = { query: [], one: [] } as never;
    const { state } = mountTableState({
      columns,
      def,
      client: { query, pages } as unknown as Client,
      ...over,
    });
    return { state, query, pages };
  }

  it("pages with query(); the count is what is known", async () => {
    const { state, query, pages } = untotalled(25, { limit: 10 });
    await state.queryImmediate();
    expect(pages).not.toHaveBeenCalled();
    expect(query.mock.calls[0]![0].controls).toMatchObject({ $skip: 0, $limit: 11 });
    expect(state.results.value).toHaveLength(10);
    expect([state.totalCount.value, state.totalCountKnown.value]).toEqual([11, false]);
    state.pagination.value = { page: 3, itemsPerPage: 10 };
    await flushPromises();
    expect(state.results.value).toHaveLength(5);
    expect([state.totalCount.value, state.totalCountKnown.value]).toEqual([25, true]);
  });

  it("a window table grows as it scrolls and learns the total at the end", async () => {
    const { state } = untotalled(250, { blockSize: 100 });
    state.viewportRowCount.value = 20;
    await state.queryImmediate();
    expect([state.totalCount.value, state.totalCountKnown.value]).toEqual([101, false]);
    state.topIndex.value = 81;
    await flushPromises();
    expect(state.dataAt(100)).toEqual({ id: 100 });
    expect(state.totalCount.value).toBe(201);
    state.topIndex.value = 181;
    await flushPromises();
    expect([state.totalCount.value, state.totalCountKnown.value]).toEqual([250, true]);
  });

  it("an export goes on to the last row", async () => {
    const { state } = untotalled(25, { limit: 10 });
    await state.queryImmediate();
    const { exportRows } = useTableExport({ state } as never);
    const result = await exportRows({ format: "rows", pageSize: 10 });
    expect([result.rowCount, result.total]).toEqual([25, undefined]);
  });
});

describe("state.loading", () => {
  it("holds until the first rows, also while the query waits for the URL", async () => {
    const urlQueryReady = ref(false);
    const { fetchFn, resolve } = deferredPages();
    const { state, init } = mountTableStateDeferred({ columns, pages: fetchFn, urlQueryReady });
    expect(state.loading.value).toBe(true);
    init();
    state.loadingMetadata.value = false;
    await flushPromises();
    expect(state.querying.value).toBe(false);
    expect(state.loading.value).toBe(true);
    urlQueryReady.value = true;
    await flushPromises();
    expect(state.loading.value).toBe(true);
    resolve({ data: [], count: 0 });
    await flushPromises();
    expect(state.loading.value).toBe(false);
  });

  it("ends when /meta failed", () => {
    const { state } = mountTableStateDeferred({ columns });
    state.metadataError.value = new Error("403");
    state.loadingMetadata.value = false;
    expect(state.loading.value).toBe(false);
  });

  it.each([
    ["AsTable", AsTable],
    ["AsWindowTable", AsWindowTable],
  ])("%s shows it as loading, not as empty, and a failed /meta as an error", async (_, table) => {
    const urlQueryReady = ref(false);
    const { state, wrapper } = mountWithTableContext(table, {
      columns,
      urlQueryReady,
      queryOnMount: true,
    });
    state.loadingMetadata.value = false;
    await nextTick();
    expect(wrapper.find(".as-table-query-overlay").exists()).toBe(true);
    expect(wrapper.find(".as-table-empty").exists()).toBe(false);
    urlQueryReady.value = true;
    await flushPromises();
    expect(wrapper.find(".as-table-empty").exists()).toBe(true);
    state.metadataError.value = new Error("no access");
    await nextTick();
    expect(wrapper.find(".as-table-error").text()).toContain("no access");
  });
});
