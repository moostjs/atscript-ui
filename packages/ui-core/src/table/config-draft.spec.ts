import type { SortControl } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { configDescription, createConfigDraft, createSorterList } from "./config-draft";
import { mockColumn, startTableState } from "../__tests__/table-helpers";

const asc = (field: string): SortControl => ({ field, direction: "asc" });
const desc = (field: string): SortControl => ({ field, direction: "desc" });

function setup() {
  const { state } = startTableState({
    columns: [mockColumn("a"), mockColumn("b", { filterable: false }), mockColumn("c")],
  });
  const draft = createConfigDraft(state);
  const open = async () => {
    state.configDialogOpen.value = true;
    await nextTick();
  };
  return { state, draft, open };
}

it("a dialog without the tab of the columns does not speak of them", () => {
  expect(configDescription(["columns", "filters", "sorters"])).toBe(
    "UI_TABLE_SETTINGS_DESCRIPTION",
  );
  expect(configDescription(["groups", "filters"])).toBe("UI_TABLE_SETTINGS_TOTALS_DESCRIPTION");
});

describe("createConfigDraft", () => {
  it("copies the table's settings at each opening while started", async () => {
    const { state, draft, open } = setup();
    state.sorters.value = [asc("a")];
    await open();
    expect(draft.columns.value).toEqual([]);
    const stop = draft.start();
    expect([draft.columns.value, draft.sorters.value]).toEqual([["a", "b", "c"], [asc("a")]]);
    draft.columns.value = ["b"];
    stop();
    draft.start();
    expect(draft.columns.value).toEqual(["b"]);
    draft.cancel();
    await nextTick();
    await open();
    expect(draft.columns.value).toEqual(["a", "b", "c"]);
  });

  it("has the copies at once when it is made for an open dialog", () => {
    const { state } = setup();
    state.sorters.value = [desc("c")];
    state.configDialogOpen.value = true;
    const draft = createConfigDraft(state);
    expect([draft.columns.value, draft.sorters.value]).toEqual([["a", "b", "c"], [desc("c")]]);
  });

  it("apply writes only what changed; cancel writes nothing", async () => {
    const { state, draft, open } = setup();
    draft.start();
    await open();
    const { columnNames, filterFields, sorters } = state;
    const before = [columnNames.value, filterFields.value, sorters.value];
    draft.filters.value = ["c"];
    draft.columns.value = ["a", "b", "c"];
    expect(filterFields.value).toBe(before[1]);
    draft.apply();
    expect(filterFields.value).toEqual(["c"]);
    expect([columnNames.value, sorters.value]).toEqual([before[0], before[2]]);
    expect(columnNames.value).toBe(before[0]);
    expect(state.configDialogOpen.value).toBe(false);
    await open();
    draft.columns.value = [];
    draft.cancel();
    expect(columnNames.value).toBe(before[0]);
  });

  it("counts what the active tab offers", async () => {
    const { state, draft, open } = setup();
    draft.start();
    await open();
    const summary = (tab: "columns" | "filters" | "sorters") => {
      state.configTab.value = tab;
      const { count, total } = draft.summary.value!;
      return [count, total];
    };
    expect(summary("columns")).toEqual([3, 3]);
    expect(summary("filters")).toEqual([0, 2]);
    expect(summary("sorters")).toEqual([0, 3]);
  });
});

describe("createSorterList", () => {
  it("shows the app's sorters first and locked, and never writes them", () => {
    const model = ref([asc("b"), desc("c")]);
    const list = createSorterList({ model, forceSorters: () => [desc("a")] });
    expect(list.selected.value).toEqual(["a", "b", "c"]);
    expect([list.forced.value, list.isForced("a")]).toEqual([["a"], true]);
    list.setDirection("a", "asc");
    expect(list.directionOf("a")).toBe("desc");
    list.setDirection("b", "desc");
    expect(model.value).toEqual([desc("b"), desc("c")]);
    list.setSelected(["c", "a", "d"]);
    expect(model.value).toEqual([desc("c"), asc("d")]);
    expect([list.priorityOf("c"), list.priorityOf("b")]).toEqual([1, null]);
  });

  it("follows its model when that is written from elsewhere", () => {
    const model = ref([asc("b"), desc("c")]);
    const list = createSorterList({ model, forceSorters: () => [desc("a")] });
    list.setSelected(["c", "a", "b"]);
    expect(list.selected.value).toEqual(["c", "a", "b"]);
    model.value = [];
    expect(list.selected.value).toEqual(["a"]);
    expect(list.priorityOf("c")).toBeNull();
    // Nothing of before is written back, and a field chosen again keeps its direction.
    list.setSelected(["a", "c"]);
    expect(model.value).toEqual([desc("c")]);
    model.value = [desc("d"), asc("c")];
    expect(list.selected.value).toEqual(["a", "d", "c"]);
    expect([list.directionOf("d"), list.directionOf("c")]).toEqual(["desc", "asc"]);
  });

  it("writes its model when `selected` is written", () => {
    const model = ref([asc("b"), desc("c")]);
    const { selected } = createSorterList({ model, forceSorters: () => [desc("a")] });
    selected.value = ["c", "a", "d"];
    expect(selected.value).toEqual(["c", "a", "d"]);
    expect(model.value).toEqual([desc("c"), asc("d")]);
  });

  it("does not write a direction that is set already", () => {
    const model = ref([asc("b")]);
    const before = model.value;
    createSorterList({ model, forceSorters: () => undefined }).setDirection("b", "asc");
    expect(model.value).toBe(before);
  });
});
