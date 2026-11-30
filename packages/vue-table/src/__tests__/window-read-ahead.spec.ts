import { describe, it, expect, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import type { ReactiveTableState } from "../types";
import { mountTableStateDeferred, rows } from "./helpers";

const BLOCK = 15;
const FILTER_DEBOUNCE_MS = 500;

/** A server over `total()` rows that pages by `skip = (page - 1) * size`, at most `cap` rows a page. */
function server(total: () => number, cap = Infinity) {
  return vi.fn((_q: unknown, page: number, size: number) => {
    const start = (page - 1) * size;
    const n = Math.max(0, Math.min(size, cap, total() - start));
    return Promise.resolve({
      data: rows(start, n),
      count: total(),
      page,
      itemsPerPage: size,
      pages: Math.ceil(total() / size),
    });
  });
}

/** Pages fetched, as `page` numbers in call order. */
function pagesOf(fn: ReturnType<typeof vi.fn>): number[] {
  return fn.mock.calls.map((c) => c[1] as number);
}

function loaded(state: ReactiveTableState, from: number, to: number): boolean {
  for (let i = from; i < to; i++) if (!state.windowCache.value.has(i)) return false;
  return true;
}

/** Mount a window-mode table whose viewport is measured before the first query lands. */
async function mountWindow(pages: ReturnType<typeof vi.fn>, viewport: number) {
  const mounted = mountTableStateDeferred({ pages, blockSize: BLOCK });
  mounted.state.viewportRowCount.value = viewport;
  mounted.init();
  await flushPromises();
  return mounted;
}

describe("window mode — read-ahead after a query lands", () => {
  it("fills a viewport taller than a block without a scroll", async () => {
    const pages = server(() => 96);
    const { state } = await mountWindow(pages, 23);
    // The first query's block (0–14), then the gap (15–29), which also
    // covers the read-ahead buffer (23–25).
    expect(pagesOf(pages)).toEqual([1, 2]);
    expect(state.topIndex.value).toBe(0);
    expect(loaded(state, 0, 23 + Math.floor(BLOCK / 4))).toBe(true);
    expect(state.dataAt(22)).toEqual({ id: 22 });
  });

  it("tops up the forward buffer past the gap once", async () => {
    const pages = server(() => 96);
    const { state } = await mountWindow(pages, 28);
    // Viewport 0–27, buffer 28–30: the gap block ends at 29, so one more.
    expect(pagesOf(pages)).toEqual([1, 2, 3]);
    expect(loaded(state, 0, 31)).toBe(true);
    await flushPromises();
    expect(pages).toHaveBeenCalledTimes(3);
  });

  it("does the same after a filter change", async () => {
    let total = 96;
    const pages = server(() => total);
    const { state } = await mountWindow(pages, 23);
    pages.mockClear();

    vi.useFakeTimers();
    total = 40;
    state.filters.value = { name: [{ type: "eq", value: ["x"] }] };
    await nextTick();
    vi.advanceTimersByTime(FILTER_DEBOUNCE_MS + 50);
    vi.useRealTimers();
    await flushPromises();

    expect(pagesOf(pages)).toEqual([1, 2]);
    expect(state.totalCount.value).toBe(40);
    expect(loaded(state, 0, 26)).toBe(true);
  });

  it("asks once for a block the server cannot fill — no fetch loop", async () => {
    // The server caps pages at 10 rows: rows 10–14 of every block never arrive.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const pages = server(() => 96, 10);
    const { state } = await mountWindow(pages, 23);
    const calls = pages.mock.calls.length;
    await flushPromises();
    // Past the drag-release debounce, too.
    vi.advanceTimersByTime(400);
    vi.useRealTimers();
    await flushPromises();
    expect(pages.mock.calls.length).toBe(calls);
    // Bounded: the first query plus each block in reach requested once.
    expect(calls).toBeLessThanOrEqual(3);
    // A scroll may still retry.
    state.topIndex.value = 1;
    await flushPromises();
    expect(pages.mock.calls.length).toBeGreaterThan(calls);
  });

  it("re-fetches a block that landed before the query's own response replaced the cache", async () => {
    const ok = server(() => 96);
    let release: (() => void) | undefined;
    let holdPage1 = false;
    const pages = vi.fn((q: unknown, page: number, size: number) => {
      if (!holdPage1 || page !== 1) return ok(q, page, size);
      holdPage1 = false;
      return new Promise((resolve) => {
        release = () => resolve(ok(q, page, size));
      });
    });
    const { state } = await mountWindow(pages, 23);
    holdPage1 = true;
    state.query();
    await flushPromises();
    // The user scrolls the old rows while the query is in flight: block 30
    // (rows 30–44) is fetched for the new query and lands first.
    state.topIndex.value = 10;
    await flushPromises();
    expect(state.windowCache.value.has(30)).toBe(true);

    release!();
    await flushPromises();
    // The query's own block replaced the cache, block 30 with it; the top-up
    // asks for it again.
    expect(state.topIndex.value).toBe(10);
    expect(loaded(state, 10, 33)).toBe(true);
  });

  it("rows landing do not push back a pending jump", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const ok = server(() => 1000);
      let release: (() => void) | undefined;
      const pages = vi.fn((q: unknown, page: number, size: number) => {
        if (page !== 2 || release) return ok(q, page, size);
        return new Promise((resolve) => {
          release = () => resolve(ok(q, page, size));
        });
      });
      // Rows 0–14 loaded; the gap block (page 2) is still in flight.
      const { state } = await mountWindow(pages, 23);
      expect(release).toBeDefined();

      // A jump far past the cache waits out the drag-release debounce (300ms).
      state.topIndex.value = 500;
      await nextTick();
      vi.advanceTimersByTime(200);
      release!();
      await flushPromises();
      expect(pagesOf(pages)).not.toContain(33);

      // The block landing 200ms in re-planned the jump without re-arming it.
      vi.advanceTimersByTime(110);
      expect(pagesOf(pages)).toContain(33);
    } finally {
      vi.useRealTimers();
    }
  });

  it("scrolling back from a pending jump drops it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const pages = server(() => 1000);
      const { state } = await mountWindow(pages, 23);
      expect(pagesOf(pages)).toEqual([1, 2]);
      // A jump far past the cache, then back to cached rows before the
      // drag-release debounce (300ms) runs out.
      state.topIndex.value = 500;
      await nextTick();
      state.topIndex.value = 0;
      await nextTick();
      vi.advanceTimersByTime(400);
      await flushPromises();
      expect(pagesOf(pages)).toEqual([1, 2]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks once for a block that fails — no retry loop", async () => {
    const ok = server(() => 96);
    const pages = vi.fn((q: unknown, page: number, size: number) =>
      page === 2 ? Promise.reject(new Error("boom")) : ok(q, page, size),
    );
    const { state } = await mountWindow(pages, 23);
    await flushPromises();
    expect(pagesOf(pages)).toEqual([1, 2]);
    expect(state.errorAt(20)).not.toBeNull();
  });
});
