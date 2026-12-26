import { describe, it, expect, vi } from "vitest";
import type { Uniquery } from "@uniqu/core";
import {
  collectExportRows,
  withStableOrder,
  ExportAbortError,
  type ExportPageFetcher,
} from "./export-paging";

function pageOf(start: number, size: number, total: number) {
  const data = [];
  for (let i = start; i < Math.min(start + size, total); i++) data.push({ id: i });
  return { data, count: total };
}

describe("withStableOrder", () => {
  it("appends the primary keys as a tiebreaker after the user sorters", () => {
    const q: Uniquery = { controls: { $sort: { name: 1 } } };
    const out = withStableOrder(q, ["id"]);
    expect(Object.keys(out.controls!.$sort!)).toEqual(["name", "id"]);
    expect(out.controls!.$sort!.id).toBe(1);
  });

  it("never replaces an existing sort direction on a pk field", () => {
    const q: Uniquery = { controls: { $sort: { id: -1 } } };
    expect(withStableOrder(q, ["id"])).toBe(q);
  });

  it("creates $sort when the query has none", () => {
    const out = withStableOrder({ controls: {} }, ["a", "b"]);
    expect(out.controls!.$sort).toEqual({ a: 1, b: 1 });
  });

  it("returns the input query when there are no primary keys", () => {
    const q: Uniquery = { controls: {} };
    expect(withStableOrder(q, [])).toBe(q);
  });

  it("does not mutate the input query", () => {
    const q: Uniquery = { controls: { $sort: { name: 1 } } };
    withStableOrder(q, ["id"]);
    expect(q.controls!.$sort).toEqual({ name: 1 });
  });
});

