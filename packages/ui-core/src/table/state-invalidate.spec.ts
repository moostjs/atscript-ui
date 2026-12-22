import { describe, it, expect, vi } from "vitest";
import {
  createMockClient,
  createMockMeta,
  deferredPages,
  flushPromises,
  mockColumn,
  mockTableDef,
  startCore,
  startTableState,
} from "../__tests__/table-helpers";
import type { ReactiveTableState } from "./types";

function setup() {
  const mock = createMockClient({
    meta: createMockMeta(["name"]),
    data: [{ id: 1 }],
    count: 100,
  });
  const { state, internals } = startCore({
    client: mock.client,
    query: { queryOnMount: false },
  });
  internals.init(mockTableDef([mockColumn("name")]));
  return { state, pagesFn: mock.pagesFn };
}

/** A page request without an answer. */
const never = () => new Promise(() => {});

describe("state.invalidate()", () => {
  it("clears all data immediately and resets resultsStart from pagination", async () => {
    const { state } = setup();
    state.results.value = [{ id: 1 }, { id: 2 }];
    state.resultsStart.value = 0;
    state.windowCache.value = new Map([
      [0, { id: 1 }],
      [1, { id: 2 }],
    ]);
    state.windowLoading.value = new Set([2, 3]);
    state.totalCount.value = 100;
    state.pagination.value = { page: 5, itemsPerPage: 50 };

    state.invalidate();

    expect(state.results.value).toEqual([]);
    expect(state.windowCache.value.size).toBe(0);
    expect(state.windowLoading.value.size).toBe(0);
    expect(state.resultsStart.value).toBe(200);
    expect(state.totalCount.value).toBe(0);
  });

  it("does NOT auto-refetch", async () => {
    const { state, pagesFn } = setup();
    state.invalidate();
    await flushPromises();
    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("subsequent stale responses are discarded", async () => {
    let resolveFetch!: (v: {
      data: unknown[];
      count: number;
      page: number;
      itemsPerPage: number;
      pages: number;
    }) => void;
    const slow = vi.fn(
      () =>
        new Promise<{
          data: unknown[];
          count: number;
          page: number;
          itemsPerPage: number;
          pages: number;
        }>((res) => {
          resolveFetch = res;
        }),
    );
    const mock = createMockClient({ meta: createMockMeta(["name"]) });
    mock.client.pages = slow as never;
    const { state, internals } = startCore({
      client: mock.client,
      query: { queryOnMount: false },
    });
    internals.init(mockTableDef([mockColumn("name")]));
    const promise = state.loadRange(0, 100);
    state.invalidate();
    resolveFetch({ data: [{ id: 1 }], count: 1, page: 1, itemsPerPage: 100, pages: 1 });
    await promise;
    expect(state.windowCache.value.size).toBe(0);
  });

  it("ends the loading of the query it discards", async () => {
    const { fetchFn, resolve } = deferredPages();
    const { state } = startTableState({ pages: fetchFn });
    state.query();
    await flushPromises();
    expect(state.loading.value).toBe(true);

    state.invalidate();
    expect([state.querying.value, state.loading.value]).toEqual([false, false]);

    resolve({ data: [{ id: 1 }], count: 1 });
    await flushPromises();
    expect([state.querying.value, state.results.value]).toEqual([false, []]);
  });

  it.each([
    ["scheduled before it", (s: ReactiveTableState) => (s.query(), s.invalidate())],
    ["scheduled after it", (s: ReactiveTableState) => (s.invalidate(), s.query())],
  ])("keeps the loading of a query %s", async (_, run) => {
    const { fetchFn, resolve } = deferredPages();
    const { state } = startTableState({ pages: fetchFn });
    state.query();
    await flushPromises();

    run(state);
    await flushPromises();
    expect(state.loading.value).toBe(true);

    resolve({ data: [{ id: 2 }], count: 1 });
    await flushPromises();
    expect([state.loading.value, state.results.value]).toEqual([false, [{ id: 2 }]]);
  });

  // WHY: the silent refresh that replaces the discarded query is the one the user waits for: its
  // failure left an empty table with no error.
  describe("a silent refresh after it", () => {
    it("shows its error when a loud query was discarded", async () => {
      const pages = vi.fn(never);
      const { state } = startTableState({ pages });
      state.query();
      await flushPromises();
      state.invalidate();
      pages.mockRejectedValueOnce(new Error("offline"));
      state.query({ silent: true });
      await flushPromises();
      expect(state.queryError.value?.message).toBe("offline");
      expect(state.lastError.value?.kind).toBe("query");
      expect(state.loading.value).toBe(false);
    });

    it("shows its loading, and a later one is silent again", async () => {
      const { fetchFn, resolve } = deferredPages();
      const { state } = startTableState({ pages: fetchFn });
      state.query();
      await flushPromises();
      state.invalidate();
      state.query({ silent: true });
      await flushPromises();
      expect(state.loading.value).toBe(true);
      resolve({ data: [{ id: 1 }], count: 1 });
      await flushPromises();
      expect([state.loading.value, state.results.value]).toEqual([false, [{ id: 1 }]]);

      state.query({ silent: true });
      await flushPromises();
      expect(state.loading.value).toBe(false);
    });

    it.each([
      ["nothing was loading", false],
      ["rows came in between", true],
    ])("stays silent when %s", async (_, rowsCame) => {
      const pages = vi.fn(never);
      const { state } = startTableState({ pages });
      if (rowsCame) state.query();
      await flushPromises();
      state.invalidate();
      if (rowsCame) state.windowCache.value = new Map([[0, { id: 1 }]]);
      pages.mockRejectedValueOnce(new Error("offline"));
      state.query({ silent: true });
      await flushPromises();
      expect(state.queryError.value).toBeNull();
    });
  });
});
