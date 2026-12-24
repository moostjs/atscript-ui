import { describe, it, expect, vi } from "vitest";
import { flushPromises, rows, startTableState } from "../__tests__/table-helpers";

function setup(opts?: { blockQuery?: boolean; pages?: ReturnType<typeof vi.fn> }) {
  return startTableState({
    data: rows(0, 50),
    count: 1000,
    pages: opts?.pages,
    blockQuery: opts?.blockQuery,
  });
}

describe("state.queryNext()", () => {
  it("does NOT mutate pagination.page", async () => {
    const pages = vi
      .fn()
      .mockResolvedValueOnce({
        data: rows(0, 50),
        count: 1000,
        page: 1,
        itemsPerPage: 50,
        pages: 20,
      })
      .mockResolvedValueOnce({
        data: rows(50, 100),
        count: 1000,
        page: 1,
        itemsPerPage: 100,
        pages: 10,
      });
    const { state } = setup({ pages });
    state.query();
    await flushPromises();
    expect(state.results.value.length).toBe(50);
    expect(state.pagination.value.page).toBe(1);

    state.queryNext();
    await flushPromises();
    expect(state.pagination.value.page).toBe(1);
    expect(state.resultsStart.value).toBe(0);
  });

  it("extends results AND windowCache via loadRange", async () => {
    // Use loadRange directly to demonstrate forward-merge extension. Pin
    // itemsPerPage explicitly so this test doesn't drift with the framework
    // default — we want a 50-row first page so queryNext exercises the
    // "block 1 partial + block 2 new" cache extension path.
    const pages = vi.fn().mockImplementation((_q, page: number, size: number) =>
      Promise.resolve({
        data: rows((page - 1) * size, size),
        count: 1000,
        page,
        itemsPerPage: size,
        pages: 10,
      }),
    );
    const { state } = setup({ pages });
    state.pagination.value = { page: 1, itemsPerPage: 50 };
    // First query lands at resultsStart=0 with first page (50 rows).
    state.query();
    await flushPromises();
    expect(state.results.value.length).toBe(50);

    // queryNext does loadRange(50, blockSize=100). pageAlignedBlocksFor(50, 100, 100)
    // = block page 1 (already partially cached, re-fetches) + block page 2 (new).
    state.queryNext();
    await flushPromises();
    expect(state.windowCache.value.size).toBeGreaterThanOrEqual(150);
  });

  it("at non-zero resultsStart fetches at correct offset", async () => {
    const pages = vi
      .fn()
      .mockResolvedValueOnce({
        data: rows(200, 50),
        count: 1000,
        page: 5,
        itemsPerPage: 50,
        pages: 20,
      })
      .mockResolvedValueOnce({
        data: rows(250, 100),
        count: 1000,
        page: 3,
        itemsPerPage: 100,
        pages: 10,
      });
    const { state } = setup({ pages });
    state.pagination.value = { page: 5, itemsPerPage: 50 };
    state.query();
    await flushPromises();
    expect(state.resultsStart.value).toBe(200);

    state.queryNext();
    await flushPromises();
    // We don't strictly assert the page param here (depends on pageAlignedBlocksFor
    // alignment); we assert the underlying cache extends past 250.
    expect(state.windowCache.value.has(250)).toBe(true);
  });

  // WHY: a block's length from row 25 of 97 reached into the block at 100, which has no rows.
  it("asks for nothing past the known total", async () => {
    const pages = vi.fn((_q: unknown, page: number, size: number) => {
      const start = (page - 1) * size;
      const data = rows(start, Math.max(0, Math.min(size, 97 - start)));
      return Promise.resolve({ data, count: 97, page, itemsPerPage: size, pages: 1 });
    });
    const { state } = setup({ pages });
    state.pagination.value = { page: 1, itemsPerPage: 25 };
    state.query();
    await flushPromises();
    pages.mockClear();
    state.queryNext();
    await flushPromises();
    expect(pages.mock.calls.map(([, page, size]) => [page, size])).toEqual([[1, 100]]);
    expect(state.results.value.length).toBe(97);
    state.queryNext();
    await flushPromises();
    expect(pages).toHaveBeenCalledTimes(1);
    expect(state.queryingNext.value).toBe(false);
  });

  it("honours blockQuery", async () => {
    const { state, pagesFn } = setup({ blockQuery: true });
    state.queryNext();
    await flushPromises();
    expect(pagesFn).not.toHaveBeenCalled();
    expect(state.queryingNext.value).toBe(false);
  });
});
