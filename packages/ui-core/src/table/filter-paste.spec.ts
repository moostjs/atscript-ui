import { getUiTexts, resetMetaCache, type ColumnDef } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { createFilterDialog, CONDITION_ROWS, MORE_ROWS } from "./filter-dialog";
import { createFilterField } from "./filter-field";
import { createFilterValueHelp } from "./filter-value-help";
import {
  createMockMeta,
  flushPromises,
  formatColumn,
  kbd,
  mockColumn,
  mockTableDef,
  startTableState,
  stubClient,
  type TableStateOptions,
} from "../__tests__/table-helpers";

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const range = (count: number, from = 1) => Array.from({ length: count }, (_, i) => from + i);

const uuids = (count: number, group: number) =>
  range(count).map((i) => `5a1ad${group}00-0000-4000-8000-${String(i).padStart(12, "0")}`);

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  resetMetaCache();
});

const name = mockColumn("name", { valueKind: "string" });
const year = mockColumn("year", { type: "number", valueKind: "integer" });
const status = mockColumn("status", {
  type: "enum",
  options: [
    { key: "a", label: "Active" },
    { key: "b", label: "Blocked" },
  ],
});
const owner = mockColumn("owner", {
  type: "ref",
  valueKind: "string",
  valueHelpInfo: { url: "/owners", targetField: "id" },
});

function setup(column: ColumnDef, options: TableStateOptions = {}) {
  const started = startTableState({ columns: [column, mockColumn("other")], ...options });
  const { state } = started;
  const field = createFilterField(() => column, state, { texts: getUiTexts() });
  stops.push(field.start());
  const filter = () => state.filters.value[column.path];
  const message = () => field.pasteResult.value?.message;
  return { ...started, field, filter, message };
}

/** The dictionary of `owner`, with codes `C1`, `C2`, … up to `count`. */
function owners(count: number, fails = false) {
  const query = vi.fn(async (request: { filter: unknown }) => {
    if (fails) throw Object.assign(new Error("403"), { status: 403 });
    const text = JSON.stringify(request.filter);
    return range(count)
      .map((i) => ({ id: `C${i}`, name: `Owner ${i}` }))
      .filter((row) => text.includes(`"${row.id}"`));
  });
  const client = stubClient({
    query,
    meta: async () => createMockMeta(["id", "name"]),
  } as never);
  return { query, clientFactory: () => client };
}
const settle = async () => {
  for (let i = 0; i < 6; i++) await flushPromises();
};

