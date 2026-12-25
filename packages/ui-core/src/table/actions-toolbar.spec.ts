import { getUiTexts } from "@atscript/ui";
import type { TDbActionInfo } from "@atscript/db-client";
import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { createActionsToolbar, type ActionsLevel } from "./actions-toolbar";
import type { ReactiveTableState } from "./types";
import {
  flushPromises,
  mockColumn,
  mockTableDef,
  seedWindowCache,
  startTableState,
  stubClient,
} from "../__tests__/table-helpers";

const action = (name: string, level: TDbActionInfo["level"]): TDbActionInfo => ({
  name,
  label: name,
  level,
  processor: "backend",
  value: name,
});
const add = action("add", "table");
const edit = action("edit", "row");
const block = action("block", "row");
const purge = action("purge", "rows");

/** Offers all 10 matching rows, and selects them. */
function allMatching(state: ReactiveTableState, select = true) {
  state.selectMode.value = "multi";
  state.allowSelectAllMatching.value = true;
  state.totalCount.value = 10;
  if (select) state.selectAllMatching();
}

function setup(
  opts: { table?: TDbActionInfo[]; rows?: TDbActionInfo[]; run?: () => Promise<unknown> } = {},
) {
  const def = mockTableDef([mockColumn("id")]);
  def.actions = {
    table: opts.table ?? [add],
    row: [edit, block],
    rows: opts.rows ?? [purge],
    default: { row: edit },
  };
  const { state } = startTableState({
    def,
    selection: { rowValueFn: (row) => row.id },
    client: stubClient({ action: vi.fn(opts.run ?? (async () => ({}))) } as never),
  });
  seedWindowCache(state, [{ id: 1 }, { id: 2 }]);
  const level = ref<ActionsLevel | "auto">("auto");
  const toolbar = createActionsToolbar(state, { level: () => level.value, t: getUiTexts().t });
  const names = () => {
    const { defaultAction, otherActions, trailingRowActions } = toolbar.resolved.value;
    return [
      defaultAction?.name,
      otherActions.map((a) => a.name),
      trailingRowActions.map((a) => a.name),
    ];
  };
  return { state, level, toolbar, names };
}

describe("createActionsToolbar", () => {
  it("follows the selection: the table, one row, several rows", () => {
    const { state, toolbar, names } = setup();
    expect(toolbar.resolved.value.level).toBe("table");
    expect(names()).toEqual(["add", [], []]);
    state.selectedRows.value = [2];
    expect(toolbar.resolved.value).toMatchObject({
      level: "row",
      ids: [{ id: 2 }],
      row: { id: 2 },
    });
    expect(names()).toEqual(["edit", ["block"], ["purge"]]);
    state.selectedRows.value = [1, 2];
    expect(toolbar.resolved.value).toMatchObject({ level: "rows", ids: [{ id: 1 }, { id: 2 }] });
    expect(names()).toEqual(["purge", [], []]);
  });

  it("a toolbar for a row takes the active one", () => {
    const { state, level, toolbar, names } = setup();
    level.value = "row";
    state.setActive(1);
    expect(toolbar.resolved.value.ids).toEqual([{ id: 2 }]);
    expect(names()).toEqual(["edit", ["block"], []]);
  });

  it("rowActions holds from two selected rows on, and for every row of a query", () => {
    const query = (name: string) => ({ ...action(name, "rows"), queryTarget: { maxRows: 50 } });
    const { state, toolbar, names } = setup({ rows: [query("purge"), query("export")] });
    const labels = () => toolbar.resolved.value.otherActions.map((a) => a.label);
    state.rowActions.value = { overrides: { export: { label: "Download" } } };
    state.selectedRows.value = [1, 2];
    expect(labels()).toEqual(["purge", "Download"]);
    state.rowActions.value = { exclude: ["purge"] };
    expect(names()).toEqual(["export", [], []]);
    state.rowActions.value = { include: ["purge"], overrides: { purge: { label: "Erase" } } };
    expect(toolbar.resolved.value.defaultAction?.label).toBe("Erase");

    allMatching(state);
    expect(toolbar.resolved.value.defaultAction).toMatchObject({ name: "purge", label: "Erase" });
    state.rowActions.value = { exclude: ["purge", "export"] };
    expect(toolbar.hasAny.value).toBe(false);
  });

  it("an override does not enable an action no selected row allows", () => {
    const { state, names } = setup();
    seedWindowCache(state, [
      { id: 1, $actions: [] },
      { id: 2, $actions: [] },
    ]);
    state.rowActions.value = { include: ["purge"], overrides: { purge: { label: "Erase" } } };
    state.selectedRows.value = [1, 2];
    expect(names()).toEqual([undefined, [], []]);
  });

  it("offers every matching row only for an action that rowActions leaves", () => {
    const { state } = setup({ rows: [{ ...purge, queryTarget: { maxRows: 50 } }] });
    allMatching(state, false);
    expect(state.canSelectAllMatching.value).toBe(true);
    state.rowActions.value = { exclude: ["purge"] };
    expect(state.canSelectAllMatching.value).toBe(false);
  });

  it("gives an only action the button, several a menu", () => {
    expect(setup().toolbar.hasAny.value).toBe(true);
    expect(setup({ table: [] }).toolbar.hasAny.value).toBe(false);
    expect(setup({ table: [add, action("sync", "table")] }).names()).toEqual([
      undefined,
      ["add", "sync"],
      [],
    ]);
  });

  it("names a running action as its button does", async () => {
    const { state, toolbar } = setup();
    state.rowActions.value = {
      overrides: { block: { label: "Lock" } },
      extra: [{ name: "audit", label: "Audit trail", onInvoke: () => {} }],
    };
    state.selectedRows.value = [1];
    toolbar.start();
    const { otherActions } = toolbar.resolved.value;
    for (const [name, label] of [
      ["block", "Lock"],
      ["audit", "Audit trail"],
    ]) {
      const done = state.actions.invoke(otherActions.find((a) => a.name === name)!);
      await nextTick();
      expect(toolbar.liveMessage.value).toContain(label);
      await done;
      await flushPromises();
    }
  });

  it("says that an action runs and how it ended, only while started", async () => {
    let settle!: (ok: boolean) => void;
    const run = () =>
      new Promise((resolve, reject) => {
        settle = (ok) => (ok ? resolve({}) : reject(new Error("no")));
      });
    const { state, toolbar } = setup({ run });
    const invoke = async (ok: boolean) => {
      const done = state.actions.invoke(add);
      await nextTick();
      const during = [toolbar.liveMessage.value, toolbar.triggerLabel(add), toolbar.isRunning(add)];
      settle(ok);
      await done;
      await flushPromises();
      return [...during, toolbar.liveMessage.value];
    };
    expect(await invoke(true)).toEqual(["", "add, running", true, ""]);
    const stop = toolbar.start();
    const [running, , , finished] = await invoke(true);
    expect(running).toContain("add");
    expect(finished).toContain("add");
    const failed = (await invoke(false))[3];
    expect(failed).not.toBe(finished);
    stop();
    expect(await invoke(true)).toEqual([failed, "add, running", true, failed]);
    toolbar.start();
    expect((await invoke(true))[3]).toBe(finished);
  });
});
