import { describe, expect, it } from "vitest";
import type { TableDef } from "@atscript/ui";
import { nextTick, ref } from "vue";
import { toSelectAllState } from "./selection";
import { createTableSelection } from "./selection-persistence";
import type { ReactiveTableState } from "./types";
import {
  mockColumn,
  mockTableDef,
  seedWindowCache,
  startTableState,
} from "../__tests__/table-helpers";

describe("toSelectAllState", () => {
  it("the header tri-state never reads `none` in query mode", () => {
    expect(toSelectAllState(0, 3, true)).toBe("some");
    expect(toSelectAllState(3, 3, true)).toBe("all");
    expect(toSelectAllState(0, 3)).toBe("none");
  });
});

// WHY: a refresh brings every row as a new object. Compared as objects, the selection was gone with
// the first refresh, though the type says by `@meta.id` which row is which.
describe("a selection without `rowValueFn`", () => {
  function setup(def?: TableDef) {
    const selectedRows = ref<unknown[]>([]);
    const { state } = startTableState({
      columns: [mockColumn("name")],
      selection: { selectedRows },
      def,
    });
    createTableSelection(state).start();
    const load = async (...names: [id: number, name: string][]) => {
      seedWindowCache(
        state,
        names.map(([id, name]) => ({ id, name })),
      );
      await nextTick();
    };
    const row = (index: number) => state.results.value[index]!;
    return { state, selectedRows, load, row };
  }
  const selectedNames = (state: ReactiveTableState) =>
    state.results.value.filter((row) => state.isPkSelected(row)).map((row) => row.name);

  it("goes by the type's key: it stays with a refresh, and holds the rows as they are now", async () => {
    const { state, selectedRows, load, row } = setup();
    await load([1, "a"], [2, "b"], [3, "c"]);
    state.toggleRow(row(0), 0, "multi");
    state.toggleRow(row(2), 2, "multi");
    expect(selectedRows.value).toEqual([
      { id: 1, name: "a" },
      { id: 3, name: "c" },
    ]);

    await load([3, "c2"], [1, "a"], [4, "d"]);
    expect(selectedNames(state)).toEqual(["c2", "a"]);
    expect(selectedRows.value).toEqual([
      { id: 1, name: "a" },
      { id: 3, name: "c2" },
    ]);
    expect(state.selectedRowObjects.value).toEqual([row(1), row(0)]);

    state.toggleRow(row(0), 0, "multi");
    expect(selectedRows.value).toEqual([{ id: 1, name: "a" }]);
    await load([5, "e"]);
    expect(selectedRows.value).toEqual([]);
  });

  it("the header picks each row once, and takes the picked ones out", async () => {
    const { state, selectedRows, load, row } = setup();
    await load([1, "a"], [2, "b"]);
    selectedRows.value = [{ id: 2, name: "from the app" }];
    expect(state.selectAllState()).toBe("some");
    state.toggleAll();
    expect(selectedRows.value).toEqual([{ id: 2, name: "from the app" }, row(0)]);
    expect(state.selectAllState()).toBe("all");
    state.toggleAll();
    expect(selectedRows.value).toEqual([]);
  });

  it("`single` unpicks the row picked before a refresh", async () => {
    const { state, selectedRows, load, row } = setup();
    await load([1, "a"]);
    state.toggleRow(row(0), 0, "single");
    await load([1, "a"]);
    state.toggleRow(row(0), 0, "single");
    expect(selectedRows.value).toEqual([]);
  });

  it("rows of a type without a key, or without its value, are the same only as themselves", async () => {
    const columns = [mockColumn("name")];
    const noKey = { ...mockTableDef(columns), primaryKeys: [], preferredId: [] };
    const { state, selectedRows, load, row } = setup(noKey);
    await load([1, "a"], [1, "b"]);
    state.toggleRow(row(0), 0, "multi");
    expect(selectedNames(state)).toEqual(["a"]);
    await load([1, "a"], [1, "b"]);
    expect(selectedRows.value).toEqual([]);

    const other = setup();
    const rows = [{ name: "a" }, { name: "b" }];
    seedWindowCache(other.state, rows);
    other.state.toggleRow(rows[1]!, 1, "multi");
    expect(selectedNames(other.state)).toEqual(["b"]);
  });
});
