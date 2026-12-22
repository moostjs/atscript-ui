import { getUiTexts } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { createConditionKeys, createFilterDialog, tabOfKey } from "./filter-dialog";
import { createFilterBar } from "./filter-bar";
import { createFilterValueHelp, createValueHelpToolbar, openValueHelp } from "./filter-value-help";
import {
  flushPromises,
  kbd,
  mockColumn,
  mockTableDef,
  startTableState,
  startTableStateDeferred,
} from "../__tests__/table-helpers";

const eq = (...values: string[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const contains = (value: string): FilterCondition => ({ type: "contains", value: [value] });

const name = mockColumn("name");
const status = mockColumn("status", {
  type: "enum",
  options: [
    { key: "a", label: "Active" },
    { key: "b", label: "Blocked" },
  ],
});

describe("createFilterDialog", () => {
  function setup() {
    const { state } = startTableState({ columns: [name, status] });
    const dialog = createFilterDialog(state);
    const edit = async (column = status) => {
      state.openFilterDialog(column);
      await nextTick();
    };
    return { state, dialog, edit };
  }

  it("starts each opening on the values tab of a column with a picker", async () => {
    const { dialog, edit } = setup();
    const stop = dialog.start();
    await edit(name);
    expect([dialog.hasPicker.value, dialog.activeTab.value]).toEqual([false, "conditions"]);
    await edit(status);
    expect([dialog.hasPicker.value, dialog.activeTab.value]).toEqual([true, "value-help"]);
    dialog.activeTab.value = "conditions";
    stop();
    dialog.start();
    expect(dialog.activeTab.value).toBe("conditions");
  });

  it("shows the draft as chips, which remove its conditions; apply writes it", async () => {
    const { state, dialog, edit } = setup();
    state.setFieldFilter("status", [...eq("a", "b"), contains("x")]);
    dialog.start();
    await edit();
    expect(dialog.chips.value).toHaveLength(3);
    dialog.chips.value[2]!.remove();
    dialog.chips.value[0]!.remove();
    expect(state.filters.value.status).toHaveLength(3);
    dialog.apply();
    expect(state.filters.value.status).toEqual(eq("b"));
    expect(state.filterDialogColumn.value).toBeNull();
  });

  it("cancel leaves the filter alone", async () => {
    const { state, dialog, edit } = setup();
    dialog.start();
    await edit();
    dialog.filter.picked.value = eq("a");
    dialog.cancel();
    expect(state.filters.value.status).toBeUndefined();
    await nextTick();
    await edit();
    expect(dialog.chips.value).toEqual([]);
  });

  it("shows ten chips and counts the rest", async () => {
    const { dialog, edit } = setup();
    dialog.start();
    await edit();
    dialog.filter.picked.value = eq(...Array.from({ length: 12 }, (_, i) => `v${i}`));
    expect(dialog.visibleChips.value).toHaveLength(10);
    expect(dialog.hiddenChipCount.value).toBe(2);
  });

  it("a condition keeps its key when one above it is removed", async () => {
    const { dialog, edit } = setup();
    dialog.start();
    await edit(name);
    const { filter } = dialog;
    filter.addCondition();
    filter.addCondition();
    const { keyOf, remove } = createConditionKeys(filter);
    const keys = [0, 1, 2].map(keyOf);
    remove(1);
    expect(filter.conditions.value).toHaveLength(2);
    expect([0, 1].map(keyOf)).toEqual([keys[0], keys[2]]);
  });
});

it("cmd or ctrl and a digit ask for a tab that can be shown", () => {
  const tabs = ["one", "two"] as const;
  const ask = (init: KeyboardEventInit & { key: string }, no?: string) =>
    tabOfKey(kbd(init), tabs, (tab) => tab !== no);
  expect(ask({ key: "2", metaKey: true })).toBe("two");
  expect(ask({ key: "1", ctrlKey: true })).toBe("one");
  expect(ask({ key: "1" })).toBeUndefined();
  expect(ask({ key: "3", metaKey: true })).toBeUndefined();
  expect(ask({ key: "a", metaKey: true })).toBeUndefined();
  expect(ask({ key: "2", metaKey: true }, "two")).toBeUndefined();
});

describe("createFilterValueHelp", () => {
  it("lists the options and keeps the picked values the same both ways while started", async () => {
    const { state } = startTableState({ columns: [status] });
    const picked = ref(eq("a"));
    const values = createFilterValueHelp(status, picked, state, { texts: getUiTexts() });
    expect(values.selection.value).toEqual(["a"]);
    expect(values.table!.state.tableDef.value).toBeNull();
    const stop = values.start();
    await flushPromises();
    expect(values.table!.state.results.value.map((row) => row.__value)).toEqual(["a", "b"]);
    values.selection.value = ["a", "b"];
    await nextTick();
    expect(picked.value).toEqual(eq("a", "b"));
    picked.value = [];
    await nextTick();
    expect(values.selection.value).toEqual([]);
    stop();
    values.selection.value = ["b"];
    await nextTick();
    expect(picked.value).toEqual([]);
    values.start();
    expect(picked.value).toEqual(eq("b"));
  });

  it("leaves a dictionary to its own table", () => {
    const owner = mockColumn("owner", { valueHelpInfo: { url: "/o", targetField: "id" } });
    const { state } = startTableState({ columns: [owner] });
    const values = createFilterValueHelp(owner, ref([]), state, { texts: getUiTexts() });
    expect([values.info?.url, values.table]).toEqual(["/o", undefined]);
  });
});

describe("the table of a dictionary", () => {
  it("opens with a filter input per column, the search, and one request", async () => {
    const def = { ...mockTableDef([name, mockColumn("n", { filterable: false })]) };
    def.searchable = true;
    const { state, pagesFn } = startTableState({ def });
    const columns = { value: def.columns } as never;
    const open = vi.fn(async () => ({}) as never);
    await openValueHelp({ state, columns, open }, "ann");
    await flushPromises();
    expect(state.filterFields.value).toEqual(["name"]);
    expect(state.searchTerm.value).toBe("ann");
    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  it("asks nothing when the dictionary cannot be read", async () => {
    const { state, pagesFn } = startTableState();
    await openValueHelp({ state, columns: { value: [] } as never, open: async () => null });
    await flushPromises();
    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("shows the filters at first only without a search, and what the user chose after that", async () => {
    const { state, init } = startTableStateDeferred({ queryOnMount: false });
    const toolbar = createValueHelpToolbar(state);
    const stop = toolbar.start();
    expect(toolbar.showFilters.value).toBe(true);
    init({ ...mockTableDef([name]), searchable: true });
    await nextTick();
    expect(toolbar.showFilters.value).toBe(false);
    toolbar.showFilters.value = true;
    stop();
    toolbar.start();
    expect(toolbar.showFilters.value).toBe(true);
  });
});

it("the filter bar shows as many fields as fit and counts the active ones among the rest", () => {
  const { state } = startTableState({ columns: [name, status, mockColumn("z")] });
  state.filterFields.value = ["z", "gone", "name", "status"];
  const max = ref<number | undefined>(undefined);
  const bar = createFilterBar(state, { fields: () => undefined, maxVisible: () => max.value });
  const paths = () => [bar.visible, bar.overflow].map((c) => c.value.map((col) => col.path));
  expect(paths()).toEqual([["z", "name", "status"], []]);
  max.value = 1;
  expect(paths()).toEqual([["z"], ["name", "status"]]);
  state.setFieldFilter("status", eq("a"));
  state.setFieldFilter("z", eq("1"));
  expect(bar.activeOverflowCount.value).toBe(1);
  max.value = -1;
  expect(paths()[0]).toEqual([]);
});