describe("collectExportRows", () => {
  it("pages until a short page and reports progress with the total", async () => {
    const fetchPage = vi.fn((_q, page: number, size: number) =>
      Promise.resolve(pageOf((page - 1) * size, size, 25)),
    );
    const onProgress = vi.fn();
    const { rows, total } = await collectExportRows({
      query: { controls: {} },
      pageSize: 10,
      fetchPage,
      onProgress,
    });
    expect(rows).toHaveLength(25);
    expect(total).toBe(25);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(onProgress.mock.calls).toEqual([
      [10, 25],
      [20, 25],
      [25, 25],
    ]);
  });

  it("stops on the reported count even when the last page is full", async () => {
    const fetchPage = vi.fn((_q, page: number, size: number) =>
      Promise.resolve(pageOf((page - 1) * size, size, 20)),
    );
    const { rows } = await collectExportRows({ query: { controls: {} }, pageSize: 10, fetchPage });
    expect(rows).toHaveLength(20);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("aborts between pages with an AbortError-shaped rejection", async () => {
    const controller = new AbortController();
    const fetchPage = vi.fn((_q, page: number, size: number) => {
      if (page === 2) controller.abort();
      return Promise.resolve(pageOf((page - 1) * size, size, 100));
    });
    await expect(
      collectExportRows({
        query: { controls: {} },
        pageSize: 10,
        concurrency: 1,
        fetchPage,
        signal: controller.signal,
      }),
    ).rejects.toSatisfy((e: Error) => e instanceof ExportAbortError && e.name === "AbortError");
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  // WHY: on a slow server the export stayed "running" until the answer nobody waited for.
  it("an abort does not wait for the page on its way, and hands the signal on", async () => {
    const controller = new AbortController();
    const fetchPage = vi.fn<ExportPageFetcher>(() => new Promise(() => {}));
    const onProgress = vi.fn();
    const run = collectExportRows({
      query: { controls: {} },
      pageSize: 10,
      signal: controller.signal,
      fetchPage,
      onProgress,
    });
    const { signal } = fetchPage.mock.calls[0]![3]!;
    expect(signal.aborted).toBe(false);
    controller.abort();
    await expect(run).rejects.toThrow(ExportAbortError);
    expect(signal.aborted).toBe(true);
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("aborts before the first request when the signal is already aborted", async () => {
    const fetchPage = vi.fn();
    await expect(
      collectExportRows({
        query: { controls: {} },
        fetchPage,
        signal: AbortSignal.abort(),
      }),
    ).rejects.toThrow(ExportAbortError);
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("honours maxRows", async () => {
    const fetchPage = vi.fn((_q, page: number, size: number) =>
      Promise.resolve(pageOf((page - 1) * size, size, 100)),
    );
    const { rows } = await collectExportRows({
      query: { controls: {} },
      pageSize: 10,
      maxRows: 15,
      fetchPage,
    });
    expect(rows).toHaveLength(15);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("projects rows through mapRow and never projects past maxRows", async () => {
    const fetchPage = vi.fn((_q, page: number, size: number) =>
      Promise.resolve(pageOf((page - 1) * size, size, 100)),
    );
    const mapRow = vi.fn((row: Record<string, unknown>) => [row.id] as const);
    const { rows } = await collectExportRows({
      query: { controls: {} },
      pageSize: 10,
      maxRows: 12,
      fetchPage,
      mapRow,
    });
    expect(rows).toEqual(Array.from({ length: 12 }, (_, i) => [i]));
    expect(mapRow).toHaveBeenCalledTimes(12);
  });
});

describe("several pages at once", () => {
  type Answer = Awaited<ReturnType<ExportPageFetcher>>;
  /** An endpoint whose answers come when the test says so. */
  function endpoint(total: number, answerOf = pageOf as (...args: number[]) => Answer) {
    const open = new Map<number, { answer: () => void; fail: (e: Error) => void }>();
    const signals: AbortSignal[] = [];
    const fetchPage: ExportPageFetcher = (_q, page, size, options) => {
      signals.push(options!.signal);
      return new Promise((resolve, reject) => {
        open.set(page, {
          answer: () => {
            open.delete(page);
            resolve(answerOf((page - 1) * size, size, total));
          },
          fail: reject,
        });
      });
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    return { fetchPage, open, signals, settle, asked: () => [...open.keys()] };
  }

  it("the first alone, then three at a time; the rows come in order", async () => {
    const { fetchPage, open, settle, asked } = endpoint(65);
    const done: number[] = [];
    const taken: number[] = [];
    const run = collectExportRows({
      query: {},
      pageSize: 10,
      fetchPage,
      mapRow: (row) => row.id as number,
      onRows: (rows) => void taken.push(...rows),
      onProgress: (n) => done.push(n),
    });
    await settle();
    expect(asked()).toEqual([1]);
    open.get(1)!.answer();
    await settle();
    expect(asked()).toEqual([2, 3, 4]);
    open.get(4)!.answer();
    open.get(3)!.answer();
    await settle();
    // Page 2 is not there: nothing of the others is handed over, and no more is asked for.
    expect([asked(), taken.length, done]).toEqual([[2], 10, [10, 20, 30]]);
    open.get(2)!.answer();
    await settle();
    expect([asked(), taken.length]).toEqual([[5, 6, 7], 40]);
    for (const page of asked().toReversed()) open.get(page)!.answer();
    expect(await run).toEqual({ rows: [], total: 65 });
    expect(taken).toEqual(Array.from({ length: 65 }, (_, i) => i));
    expect(done.at(-1)).toBe(65);
  });

  it("a page that fails cancels the others, also while an earlier one is waited for", async () => {
    const { fetchPage, open, settle, signals } = endpoint(100);
    const run = collectExportRows({ query: {}, pageSize: 10, fetchPage });
    const result = expect(run).rejects.toThrow("no");
    await settle();
    open.get(1)!.answer();
    await settle();
    open.get(4)!.fail(new Error("no"));
    await result;
    expect(signals).toHaveLength(4);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });

  it("an abort cancels all requests on their way", async () => {
    const { fetchPage, open, settle, signals } = endpoint(100);
    const controller = new AbortController();
    const run = collectExportRows({
      query: {},
      pageSize: 10,
      concurrency: 5,
      fetchPage,
      signal: controller.signal,
    });
    const result = expect(run).rejects.toThrow(ExportAbortError);
    await settle();
    open.get(1)!.answer();
    await settle();
    controller.abort();
    await result;
    expect(signals).toHaveLength(6);
    expect(signals.every((one) => one.aborted)).toBe(true);
  });

  it("asks for no page that `maxRows` does not need, and waits for `onRows`", async () => {
    const { fetchPage, open, settle, asked } = endpoint(1000);
    let next!: () => void;
    const sizes: number[] = [];
    const run = collectExportRows({
      query: {},
      pageSize: 10,
      maxRows: 25,
      fetchPage,
      onRows: (rows) => {
        sizes.push(rows.length);
        return new Promise((resolve) => (next = resolve));
      },
    });
    await settle();
    open.get(1)!.answer();
    await settle();
    expect(asked()).toEqual([2, 3]);
    for (const page of [2, 3]) open.get(page)!.answer();
    await settle();
    expect(sizes).toEqual([10]);
    next();
    await settle();
    next();
    await settle();
    next();
    await run;
    expect(sizes).toEqual([10, 10, 5]);
  });

  it("without a count one page follows the other", async () => {
    let running = 0;
    const fetchPage = vi.fn(async (_q: Uniquery, page: number, size: number) => {
      expect(++running).toBe(1);
      await Promise.resolve();
      running--;
      return { data: pageOf((page - 1) * size, size, 35).data };
    });
    const { rows, total } = await collectExportRows({ query: {}, pageSize: 10, fetchPage });
    expect([rows.length, total, fetchPage.mock.calls.length]).toEqual([35, undefined, 4]);
  });
});

describe("an endpoint that gives fewer rows at once than asked for", () => {
  /** `cap` rows at most; `declared`: it says so. `hidden`: rows it leaves out of its pages. */
  function capped(opts: { cap: number; total: number; declared?: boolean; hidden?: number[] }) {
    const { cap, total, declared, hidden = [] } = opts;
    return vi.fn<ExportPageFetcher>(async (_q, page, size) => {
      const own = declared ? Math.min(size, cap) : size;
      const start = (page - 1) * own;
      const data = pageOf(start, Math.min(own, cap), total).data;
      return {
        data: data.filter(({ id }) => !hidden.includes(id)),
        count: total,
        itemsPerPage: own,
      };
    });
  }
  const ids = (rows: Record<string, unknown>[]) => rows.map((row) => row.id);
  const all = (n: number) => Array.from({ length: n }, (_, i) => i);
  const primaryKeys = ["id"];

  it("goes on with the size it says", async () => {
    const fetchPage = capped({ cap: 40, total: 130, declared: true });
    const { rows } = await collectExportRows({ query: {}, pageSize: 100, fetchPage });
    expect(ids(rows)).toEqual(all(130));
    expect(fetchPage.mock.calls.map(([, page, size]) => [page, size])).toEqual([
      [1, 100],
      [2, 40],
      [3, 40],
      [4, 40],
    ]);
  });

  it.each([7, 25, 30, 50, 99])("finds out about a limit of %i it does not tell", async (cap) => {
    for (const keys of [primaryKeys, undefined]) {
      const fetchPage = capped({ cap, total: 330 });
      const { rows } = await collectExportRows({
        query: {},
        pageSize: 100,
        fetchPage,
        primaryKeys: keys,
      });
      expect(ids(rows)).toEqual(all(330));
    }
  });

  it("a page that is short for another reason ends nothing, and no row comes twice", async () => {
    const fetchPage = capped({ cap: 100, total: 330, hidden: [5, 150, 151, 329] });
    const { rows } = await collectExportRows({
      query: {},
      pageSize: 100,
      fetchPage,
      primaryKeys,
    });
    expect(ids(rows)).toEqual(all(330).filter((id) => ![5, 150, 151, 329].includes(id)));
  });

  it("a count that is too high ends with the first page without rows", async () => {
    const fetchPage = vi.fn<ExportPageFetcher>(async (_q, page, size) => ({
      ...pageOf((page - 1) * size, size, 15),
      count: 100_000,
    }));
    const { rows } = await collectExportRows({ query: {}, pageSize: 10, fetchPage });
    expect(rows).toHaveLength(15);
    expect(fetchPage.mock.calls.length).toBeLessThan(10);
  });

  it("one that gives all rows at once is asked once", async () => {
    const fetchPage = vi.fn(() => Promise.resolve(pageOf(0, 25, 25)));
    const { rows } = await collectExportRows({ query: {}, pageSize: 10, fetchPage });
    expect([rows.length, fetchPage.mock.calls.length]).toEqual([25, 1]);
  });
});
