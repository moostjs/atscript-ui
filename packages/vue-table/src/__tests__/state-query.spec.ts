import { afterEach, describe, it, expect, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { deferredPages, mockColumn, mountTableState } from "./helpers";

function setup(overrides?: {
  data?: Record<string, unknown>[];
  count?: number;
  pages?: ReturnType<typeof vi.fn>;
  blockQuery?: boolean;
}) {
  return mountTableState({
    columns: [mockColumn("name"), mockColumn("age")],
    data: overrides?.data,
    count: overrides?.count,
    pages: overrides?.pages,
    blockQuery: overrides?.blockQuery,
  });
}

describe("state.query()", () => {
  it("does NOT pre-wipe results before response", async () => {
    const { fetchFn, resolve } = deferredPages();
    const { state } = setup({ pages: fetchFn });

    state.results.value = [{ id: 99 }];
    state.windowCache.value = new Map([[0, { id: 99 }]]);

    state.query();
    await flushPromises();
    // Mid-flight: prior data still visible.
    expect(state.results.value).toEqual([{ id: 99 }]);
    expect(state.windowCache.value.size).toBe(1);
    expect(state.querying.value).toBe(true);
    expect(state.windowLoading.value.size).toBe(0);

    resolve({ data: [{ id: 1 }, { id: 2 }], count: 10 });
    await flushPromises();
    expect(state.querying.value).toBe(false);
  });

  it("atomically swaps on response", async () => {
    const { state } = setup();
    state.query();
    await flushPromises();
    expect(state.results.value).toEqual([{ id: 1 }, { id: 2 }]);
    expect(state.windowCache.value.size).toBe(2);
    expect(state.totalCount.value).toBe(10);
    expect(state.querying.value).toBe(false);
    expect(state.mustRefresh.value).toBe(false);
  });

  it("honours blockQuery", async () => {
    const { state, pagesFn } = setup({ blockQuery: true });
    state.query();
    await flushPromises();
    await state.queryImmediate(); // resolves without fetching
    expect(pagesFn).not.toHaveBeenCalled();
    expect(state.querying.value).toBe(false);
  });

  it("at non-zero pagination.page sets resultsStart correctly", async () => {
    const { state } = setup();
    state.pagination.value = { page: 5, itemsPerPage: 50 };
    // Suppress the pagination watcher's auto-fire by routing through our explicit query().
    state.query();
    await flushPromises();
    expect(state.resultsStart.value).toBe(200);
    expect(state.windowCache.value.has(200)).toBe(true);
    expect(state.dataAt(0)).toBeUndefined();
  });

  it("on error wipes results and surfaces queryError", async () => {
    const failPages = vi.fn().mockRejectedValue(new Error("fail"));
    const { state } = setup({ pages: failPages });
    state.results.value = [{ id: 99 }];
    state.windowCache.value = new Map([[0, { id: 99 }]]);
    state.query();
    await flushPromises();
    expect(state.queryError.value?.message).toBe("fail");
    expect(state.results.value).toEqual([]);
    expect(state.windowCache.value.size).toBe(0);
    expect(state.totalCount.value).toBe(0);
    expect(state.querying.value).toBe(false);
  });

  it("synchronously flips querying=true so spinners appear immediately", () => {
    const { state } = setup();
    expect(state.querying.value).toBe(false);
    state.query();
    expect(state.querying.value).toBe(true); // BEFORE microtask flush
  });

  it("coalesces sync-block mutations + query() into one fetch", async () => {
    // Bootstrap first so `queryDetected` is true and the column-name watcher
    // doesn't early-return on the second mutation.
    const { state, pagesFn } = setup();
    state.query();
    await flushPromises();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    pagesFn.mockClear();

    // Mutate columnNames + sorters + manually call query() in one sync block.
    state.columnNames.value = ["name"];
    state.sorters.value = [{ field: "name", direction: "asc" }];
    state.query();
    await flushPromises();
    // ONE fetch — the columnNames watcher, the sorters watcher, and the
    // explicit query() all coalesce into a single microtask-flushed runQuery.
    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  it("queryImmediate joins a pending coalesced query", async () => {
    const { state, pagesFn } = setup();
    state.query(); // bootstrap
    await flushPromises();
    pagesFn.mockClear();

    state.query(); // schedules microtask
    await state.queryImmediate(); // same flush, one fetch
    await flushPromises(); // let any straggling microtask drain
    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  // A search box that searches at once on Enter: the edit armed the 500ms
  // filter debounce, and the explicit query must not be followed by a repeat.
  describe("an explicit query drops the pending debounced filter query", () => {
    async function bootstrapped() {
      const mounted = setup();
      mounted.state.query();
      await flushPromises();
      mounted.pagesFn.mockClear();
      return mounted;
    }

    afterEach(() => {
      vi.useRealTimers();
    });

    async function settleDebounce() {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
      await flushPromises();
    }

    it("queryImmediate after a search edit", async () => {
      const { state, pagesFn } = await bootstrapped();
      vi.useFakeTimers();
      state.searchTerm.value = "al";
      await nextTick(); // the filter watcher arms the debounce
      await state.queryImmediate();
      await settleDebounce();
      expect(pagesFn).toHaveBeenCalledTimes(1);
      expect(pagesFn.mock.calls[0][0].controls.$search).toBe("al");
    });

    it("query() after a filter edit", async () => {
      const { state, pagesFn } = await bootstrapped();
      vi.useFakeTimers();
      state.filters.value = { name: [{ type: "eq", value: ["x"] }] };
      await nextTick();
      state.query();
      await nextTick(); // the query's flush runs before the debounce is due
      await settleDebounce();
      expect(pagesFn).toHaveBeenCalledTimes(1);
    });

    it("queryImmediate in the same tick as the edit covers it from page 1", async () => {
      const { state, pagesFn } = await bootstrapped();
      state.pagination.value = { page: 3, itemsPerPage: 50 };
      await flushPromises();
      pagesFn.mockClear();

      vi.useFakeTimers();
      state.searchTerm.value = "al";
      await state.queryImmediate();
      await settleDebounce();
      expect(pagesFn).toHaveBeenCalledTimes(1);
      expect(pagesFn.mock.calls[0][0].controls.$search).toBe("al");
      expect(pagesFn.mock.calls[0][1]).toBe(1);
      expect(state.pagination.value.page).toBe(1);
    });

    // A live-refresh tick inside the debounce window must not turn the
    // user's search into a silent one (no spinner, error swallowed).
    it("a silent refresh carrying the edit runs it loud", async () => {
      const pages = vi
        .fn()
        .mockResolvedValueOnce({ data: [{ id: 1 }], count: 1, page: 1, itemsPerPage: 50, pages: 1 })
        .mockRejectedValueOnce(new Error("bad search"));
      const { state } = setup({ pages });
      state.query();
      await flushPromises();
      state.topIndex.value = 40;

      vi.useFakeTimers();
      state.searchTerm.value = "al";
      await nextTick();
      state.query({ silent: true });
      await nextTick();
      expect(state.querying.value).toBe(true);
      await settleDebounce();
      expect(pages).toHaveBeenCalledTimes(2);
      expect(state.queryError.value?.message).toBe("bad search");
      expect(state.topIndex.value).toBe(0);
    });
  });

  it("stale response after invalidate is discarded", async () => {
    const { fetchFn, resolve } = deferredPages();
    const { state } = setup({ pages: fetchFn });

    state.query();
    await flushPromises();
    state.invalidate();
    expect(state.results.value).toEqual([]);
    resolve({ data: [{ id: 1 }, { id: 2 }], count: 10 });
    await flushPromises();
    // The stale response is discarded — results stay empty.
    expect(state.results.value).toEqual([]);
    expect(state.totalCount.value).toBe(0);
  });
});
