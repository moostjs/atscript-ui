import { describe, expect, it, vi } from "vitest";
import { ref, shallowRef } from "vue";
import type { SelectionMode } from "@atscript/ui-table";
import type { RowHooks } from "./row-meta";
import { createWindowRows } from "./window-rows";
import { mockColumn, rows, seedWindowCache, startTableState } from "../__tests__/table-helpers";

function setup(
  opts: { loaded?: number; total?: number; select?: SelectionMode; hooks?: RowHooks } = {},
) {
  const { loaded = 10, total = loaded, hooks = {} } = opts;
  const { state } = startTableState({
    columns: [mockColumn("id"), mockColumn("note", { sortable: false })],
    blockQuery: true,
    selection: { rowValueFn: (row) => row.id },
  });
  seedWindowCache(state, rows(0, loaded), total);
  state.viewportRowCount.value = 3;
  const select = ref<SelectionMode>(opts.select ?? "none");
  const peek = ref(false);
  const columns = shallowRef(state.columns.value);
  const view = createWindowRows(state, {
    columns: () => columns.value,
    select: () => select.value,
    hooks: () => hooks,
    peekRow: () => peek.value,
  });
  return { state, select, peek, columns, ...view };
}

describe("createWindowRows", () => {
  it("gives the rows in view, by their index in the dataset", () => {
    const { state, slots } = setup();
    state.topIndex.value = 4;
    expect(slots.value.map((s) => [s.s, s.abs, s.row?.id])).toEqual([
      [0, 4, 4],
      [1, 5, 5],
      [2, 6, 6],
    ]);
  });

  it("adds the cut-off row, except at the end of the data", () => {
    const { state, peek, slots } = setup();
    peek.value = true;
    expect(slots.value.map((s) => s.peek)).toEqual([false, false, false, true]);
    state.topIndex.value = 7;
    expect(slots.value.map((s) => s.abs)).toEqual([7, 8, 9]);
  });

  it("gives them for other rows too, scrolled no further than these go", () => {
    const { state, slots, slotsOf } = setup();
    state.topIndex.value = 6;
    const views = (of: { row?: unknown; abs: number }[]) => of.map((s) => [s.abs, s.row]);
    expect(views(slotsOf(["a", "b", "c", "d"] as never))).toEqual([
      [1, "b"],
      [2, "c"],
      [3, "d"],
    ]);
    expect(slots.value.map((s) => s.abs)).toEqual([6, 7, 8]);
  });

  it("names the active row while it is rendered", () => {
    const { state, activeRowId } = setup({ loaded: 5, total: 10 });
    expect(activeRowId.value).toBeUndefined();
    state.setActive(1);
    expect(activeRowId.value).toBe(state.rowId(1));
    state.topIndex.value = 2;
    expect(activeRowId.value).toBeUndefined();
    // In view, but not loaded.
    state.topIndex.value = 5;
    state.setActive(6);
    expect(activeRowId.value).toBeUndefined();
  });

  it("tells a row that is not loaded, and one that failed", () => {
    const { state, slots } = setup({ loaded: 1, total: 3 });
    vi.spyOn(state, "errorAt").mockImplementation((abs) => (abs === 2 ? new Error("x") : null));
    expect(slots.value.map((s) => s.row === undefined)).toEqual([false, true, true]);
    expect(slots.value.map((s) => s.errored)).toEqual([false, false, true]);
  });

  it("marks the selected rows only in a table with selection", () => {
    const { state, select, slots } = setup();
    state.selectedRows.value = [1];
    expect(slots.value.map((s) => s.ariaSelected)).toEqual([undefined, undefined, undefined]);
    select.value = "multi";
    expect(slots.value.map((s) => s.ariaSelected)).toEqual(["false", "true", "false"]);
  });

  it("asks the hooks with the row's index in the dataset", () => {
    const rowClass = vi.fn(() => "x");
    const { state, slots } = setup({ hooks: { rowClass } });
    state.topIndex.value = 5;
    expect(slots.value.map((s) => s.cls)).toEqual(["x", "x", "x"]);
    expect(
      rowClass.mock.calls.map((call: unknown[]) => (call[1] as { index: number }).index),
    ).toEqual([5, 6, 7]);
  });

  it("has a header checkbox only when every row is loaded", () => {
    const partly = setup({ loaded: 5, total: 10, select: "multi" });
    expect(partly.selectAllState.value).toBeUndefined();
    partly.toggleAll();
    expect(partly.state.selectedRows.value).toEqual([]);

    const all = setup({ loaded: 4, select: "multi" });
    expect(all.selectAllState.value).toBe("none");
    all.toggleAll();
    expect(all.state.selectedRows.value).toEqual([0, 1, 2, 3]);
    expect(all.selectAllState.value).toBe("all");
    all.select.value = "single";
    expect(all.selectAllState.value).toBeUndefined();
  });

  it("takes the sort off a column the table does not sort by", () => {
    const { columns, headerColumns } = setup();
    columns.value = [mockColumn("id"), mockColumn("own")];
    expect(headerColumns.value.map((c) => c.sortable)).toEqual([true, false]);
  });
});
