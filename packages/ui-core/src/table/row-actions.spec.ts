import type { TDbActionInfo } from "@atscript/db-client";
import { describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createRowActions } from "./row-actions";
import { mockColumn, mockTableDef, startTableState } from "../__tests__/table-helpers";

type Row = Record<string, unknown>;

const action = (name: string): TDbActionInfo => ({
  name,
  label: name,
  level: "row",
  processor: "backend",
  value: name,
});

function setup(actions: TDbActionInfo[], byDefault?: TDbActionInfo) {
  const def = mockTableDef([mockColumn("id")]);
  def.actions = { table: [], row: actions, rows: [], default: { row: byDefault } };
  const { state } = startTableState({ def });
  const row = shallowRef<Row | undefined>({ id: 1 });
  const pk = shallowRef<Row>();
  const explicit = shallowRef<TDbActionInfo[]>();
  const onRowChange = vi.fn();
  const unit = createRowActions(state, {
    row: () => row.value,
    pk: () => pk.value,
    actions: () => explicit.value,
    onRowChange,
  });
  return { state, row, pk, explicit, onRowChange, unit, view: unit.view };
}

describe("createRowActions", () => {
  it("shows an only action as a button, several in groups", () => {
    const [a, b] = [action("a"), action("b")];
    expect(setup([]).view.value.total).toBe(0);
    expect(setup([a]).view.value).toMatchObject({ total: 1, single: { name: "a" } });
    const { view } = setup([a, b], a);
    expect(view.value.single).toBeUndefined();
    expect(view.value.default?.name).toBe("a");
    expect(view.value.menuGroups.map((g) => g.map((x) => x.name))).toEqual([["a"], ["b"], [], []]);
  });

  it("takes the row's gate into account, but not for actions given explicitly", () => {
    const { row, explicit, view } = setup([action("a"), action("b")]);
    row.value = { id: 1, $actions: ["b"] };
    expect(view.value.single?.name).toBe("b");
    explicit.value = [action("a")];
    expect(view.value.single?.name).toBe("a");
  });

  it("runs an action on the given identifier, else on the row", () => {
    const { state, row, pk, unit } = setup([action("a")]);
    const trigger = vi.spyOn(state.actions, "trigger").mockResolvedValue(undefined);
    void unit.trigger(action("a"));
    expect(trigger.mock.lastCall![1]).toMatchObject({ row: row.value, ids: undefined });
    pk.value = { id: 9 };
    void unit.trigger(action("a"));
    expect(trigger.mock.lastCall![1]).toMatchObject({ ids: [{ id: 9 }] });
  });

  it("reports another row, not the same one loaded again, and only while started", async () => {
    const { row, onRowChange, unit } = setup([action("a")]);
    const show = async (next: Row) => {
      row.value = next;
      await nextTick();
      return onRowChange.mock.calls.length;
    };
    const stop = unit.start();
    expect(await show({ id: 1, name: "new" })).toBe(0);
    expect(await show({ id: 2 })).toBe(1);
    stop();
    expect(await show({ id: 3 })).toBe(1);
    unit.start();
    expect(await show({ id: 4 })).toBe(3);
  });
});
