import { getUiTexts, resetMetaCache, type ColumnDef } from "@atscript/ui";
import type { Client } from "@atscript/db-client";
import type { FilterCondition } from "@atscript/ui-table";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { createFilterField } from "./filter-field";
import {
  createMockClient,
  createMockMeta,
  flushPromises,
  formatColumn,
  mockColumn,
  startTableState,
} from "../__tests__/table-helpers";

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const contains = (value: string): FilterCondition => ({ type: "contains", value: [value] });

const stops: (() => void)[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  resetMetaCache();
  vi.useRealTimers();
});

function setup(column: ColumnDef, client?: Client) {
  const { state } = startTableState({
    columns: [column],
    clientFactory: client && (() => client),
  });
  const field = createFilterField(() => column, state, { texts: getUiTexts() });
  const start = () => {
    const stop = field.start();
    stops.push(stop);
    return stop;
  };
  const filter = () => state.filters.value[column.path];
  const settle = async () => {
    await nextTick();
    await flushPromises();
    await flushPromises();
  };
  return { state, field, start, filter, settle };
}

const status = mockColumn("status", {
  type: "enum",
  options: [
    { key: "a", label: "Active" },
    { key: "b", label: "Blocked" },
  ],
});
const city = mockColumn("city", { valueKind: "string", distinct: { url: "/c", field: "city" } });
const owner = mockColumn("owner", { valueHelpInfo: { url: "/owners", targetField: "id" } });

describe("a field without a picker", () => {
  it("turns typed text into conditions, shown as chips", () => {
    const { field, filter } = setup(mockColumn("name"));
    expect(field.hasPicker).toBe(false);
    field.setSearch("abc");
    expect(field.commitTyped()).toBe(true);
    expect(field.search.value).toBe("");
    field.setSearch("def");
    field.commitTyped();
    expect(filter()).toHaveLength(2);
    expect(field.chips.value.map((chip) => chip.condition.value[0])).toEqual(["abc", "def"]);
    expect(field.commitTyped()).toBe(false);
  });

  it("a text that is no value of the column's format stays in the input", () => {
    const { field, filter } = setup({ ...formatColumn("id"), filterOps: ["$eq", "$ne"] });
    for (const text of ["Ann", "!=5a1a"]) {
      field.setSearch(text);
      expect(field.commitTyped()).toBe(false);
      expect([field.search.value, filter()]).toEqual([text, undefined]);
    }
    const id = "5a1ad000-0000-4000-8000-000000000001";
    field.setSearch(id);
    expect(field.commitTyped()).toBe(true);
    expect(filter()).toEqual(eq(id));
  });

  it("removes a chip, the last one or all by Backspace in the empty input, or all", () => {
    const { state, field, filter } = setup(mockColumn("name"));
    state.setFieldFilter("name", [contains("1"), contains("2"), contains("3")]);
    field.removeChip(field.chips.value[0]!);
    expect(filter()).toEqual([contains("2"), contains("3")]);
    field.setSearch("x");
    field.removeLast();
    expect(filter()).toHaveLength(2);
    field.setSearch("");
    field.removeLast();
    expect(filter()).toEqual([contains("2")]);
    field.removeLast();
    expect(filter()).toBeUndefined();
    state.setFieldFilter("name", [contains("1"), contains("2")]);
    // As `@keydown.backspace="field.removeLast"` calls it.
    field.removeLast(new KeyboardEvent("keydown") as never);
    expect(filter()).toEqual([contains("1")]);
    state.setFieldFilter("name", [contains("1"), contains("2")]);
    field.removeLast(true);
    expect(filter()).toBeUndefined();
    state.setFieldFilter("name", [contains("1")]);
    field.clear();
    expect(filter()).toBeUndefined();
  });
});

describe("a field that picks from options", () => {
  it("lists them and searches in them", () => {
    const { field } = setup(status);
    expect([field.hasPicker, field.serverSearch]).toEqual([true, false]);
    expect(field.rows.value.map(field.rowValueFn)).toEqual(["a", "b"]);
    expect([field.count.value, field.countLabel.value]).toEqual([2, "2"]);
    field.setSearch("BLO");
    expect(field.matching(field.rows.value)).toEqual([field.rows.value[1]]);
    // Accents do not matter.
    field.setSearch("actíve");
    expect(field.matching(field.rows.value)).toEqual([field.rows.value[0]]);
    field.setSearch("zzz");
    expect(field.noMatches.value).toBe(false);
    field.openPicker();
    expect(field.noMatches.value).toBe(true);
  });

  it("keeps the picked values and the filter the same, other conditions stay", async () => {
    const { state, field, start, filter } = setup(status);
    const other = contains("x");
    state.setFieldFilter("status", [other]);
    const stop = start();
    field.selected.value = ["a"];
    await nextTick();
    expect(filter()).toEqual([...eq("a"), other]);
    state.setFieldFilter("status", eq("b"));
    await nextTick();
    expect(field.selected.value).toEqual(["b"]);
    stop();
    field.selected.value = ["a", "b"];
    await nextTick();
    expect(filter()).toEqual(eq("b"));
    start();
    expect(filter()).toEqual(eq("a", "b"));
  });

  it("keeps a pick made along with a change of another field's filter", async () => {
    const { state, field, start, filter } = setup(status);
    start();
    state.setFieldFilter("other", [contains("x")]);
    field.selected.value = ["a"];
    await nextTick();
    expect(field.selected.value).toEqual(["a"]);
    expect(filter()).toEqual(eq("a"));
  });

  it("a pick empties the text and leaves the list, which starts anew when it opens again", async () => {
    const { state, field, start } = setup(status);
    start();
    const listed = () => field.matching(field.rows.value).map(field.rowValueFn);
    field.openPicker();
    field.setSearch("blo");
    field.selected.value = ["b"];
    await nextTick();
    expect([field.search.value, listed()]).toEqual(["", ["b"]]);
    state.setFieldFilter("status", []);
    await nextTick();
    expect(listed()).toEqual(["b"]);
    field.open.value = false;
    field.openPicker();
    expect(listed()).toEqual(["a", "b"]);
  });

  it("typing a value that is picked adds no second chip", () => {
    const { state, field, filter } = setup(status);
    state.setFieldFilter("status", eq("a"));
    field.setSearch("a");
    field.commitTyped();
    expect(filter()).toHaveLength(1);
  });

  it("opens the dialog instead of the dropdown", () => {
    const { state, field } = setup(status);
    field.openPicker();
    field.openDialog();
    expect(field.open.value).toBe(false);
    expect(state.filterDialogColumn.value?.path).toBe("status");
  });
});

