import type { Client } from "@atscript/db-client";
import type { TTableActionInfo } from "@atscript/ui-table";
import { describe, expect, it, vi } from "vitest";
import { nextTick, watch, type Ref } from "vue";
import {
  flushPromises,
  mockColumn,
  startTableState,
  type TableStateOptions,
} from "../__tests__/table-helpers";
import { createTableSelection, type SelectionPersistence } from "./selection-persistence";

type Row = Record<string, unknown>;

const act: TTableActionInfo = {
  name: "touch",
  label: "Touch",
  level: "row",
  processor: "backend",
  value: "/rows/actions/touch",
};
const remove: TTableActionInfo = { ...act, name: "__remove", processor: "__remove", value: "" };

/** A table over `total` rows of a server; `down` makes its reads fail. */
function setup(
  total: number,
  opts: TableStateOptions & { mode?: SelectionPersistence; actions?: { refresh?: boolean } } = {},
) {
  let rows: Row[] = Array.from({ length: total }, (_, id) => ({ id, name: "a" }));
  const server = { down: false };
  const pages = vi.fn(async (_query: unknown, page: number, size: number) => {
    if (server.down) throw new Error("503");
    const data = rows.slice((page - 1) * size, page * size).map((row) => structuredClone(row));
    return { data, count: rows.length, page, itemsPerPage: size, pages: 1 };
  });
  const client = {
    pages,
    action: vi.fn(async (_name: string, { id }: Row) => {
      rows = rows.map((row) => (row.id === id ? { id, name: "b" } : row));
    }),
    remove: vi.fn(async ({ id }: Row) => {
      rows = rows.filter((row) => row.id !== id);
    }),
  } as unknown as Client;
  const { state } = startTableState({ columns: [mockColumn("name")], client, ...opts });
  createTableSelection(state, { mode: opts.mode }).start();
  const run = async (action: TTableActionInfo, id: number) => {
    const result = await state.actions.invoke(action, { id });
    expect(result.ok).toBe(true);
    await flushPromises();
  };
  const ids = () => state.results.value.map((row) => row.id);
  const asked = () => pages.mock.calls.map(([, page]) => page);
  return { state, server, pages, run, ids, asked };
}

/** Whether `querying` was `true` at any time while `run` ran. */
async function showsLoading(querying: Ref<boolean>, run: () => Promise<void>) {
  let shown = false;
  const stop = watch(querying, (now) => (shown ||= now), { flush: "sync" });
  await run();
  stop();
  return shown;
}

// WHY: the reload after an action was a loud query. When only that read failed, all rows went and
// the table showed an error, although the action had worked; and a window table jumped to the top.
describe("the reload after an action", () => {
  it.each([act, remove])("shows no loading, and the new rows: $name", async (action) => {
    const { state, run, ids } = setup(12);
    await state.queryImmediate();
    expect(await showsLoading(state.querying, () => run(action, 3))).toBe(false);
    expect(state.results.value[3]).toEqual(
      action === act ? { id: 3, name: "b" } : { id: 4, name: "a" },
    );
    expect(ids()).toHaveLength(action === act ? 12 : 11);
    expect(state.totalCount.value).toBe(action === act ? 12 : 11);
  });

  it("keeps the rows, the count and the selection when it fails, and tells", async () => {
    const { state, server, run, ids } = setup(12);
    await state.queryImmediate();
    state.toggleRow(state.results.value[5]!, 5, "multi");
    server.down = true;
    await run(act, 3);
    expect(ids()).toHaveLength(12);
    expect(state.totalCount.value).toBe(12);
    expect(state.selectedCount.value).toBe(1);
    expect(state.queryError.value).toBeNull();
    expect(state.lastError.value).toEqual({ error: new Error("503"), kind: "refresh" });
  });

  it("tells of a failure after each action, also when a timer has failed before", async () => {
    const { state, server, run } = setup(12);
    await state.queryImmediate();
    server.down = true;
    await state.queryImmediate({ silent: true });
    const first = state.lastError.value;
    await run(act, 3);
    const second = state.lastError.value;
    expect(second).not.toBe(first);
    await run(act, 4);
    expect(state.lastError.value).not.toBe(second);
  });

  it("keeps the place of a window table", async () => {
    const { state, run, asked, pages } = setup(1000);
    state.viewportRowCount.value = 20;
    await state.queryImmediate();
    state.topIndex.value = 550;
    await state.loadRange(550, 20);
    await flushPromises();
    pages.mockClear();
    await run(remove, 555);
    expect(state.topIndex.value).toBe(550);
    expect(state.dataAt(555)).toEqual({ id: 556, name: "a" });
    expect(state.totalCount.value).toBe(999);
    expect(asked()).toContain(6);
    expect(asked()).not.toContain(1);
  });

  it("turns to the last page when the page is empty now", async () => {
    const { state, run, ids } = setup(21, { limit: 10 });
    state.pagination.value = { page: 3, itemsPerPage: 10 };
    await state.queryImmediate();
    expect(await showsLoading(state.querying, () => run(remove, 20))).toBe(false);
    expect(state.pagination.value.page).toBe(2);
    expect(ids()).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(state.totalCount.value).toBe(20);
  });

  it("is the user's query when one is on its way, or due", async () => {
    const { state, server, run } = setup(12);
    await state.queryImmediate();
    state.query();
    server.down = true;
    await run(act, 3);
    expect(state.queryError.value?.message).toBe("503");

    server.down = false;
    await state.queryImmediate();
    state.filters.value = { name: [{ type: "eq", value: ["a"] }] };
    await nextTick();
    expect(state.mustRefresh.value).toBe(true);
    server.down = true;
    await run(act, 4);
    expect(state.mustRefresh.value).toBe(false);
    expect(state.lastError.value?.kind).toBe("query");
  });

  // Nothing is there to keep: the user waits for the rows, or for the error with its button.
  it("is a loud one in a table that shows an error, or has loaded nothing", async () => {
    const { state, server, run, ids } = setup(12);
    server.down = true;
    expect(await showsLoading(state.querying, () => run(act, 1))).toBe(true);
    expect(state.queryError.value?.message).toBe("503");
    expect(state.lastError.value?.kind).toBe("query");
    server.down = false;
    expect(await showsLoading(state.querying, () => run(act, 1))).toBe(true);
    expect(state.queryError.value).toBeNull();
    expect(ids()).toHaveLength(12);
    expect(await showsLoading(state.querying, () => run(act, 2))).toBe(false);
  });
});