describe("a paste into a filter field", () => {
  it.each([
    ["a row of cells, as a spreadsheet ends it", "A1\tB2\tC3\n"],
    ["a column of cells", "A1\r\nB2\r\nC3\r\n"],
    ["a block", "A1\tB2\nC3\t\n"],
    ["semicolons", "A1; B2; C3"],
  ])("adds each value of %s to a text column", (_, text) => {
    const { field, filter, message } = setup(name);
    expect(field.paste(text)).toBe(true);
    expect(filter()).toEqual(eq("A1", "B2", "C3"));
    expect(field.search.value).toBe("");
    expect(message()).toBe("3 values added");
  });

  it.each(["1\t2\t3\n", "1\n2\n3\n", "1, 2, 3", "1 2 3", "1;2;3"])(
    "adds each number of %j",
    (text) => {
      const { field, filter } = setup(year);
      expect(field.paste(text)).toBe(true);
      expect(filter()).toEqual(eq(1, 2, 3));
    },
  );

  it("leaves one value to the browser", () => {
    const { field, filter } = setup(name);
    for (const text of ["New York", "Smith, John", "A1\n", ""]) {
      expect(field.paste(text)).toBe(false);
    }
    expect([filter(), field.pasteResult.value]).toEqual([undefined, undefined]);
  });

  it("the table asks once for all of them", async () => {
    const { field, pagesFn } = setup(year, { queryOnMount: true });
    await settle();
    pagesFn.mockClear();
    field.paste("1, 2, 3");
    expect(pagesFn).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(pagesFn).toHaveBeenCalledTimes(1));
    expect(pagesFn.mock.calls[0]![0].filter).toEqual({ year: { $in: [1, 2, 3] } });
  });

  it("keeps the conditions there are, and counts what they have already", () => {
    const { state, field, filter, message } = setup(year);
    const over: FilterCondition = { type: "gt", value: [5] };
    state.setFieldFilter("year", [over, ...eq(1)]);
    field.paste("1, 2, 2, 3");
    expect(filter()).toEqual([over, ...eq(1, 2, 3)]);
    expect(message()).toBe("2 values added. 2 were there already");
  });

  it("leaves in the input what does not fit, for a correction", () => {
    const { field, filter, message } = setup(year);
    field.paste("1\n2x\n3\nabc\n");
    expect(filter()).toEqual(eq(1, 3));
    expect(field.search.value).toBe("2x; abc");
    expect(field.pasteResult.value).toMatchObject({
      added: 2,
      rest: ["2x", "abc"],
      refused: false,
    });
    expect(message()).toContain("2x, abc");
    field.setSearch("2; abc");
    expect(message()).toContain("2 values added");
    expect(field.commitTyped()).toBe(true);
    expect(filter()).toEqual(eq(1, 3, 2));
    expect(field.search.value).toBe("abc");
    expect(field.pasteResult.value).toMatchObject({ added: 3, rest: ["abc"] });
    // One value is enough now.
    field.setSearch("4");
    field.commitTyped();
    expect(filter()).toEqual(eq(1, 3, 2, 4));
    expect(field.search.value).toBe("");
    field.undoPaste();
    expect(filter()).toBeUndefined();
  });

  it("names the first of many parts that do not fit", () => {
    const { field, message } = setup(year);
    field.paste(
      range(40)
        .map((i) => `${i}\tName ${i}`)
        .join("\n"),
    );
    expect(field.pasteResult.value).toMatchObject({ added: 40 });
    expect(field.pasteResult.value!.rest).toHaveLength(40);
    expect(message()).toContain("Name 1, Name 2, Name 3, …");
    expect(message()!.length).toBeLessThan(120);
  });

  it("takes option labels and keys", () => {
    const { field, filter, message } = setup(status);
    field.paste("active, b, Gone");
    expect(filter()).toEqual(eq("a", "b"));
    expect(field.search.value).toBe("Gone");
    expect(message()).toContain("Gone");
  });

  it("the rest stays in the input when the picks follow the filter", async () => {
    const { field } = setup(status);
    field.paste("Active; Gone");
    await nextTick();
    expect(field.selected.value).toEqual(["a"]);
    expect(field.search.value).toBe("Gone");
  });

  it("ends the message when the filter is changed, or a new text typed", () => {
    const { state, field, message } = setup(year);
    field.paste("1, 2");
    state.setFieldFilter("year", eq(1));
    void nextTick();
    return nextTick().then(() => {
      expect(message()).toBeUndefined();
      field.paste("3, 4");
      field.setSearch("5");
      expect(message()).toBeUndefined();
    });
  });

  it("adds nothing to a column that takes no equals", () => {
    const { field, filter } = setup({ ...name, filterOps: ["$exists"] } as ColumnDef);
    expect(field.paste("a\nb")).toBe(false);
    expect(filter()).toBeUndefined();
  });
});

