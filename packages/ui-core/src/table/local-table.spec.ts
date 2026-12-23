import { getUiTexts } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { ref, shallowRef } from "vue";
import { createLocalTable, type LocalTableOptions } from "./local-table";
import { flushPromises, mockColumn } from "../__tests__/table-helpers";

type Rows = Record<string, unknown>[];

function setup(opts: Partial<LocalTableOptions> = {}) {
  const rows = shallowRef<Rows>([{ id: 1 }, { id: 2 }]);
  const table = createLocalTable(
    { rows, columns: [mockColumn("id")], ...opts },
    { texts: getUiTexts() },
  );
  return { rows, table, state: table.state };
}

const ids = (rows: Rows) => rows.map((row) => row.id);

describe("createLocalTable", () => {
  it("lists nothing before its start", async () => {
    const { state } = setup();
    await flushPromises();
    expect(state.tableDef.value).toBeNull();
    expect(state.results.value).toEqual([]);
  });

  it("follows the rows, until it is stopped", async () => {
    const { rows, table, state } = setup();
    const stop = table.start();
    await flushPromises();
    expect(ids(state.results.value)).toEqual([1, 2]);
    rows.value = [{ id: 3 }];
    await flushPromises();
    expect(ids(state.results.value)).toEqual([3]);
    stop();
    rows.value = [{ id: 4 }];
    await flushPromises();
    expect(ids(state.results.value)).toEqual([3]);
    table.start();
    await flushPromises();
    expect(ids(state.results.value)).toEqual([4]);
  });

  it("asks once after a start, a stop and a start, also for a getter of new rows", async () => {
    let read = 0;
    const { table, state } = setup({
      rows: () => {
        read++;
        return [{ id: 1 }];
      },
    });
    table.start()();
    table.start();
    await flushPromises();
    const after = read;
    await flushPromises();
    expect(read).toBe(after);
    expect(ids(state.results.value)).toEqual([1]);
  });

  it("keeps of the selection what the new rows still have", async () => {
    const selectedRows = ref<unknown[]>([]);
    const { rows, table } = setup({ selection: { rowValueFn: (r) => r.id, selectedRows } });
    table.start();
    await flushPromises();
    selectedRows.value = [1, 2];
    rows.value = [{ id: 2 }, { id: 3 }];
    await flushPromises();
    expect(selectedRows.value).toEqual([2]);
  });

  describe("refresh", () => {
    const started = async (opts: Partial<LocalTableOptions> = {}) => {
      const made = setup(opts);
      made.table.start();
      await flushPromises();
      return made;
    };

    it("shows the new rows at once, and asks for nothing after it", async () => {
      const { rows, table, state } = await started();
      const ref = state.results;
      rows.value = [{ id: 3 }, { id: 4 }, { id: 5 }];
      table.refresh();
      expect(ids(ref.value)).toEqual([3, 4, 5]);
      expect(state.totalCount.value).toBe(3);
      expect(state.dataAt(2)).toEqual({ id: 5 });
      expect(state.querying.value).toBe(false);
      const shown = ref.value;
      await flushPromises();
      expect(ref.value).toBe(shown);
    });

    it("keeps the array of rows that are the same", async () => {
      const { rows, table, state } = await started({ limit: 2 });
      const shown = state.results.value;
      rows.value = [...rows.value, { id: 3 }];
      table.refresh();
      expect(state.results.value).toBe(shown);
      expect(state.totalCount.value).toBe(3);
    });

    it("searches, sorts and pages them; past the end it shows the last page", async () => {
      const { rows, table, state } = await started({ limit: 2, searchPaths: ["id"] });
      rows.value = [1, 2, 3].map((id) => ({ id }));
      state.sorters.value = [{ field: "id", direction: "desc" }];
      state.pagination.value = { page: 2, itemsPerPage: 2 };
      await flushPromises();
      rows.value = [1, 2, 3, 4, 5].map((id) => ({ id }));
      table.refresh();
      expect(ids(state.results.value)).toEqual([3, 2]);
      expect(state.resultsStart.value).toBe(2);
      rows.value = [{ id: 7 }];
      table.refresh();
      expect(ids(state.results.value)).toEqual([7]);
      expect(state.pagination.value.page).toBe(1);
      await flushPromises();
      expect(ids(state.results.value)).toEqual([7]);
    });

    it("replaces the rows in view of a window table, and keeps the scroll position", async () => {
      const list = (count: number, text = "") =>
        Array.from({ length: count }, (_, id) => ({ id, text }));
      const { rows, table, state } = await started();
      state.viewportRowCount.value = 10;
      rows.value = list(400);
      table.refresh();
      state.topIndex.value = 195;
      await flushPromises();
      rows.value = list(400, "new");
      table.refresh();
      expect(state.topIndex.value).toBe(195);
      expect(state.dataAt(195)).toEqual({ id: 195, text: "new" });
      expect(state.dataAt(204)).toEqual({ id: 204, text: "new" });
      expect(state.dataAt(0)).toBeUndefined();
      rows.value = list(20);
      table.refresh();
      expect(state.topIndex.value).toBe(10);
      expect(state.dataAt(19)).toEqual({ id: 19, text: "" });
      expect(state.dataAt(20)).toBeUndefined();
    });

    it("tells before what it will show, with the same array", async () => {
      const { rows, table, state } = await started({ limit: 2 });
      const next = [{ id: 5 }, { id: 6 }, { id: 7 }];
      const { list, page } = table.preview(next)!;
      expect(ids(list)).toEqual([5, 6, 7]);
      expect(ids(page)).toEqual([5, 6]);
      expect(table.preview(next)!.page).toBe(page);
      expect(ids(state.results.value)).toEqual([1, 2]);
      rows.value = next;
      table.refresh();
      expect(state.results.value).toBe(page);
      expect(table.preview([...next, { id: 8 }])!.page).toBe(page);
      expect(setup().table.preview(next)).toBeUndefined();
    });

    it("tells it of a window table too: the blocks in view", async () => {
      const { rows, table, state } = await started();
      state.viewportRowCount.value = 10;
      rows.value = Array.from({ length: 400 }, (_, id) => ({ id }));
      table.refresh();
      state.topIndex.value = 195;
      await flushPromises();
      const next = Array.from({ length: 400 }, (_, id) => ({ id: id + 1 }));
      const { page } = table.preview(next)!;
      expect(page).toContain(next[195]);
      expect(page).not.toContain(next[0]);
      rows.value = next;
      table.refresh();
      expect(state.results.value).toBe(page);
    });

    it("wins over a query under way, and leaves the first one alone", async () => {
      const { rows, table, state } = setup();
      table.start();
      rows.value = [{ id: 8 }];
      table.refresh();
      expect(state.results.value).toEqual([]);
      await flushPromises();
      expect(ids(state.results.value)).toEqual([8]);
      const slow = state.queryImmediate();
      await Promise.resolve();
      rows.value = [{ id: 9 }];
      table.refresh();
      await slow;
      expect(ids(state.results.value)).toEqual([9]);
      expect(state.querying.value).toBe(false);
    });
  });
});
