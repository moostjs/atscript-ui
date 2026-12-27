import type { Client, TDbActionInfo } from "@atscript/db-client";
import type { RowActionsConfig } from "@atscript/ui-table";
import { describe, expect, it, vi } from "vitest";
import { flushPromises, mockColumn, mockTableDef, startCore } from "../__tests__/table-helpers";
import { clickRow, doubleClickRow } from "./row-clicks";
import type { TableActionsOptions } from "./table-state";
import type { ReactiveTableState } from "./types";

const ship: TDbActionInfo = {
  name: "ship",
  label: "Ship",
  level: "row",
  processor: "backend",
  value: "/rows/actions/ship",
};
const row = { id: 7, name: "a" };

function start(actions: TableActionsOptions = {}, rowsOf?: ReactiveTableState) {
  const pages = vi.fn(async () => ({ data: [row], count: 1, page: 1, itemsPerPage: 50, pages: 1 }));
  const action = vi.fn(async (): Promise<unknown> => ({ ok: true }));
  const client = { pages, action } as unknown as Client;
  const { state, internals } = startCore({ client, actions, rowsOf });
  const def = mockTableDef([mockColumn("id"), mockColumn("name")]);
  def.actions = { ...def.actions, row: [ship], default: { ...def.actions.default, row: ship } };
  internals.init(def);
  return { state, pages, action };
}

/** A table with groups, and one with the rows of a group. */
async function both({ outer = {}, inner = {} }: Partial<Record<"outer" | "inner", object>> = {}) {
  const host = start(outer);
  const rows = start(inner, host.state);
  await flushPromises();
  const asked = () => [host.pages, rows.pages].map((one) => one.mock.calls.length);
  return { host, rows, asked };
}

const doubleClick = (state: ReactiveTableState) =>
  doubleClickRow(state, 0, new MouseEvent("dblclick"));

describe("the rows of a group", () => {
  it("tell the main action to the listener of the table around them", async () => {
    const { host, rows } = await both();
    const heard = vi.fn();
    const stop = host.state.registerMainActionListener(heard);
    doubleClick(rows.state);
    expect(heard).toHaveBeenCalledWith({ row, absIndex: 0, event: expect.any(MouseEvent) });
    // Enter, too.
    rows.state.handleNavKey(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(heard).toHaveBeenCalledTimes(2);
    expect(rows.action).not.toHaveBeenCalled();
    // One of their own comes first, and is the only one.
    const own = vi.fn();
    const stopOwn = rows.state.registerMainActionListener(own);
    doubleClick(rows.state);
    expect([own, heard].map((one) => one.mock.calls.length)).toEqual([1, 2]);
    stopOwn();
    stop();
    doubleClick(rows.state);
    await flushPromises();
    expect(rows.action).toHaveBeenCalledWith("ship", { id: 7 }, undefined);
  });

  it("have the `rowActions` of the table around them: what it leaves out does not run", async () => {
    const { host, rows } = await both();
    const leaveOut: RowActionsConfig = { exclude: ["ship"] };
    host.state.rowActions.value = leaveOut;
    doubleClick(rows.state);
    await flushPromises();
    expect(rows.action).not.toHaveBeenCalled();
    host.state.rowActions.value = undefined;
    doubleClick(rows.state);
    await flushPromises();
    expect(rows.action).toHaveBeenCalledTimes(1);
  });

  it("tell both of an action, and both load again", async () => {
    const outer = { onResolved: vi.fn() };
    const inner = { onResolved: vi.fn() };
    const { host, rows, asked } = await both({ outer, inner });
    expect(asked()).toEqual([1, 1]);
    const { all } = host.state.grouped.refreshes.value;
    await rows.state.actions.invoke(ship, { id: 7 });
    await flushPromises();
    for (const { onResolved } of [outer, inner]) {
      const result = expect.objectContaining({ ok: true, kind: "backend" });
      expect(onResolved.mock.calls).toEqual([[ship, [{ id: 7 }], result, undefined]]);
    }
    expect(asked()).toEqual([2, 2]);
    expect(host.state.grouped.refreshes.value.all).toBe(all + 1);
    // One that has failed has changed nothing.
    rows.action.mockRejectedValueOnce(new Error("no"));
    await rows.state.actions.invoke(ship, { id: 7 });
    await flushPromises();
    expect(outer.onResolved).toHaveBeenCalledTimes(2);
    expect(asked()).toEqual([2, 2]);
  });

  it("do not load again where the table around them does not", async () => {
    const { rows, asked } = await both({ outer: { refreshOnAction: () => false } });
    await rows.state.actions.invoke(ship, { id: 7 });
    await flushPromises();
    expect(asked()).toEqual([1, 1]);
  });

  it("open by the tap of a finger, once for two taps; other tables do not", async () => {
    const { host, rows } = await both();
    const heard = vi.fn();
    host.state.registerMainActionListener(heard);
    const click = (pointerType: string, detail = 1, type = "click") =>
      new PointerEvent(type, { pointerType, detail });
    const none = { select: "none", selectOn: "row" } as const;
    clickRow(rows.state, row, 0, none, click("mouse"));
    clickRow(host.state, row, 0, none, click("touch"));
    expect(heard).not.toHaveBeenCalled();
    clickRow(rows.state, row, 0, none, click("touch"));
    clickRow(rows.state, row, 0, none, click("touch", 2));
    doubleClickRow(rows.state, 0, click("touch", 2, "dblclick"));
    expect(heard).toHaveBeenCalledTimes(1);
    // Where rows are selected, a tap selects.
    clickRow(rows.state, row, 0, { select: "multi", selectOn: "row" }, click("touch"));
    expect(heard).toHaveBeenCalledTimes(1);
    expect(rows.state.selectedCount.value).toBe(1);
  });
});