describe("the undo of a paste", () => {
  it("puts back the filter and the text as they were", () => {
    const { state, field, filter } = setup(year);
    state.setFieldFilter("year", eq(9));
    field.setSearch("7");
    field.paste("1, 2, x");
    expect(field.pasteResult.value).toMatchObject({ canUndo: true });
    expect(field.undoPaste()).toBe(true);
    expect([filter(), field.search.value, field.pasteResult.value]).toEqual([
      eq(9),
      "7",
      undefined,
    ]);
    expect(field.undoPaste()).toBe(false);
  });

  it("Ctrl+Z does it right after the paste, and is the input's own once something is typed", () => {
    const { field, filter } = setup(year);
    const press = (init: Partial<KeyboardEventInit>) => {
      const event = new KeyboardEvent("keydown", { key: "z", cancelable: true, ...init });
      return [field.onPasteKey(event), event.defaultPrevented];
    };
    expect(press({ ctrlKey: true })).toEqual([false, false]);
    field.paste("1, 2");
    expect(field.onPasteKey(kbd({ key: "z" }))).toBe(false);
    expect(press({ ctrlKey: true, shiftKey: true })).toEqual([false, false]);
    expect(press({ metaKey: true })).toEqual([true, true]);
    expect(filter()).toBeUndefined();
    field.paste("1, 2, x");
    field.setSearch("xy");
    expect(press({ ctrlKey: true })).toEqual([false, false]);
    expect(filter()).toEqual(eq(1, 2));
  });

  it("takes the text as one value instead, where it can be one", () => {
    const { field, filter } = setup(name);
    field.paste("a; b");
    expect(field.pasteResult.value).toMatchObject({ canUseAsOne: true });
    expect(field.pasteAsOne()).toBe(true);
    expect(filter()).toHaveLength(1);
    expect(filter()![0]!.value).toEqual(["a; b"]);
    const numbers = setup(year);
    numbers.field.paste("1, 2");
    expect(numbers.field.pasteResult.value).toMatchObject({ canUndo: true, canUseAsOne: false });
    expect(numbers.field.pasteAsOne()).toBe(false);
    field.paste("a\nb");
    expect(field.pasteResult.value).toMatchObject({ canUseAsOne: false });
  });
});

describe("a typed list", () => {
  it("is split by Enter where that did nothing", () => {
    const { field, filter } = setup(year);
    field.setSearch("1, 2, 3");
    expect(field.commitTyped()).toBe(true);
    expect(filter()).toEqual(eq(1, 2, 3));
    const text = setup(name);
    text.field.setSearch("a, b");
    text.field.commitTyped();
    expect(text.filter()).toHaveLength(1);
  });
});