describe("a field that picks from distinct values", () => {
  function distinctClient() {
    const answers: ((names: string[]) => void)[] = [];
    const aggregate = vi.fn(
      () =>
        new Promise((resolve) => {
          answers.push((names) => resolve(names.map((name) => ({ city: name }))));
        }),
    );
    const client = { ...createMockClient({ meta: createMockMeta(["city"]) }).client, aggregate };
    return { client: client as unknown as Client, aggregate, answers };
  }

  it("asks when it opens, and once after the typing stops", async () => {
    const { client, aggregate, answers } = distinctClient();
    const { field, start, settle } = setup(city, client);
    start();
    await settle();
    expect(aggregate).not.toHaveBeenCalled();
    field.openPicker();
    await settle();
    answers[0]!(["Berlin", "Bonn"]);
    await settle();
    expect(field.rows.value.map(field.rowValueFn)).toEqual(["Berlin", "Bonn"]);
    for (const text of ["m", "mu", "mun"]) field.setSearch(text);
    await settle();
    expect(aggregate).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    await settle();
    expect(aggregate).toHaveBeenCalledTimes(2);
  });

  it("drops an answer that comes after a newer one", async () => {
    const { client, answers } = distinctClient();
    const { field, start, settle } = setup(city, client);
    start();
    field.setSearch("a");
    vi.advanceTimersByTime(500);
    await settle();
    field.setSearch("ab");
    vi.advanceTimersByTime(500);
    await settle();
    answers[1]!(["new"]);
    await settle();
    answers[0]!(["late"]);
    await settle();
    expect(field.rows.value.map(field.rowValueFn)).toEqual(["new"]);
  });

  it("asks nothing for a pick, but at the next opening, and after a typed condition", async () => {
    const { state, field, start, settle } = setup(city);
    const asked: string[] = [];
    state.valuePickers.distinctPager = () => async (text) => {
      asked.push(text);
      return { data: [], count: 0, page: 1, itemsPerPage: 100, pages: 1 };
    };
    const later = async () => {
      await settle();
      vi.advanceTimersByTime(1000);
      await settle();
      return asked.splice(0);
    };
    start();
    field.openPicker();
    field.setSearch("b");
    expect(await later()).toEqual(["b", "b"]);
    field.selected.value = ["Bonn"];
    expect(await later()).toEqual([]);
    field.open.value = false;
    expect(await later()).toEqual([]);
    field.openPicker();
    expect(await later()).toEqual([""]);
    field.setSearch("!=Bonn");
    field.commitTyped();
    expect(await later()).toEqual([""]);
    // A pick made before the search has gone out.
    field.setSearch("a");
    field.selected.value = ["Aachen"];
    expect(await later()).toEqual(["a"]);
  });

  it("a stop drops a search that still waits", async () => {
    const { client, aggregate } = distinctClient();
    const { field, start, settle } = setup(city, client);
    const stop = start();
    field.setSearch("a");
    stop();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(aggregate).not.toHaveBeenCalled();
  });
});

describe("a field that picks from a dictionary", () => {
  it("asks nothing before its start, and for its rows once, at the first opening", async () => {
    const { client, pagesFn } = createMockClient({
      meta: createMockMeta(["id", "name"]),
      data: [{ id: "1", name: "Ann" }],
    });
    const meta = vi.spyOn(client, "meta");
    const { field, start, settle } = setup(owner, client);
    await settle();
    expect(meta).not.toHaveBeenCalled();
    start()();
    start();
    await settle();
    expect(meta).toHaveBeenCalledTimes(1);
    expect(pagesFn).not.toHaveBeenCalled();
    for (const open of [true, false, true]) {
      field.open.value = open;
      await settle();
    }
    expect(pagesFn).toHaveBeenCalledTimes(1);
    expect(field.rows.value.map(field.rowValueFn)).toEqual(["1"]);
    expect(field.loadingMetadata.value).toBe(false);
  });

  // WHY: Enter before the list had answered sent the typed name as the key, and the server's 400
  // took the place of the table.
  it("a typed text that is no key of a numeric reference stays in the input", () => {
    const { field, filter } = setup({ ...owner, type: "ref", valueKind: "integer" });
    field.setSearch("Ann");
    expect(field.commitTyped()).toBe(false);
    expect([field.search.value, filter()]).toEqual(["Ann", undefined]);
    field.setSearch("7");
    expect(field.commitTyped()).toBe(true);
    expect(filter()).toEqual(eq(7));
  });
});
