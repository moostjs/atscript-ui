import { describe, expect, it, vi } from "vitest";
import { clickRow, doubleClickRow } from "./row-clicks";
import { hasRowHooks, resolveRowMeta } from "./row-meta";
import { captureMainActions, seedWindowCache, startTableState } from "../__tests__/table-helpers";

const table = () => {
  const { state } = startTableState({ selection: { rowValueFn: (row) => row.id } });
  seedWindowCache(state, [{ id: 1 }, { id: 2 }]);
  return state;
};

describe("row hooks", () => {
  it("are there when the table or the renderer has one", () => {
    const state = table();
    expect(hasRowHooks(undefined, {})).toBe(false);
    expect(hasRowHooks(state, {})).toBe(false);
    expect(hasRowHooks(state, { rowClass: () => "x" })).toBe(true);
    state.rowSelectable.value = () => false;
    expect(hasRowHooks(state, {})).toBe(true);
  });

  it("give the row's class, attributes and why it is not selectable", () => {
    const state = table();
    state.rowSelectable.value = () => "locked";
    const hooks = { rowClass: () => "x", rowAttrs: () => ({ title: "t" }) };
    expect(resolveRowMeta(state, hooks, { id: 1 }, 0, () => false)).toEqual({
      selectable: { ok: false, reason: "locked" },
      cls: "x",
      attrs: { title: "t" },
    });
  });

  it("ask for the selection only when a hook reads it", () => {
    const isSelected = vi.fn(() => true);
    resolveRowMeta(undefined, { rowClass: () => "x" }, {}, 0, isSelected);
    expect(isSelected).not.toHaveBeenCalled();
    const meta = resolveRowMeta(
      undefined,
      { rowClass: (_, ctx) => (ctx.selected ? "on" : "off") },
      {},
      0,
      isSelected,
    );
    expect(meta.cls).toBe("on");
  });
});

describe("row clicks", () => {
  it.each([
    ["none", "row", []],
    ["multi", "control", []],
    ["multi", "row", [2]],
  ] as const)("select %s on %s", (select, selectOn, selected) => {
    const state = table();
    const { captured } = captureMainActions(state);
    clickRow(state, { id: 2 }, 1, { select, selectOn });
    expect(state.activeIndex.value).toBe(1);
    expect(state.selectedRows.value).toEqual(selected);
    expect(captured).toEqual([]);
  });

  it("a double click runs the main action of the row", () => {
    const state = table();
    const { captured } = captureMainActions(state);
    doubleClickRow(state, 1, new MouseEvent("dblclick"));
    expect(captured.map((req) => req.row.id)).toEqual([2]);
  });
});