describe("many values", () => {
  it("are one chip from the 11th on", () => {
    const { state, field, filter } = setup(year);
    const over: FilterCondition = { type: "gt", value: [500] };
    state.setFieldFilter("year", [over]);
    field.paste(range(10).join("\n"));
    expect(field.chips.value).toHaveLength(11);
    field.paste("11\n12");
    expect(field.chips.value.map((chip) => [chip.label, chip.count])).toEqual([
      [">500", undefined],
      ["12 values", 12],
    ]);
    field.removeLast();
    expect(filter()).toEqual([over]);
    field.paste(range(11).join("\n"));
    field.removeChip(field.chips.value[1]!);
    expect(filter()).toEqual([over]);
  });

  it("close the list also when none of them goes into the filter: it would cover the message", () => {
    for (const text of ["x\ny", range(5_001).join("\n")]) {
      const { field, filter, message } = setup(year, { preSorted: true });
      field.open.value = true;
      field.paste(text);
      expect([field.open.value, filter()]).toEqual([false, undefined]);
      expect(message()).toBeTruthy();
    }
  });

  it("are refused above 5,000, and stay in the input", () => {
    const { field, filter, message } = setup(year, { preSorted: true });
    field.paste(range(5_001).join("\n"));
    expect(filter()).toBeUndefined();
    expect(field.search.value.split("; ")).toHaveLength(5_001);
    expect(field.pasteResult.value).toMatchObject({ refused: true, added: 0, canUndo: false });
    expect(message()).toContain("5,001");
    // Fewer of them are taken.
    field.setSearch("1; 2");
    field.commitTyped();
    expect(filter()).toEqual(eq(1, 2));
    expect(field.pasteResult.value).toMatchObject({ added: 2, refused: false });
  });

  it("are refused when the request gets too long, together with the other filters", () => {
    const id = formatColumn("id");
    const { state, field, filter } = setup(id);
    field.paste(uuids(400, 1).join("\n"));
    expect(filter()).toBeUndefined();
    expect(field.pasteResult.value).toMatchObject({ refused: true });
    const long = "x".repeat(20_000);
    const words = setup(name).field;
    words.paste(`${long}\n${long}`);
    expect(words.pasteResult.value!.message).toBe("1 value is too long for one request.");
    field.setSearch("");
    field.paste(uuids(200, 1).join("\n"));
    expect(filter()).toHaveLength(200);
    state.setFieldFilter("id", []);
    state.setFieldFilter("other", eq(...uuids(200, 2)));
    field.paste(uuids(200, 1).join("\n"));
    expect(filter() ?? []).toEqual([]);
    expect(field.pasteResult.value).toMatchObject({ refused: true });
  });

  it("have no limit where the rows are the app's, or the app says so", () => {
    for (const options of [{ preSorted: true }, { maxQueryLength: Infinity }]) {
      const { field, filter } = setup(year, options);
      field.paste(range(5_000, 1_000_000).join("\n"));
      expect(filter()).toHaveLength(5_000);
    }
  });

  it("have the limits of the server where it reads by POST, and the app says nothing", () => {
    const id = formatColumn("id");
    const def = { ...mockTableDef([id]), readsByPost: true as const };
    const pasted = (column: ColumnDef, text: string, options: TableStateOptions) => {
      const { field, filter } = setup(column, { ...options, columns: [column] });
      field.paste(text);
      return filter()?.length;
    };
    const many = uuids(5_000, 1).join("\n");
    expect(pasted(id, many, { def })).toBe(5_000);
    // Of these nobody knows how they send it.
    expect(pasted(id, many, { def, maxQueryLength: 13_000 })).toBeUndefined();
    const queryFn = vi.fn<() => Promise<never>>();
    expect(pasted(id, many, { def, queryFn })).toBeUndefined();

    // Each day is a condition, and one more is there.
    const at = mockColumn("at", { type: "datetime", valueKind: "timestamp" });
    const days = range(5_000)
      .map((i) => new Date(Date.UTC(2000, 0, i)).toISOString().slice(0, 10))
      .join("\n");
    const ofDays = { def: { ...mockTableDef([at]), readsByPost: true as const } };
    expect(pasted(at, days, ofDays)).toBe(5_000);
    const forceFilters = { other: 1 };
    expect(pasted(at, days, { ...ofDays, forceFilters })).toBeUndefined();
  });

  it("stay separate equals for a server without `$in`", async () => {
    const { field, pagesFn } = setup({ ...year, filterOps: ["$eq", "$gt"] } as ColumnDef, {
      queryOnMount: true,
    });
    await settle();
    pagesFn.mockClear();
    field.paste("1, 2");
    await vi.waitFor(() => expect(pagesFn).toHaveBeenCalled());
    expect(pagesFn.mock.calls[0]![0].filter).toEqual({ $or: [{ year: 1 }, { year: 2 }] });
  });

  it("a server that finds the address too long says so in words", async () => {
    const { state } = setup(year, {
      queryOnMount: true,
      pages: vi.fn(async () => {
        throw Object.assign(new Error("Request Header Fields Too Large"), { status: 431 });
      }),
    });
    await vi.waitFor(() => expect(state.queryError.value).toBeTruthy());
    expect(state.queryError.value!.message).toBe(getUiTexts().t("UI_TABLE_QUERY_TOO_LONG"));
  });
});