describe("a deleted row is not selected any more", () => {
  it.each<[string, SelectionPersistence, boolean]>([
    ["with `persist`", "persist", false],
    ["when the rows could not be read again", "trim", true],
  ])("%s", async (_, mode, down) => {
    for (const rowValueFn of [
      undefined,
      (row: Row) => row.id,
      (row: Row) => `row/${String(row.id)}`,
    ]) {
      const { state, server, run } = setup(12, { mode, selection: { rowValueFn } });
      await state.queryImmediate();
      for (const at of [3, 5]) state.toggleRow(state.results.value[at]!, at, "multi");
      server.down = down;
      await run(remove, 3);
      expect(state.selectedRowObjects.value).toMatchObject([{ id: 5 }]);
      expect(state.selectedCount.value).toBe(1);
      await run(act, 4);
      expect(state.selectedCount.value).toBe(1);
    }
  });
});

describe("a silent refresh", () => {
  // WHY: it loaded the first page alone: the rows below were gone, and the user stood elsewhere.
  it("reads all that endless scrolling has loaded", async () => {
    const { state, run, ids, asked, pages } = setup(450, { limit: 100, blockSize: 100 });
    await state.queryImmediate();
    for (let i = 0; i < 2; i++) {
      state.queryNext();
      await flushPromises();
    }
    expect(ids()).toHaveLength(300);
    state.toggleRow(state.results.value[250]!, 250, "multi");
    pages.mockClear();
    await run(remove, 200);
    expect(asked()).toEqual([1, 2, 3]);
    expect(ids()).toHaveLength(300);
    expect(ids().slice(198, 202)).toEqual([198, 199, 201, 202]);
    expect(state.selectedRowObjects.value).toMatchObject([{ id: 250 }]);
    state.queryNext();
    await flushPromises();
    expect(ids()).toHaveLength(400);
  });

  // WHY: it dropped the blocks on their way, and they stood as loading for good.
  it("that fails asks for the blocks again that were on their way", async () => {
    const { state, server, pages } = setup(450, { limit: 100, blockSize: 100 });
    await state.queryImmediate();
    pages.mockReturnValueOnce(new Promise(() => {}));
    state.queryNext();
    server.down = true;
    await state.queryImmediate({ silent: true });
    server.down = false;
    expect(state.loadingAt(100)).toBe(false);

    state.viewportRowCount.value = 20;
    pages.mockReturnValueOnce(new Promise(() => {}));
    state.topIndex.value = 100;
    await nextTick();
    expect(state.loadingAt(100)).toBe(true);
    pages.mockRejectedValueOnce(new Error("503"));
    await state.queryImmediate({ silent: true });
    await flushPromises();
    expect(state.dataAt(100)).toEqual({ id: 100, name: "a" });
  });
});