describe("a paste into a reference", () => {
  it("adds the codes that its dictionary has, and names the others", async () => {
    const { query, clientFactory } = owners(60);
    const { field, filter, message } = setup(owner, { clientFactory });
    expect(field.paste([...range(60).map((i) => `C${i}`), "X1"].join("\n"))).toBe(true);
    expect(field.pasteResult.value?.message).toBe(getUiTexts().t("UI_FILTER_PASTE_CHECKING"));
    expect(filter()).toBeUndefined();
    await settle();
    expect(query).toHaveBeenCalledTimes(2);
    expect(filter()).toHaveLength(60);
    expect(field.search.value).toBe("X1");
    expect(message()).toContain("60 values added");
    expect(message()).toContain("X1");
  });

  it("words that are no codes are searched for", async () => {
    const { clientFactory } = owners(3);
    const { field, filter } = setup(owner, { clientFactory });
    field.paste("New York");
    await settle();
    expect([field.search.value, filter(), field.pasteResult.value]).toEqual([
      "New York",
      undefined,
      undefined,
    ]);
  });

  it("what is typed meanwhile wins", async () => {
    const { clientFactory } = owners(3);
    const { field, filter } = setup(owner, { clientFactory });
    field.paste("C1, C2");
    field.setSearch("ann");
    await settle();
    expect([field.search.value, filter()]).toEqual(["ann", undefined]);
  });

  it("more than 500 codes are added unchecked", async () => {
    const { query, clientFactory } = owners(3);
    const many = setup(owner, { clientFactory });
    many.field.paste(
      range(501)
        .map((i) => `C${i}`)
        .join("\n"),
    );
    await settle();
    expect(query).not.toHaveBeenCalled();
    expect(many.filter()).toHaveLength(501);
    expect(many.message()).toContain(getUiTexts().t("UI_FILTER_PASTE_UNCHECKED"));
  });

  it("so are those of a dictionary that cannot be read", async () => {
    const closed = setup(owner, { clientFactory: owners(3, true).clientFactory });
    closed.field.paste("C1\nC9");
    await settle();
    expect(closed.filter()).toEqual(eq("C1", "C9"));
    expect(closed.message()).toContain(getUiTexts().t("UI_FILTER_PASTE_UNCHECKED"));
  });
});

async function setupDialog(column: ColumnDef, conditions: FilterCondition[] = []) {
  const { state } = startTableState({ columns: [column] });
  if (conditions.length > 0) state.setFieldFilter(column.path, conditions);
  const dialog = createFilterDialog(state);
  stops.push(dialog.start());
  state.openFilterDialog(column);
  await nextTick();
  return { state, dialog, filter: dialog.filter };
}

describe("a paste into the dialog", () => {
  it("adds a row for each value to an equals, in place of the row", async () => {
    const { state, dialog, filter } = await setupDialog(year, eq(7));
    expect(filter.paste(0, "1\t2\t3\n")).toBe(true);
    expect(filter.conditions.value).toEqual(eq(1, 2, 3));
    expect(filter.pasteNote.value).toBe("3 values added");
    expect(state.filters.value.year).toEqual(eq(7));
    dialog.apply();
    expect(state.filters.value.year).toEqual(eq(1, 2, 3));
  });

  it("all except these, in a not equals", async () => {
    const { state, dialog, filter } = await setupDialog(year, [{ type: "ne", value: [7] }]);
    filter.paste(0, "1, 2");
    dialog.apply();
    expect(state.filters.value.year).toEqual([
      { type: "ne", value: [1] },
      { type: "ne", value: [2] },
    ]);
  });

  it("other conditions take one value", async () => {
    const { filter } = await setupDialog(year, [{ type: "gt", value: [7] }]);
    expect(filter.paste(0, "1, 2")).toBe(false);
    expect(filter.conditions.value).toEqual([{ type: "gt", value: [7] }]);
  });

  it("shows more of many", async () => {
    const { dialog } = await setupDialog(year, eq(...range(150)));
    expect(CONDITION_ROWS).toBe(20);
    expect(dialog.visibleChips.value).toHaveLength(10);
    dialog.showMoreChips();
    expect(dialog.visibleChips.value).toHaveLength(10 + MORE_ROWS);
    expect(dialog.hiddenChipCount.value).toBe(40);
  });

  it("picks the values pasted into the search of the list", async () => {
    const { state } = startTableState({ columns: [status] });
    const picked = ref<FilterCondition[]>([]);
    const values = createFilterValueHelp(status, picked, state, { texts: getUiTexts() });
    stops.push(values.start());
    const setSearch = vi.fn();
    expect(values.paste("Active", setSearch)).toBe(false);
    expect(values.paste("Active\nb\nGone", setSearch)).toBe(true);
    await nextTick();
    expect(picked.value).toEqual(eq("a", "b"));
    expect(values.selection.value).toEqual(["a", "b"]);
    expect(setSearch).toHaveBeenCalledWith("");
    expect(values.pasteNote.value).toContain("Gone");
  });
});
