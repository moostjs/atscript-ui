import type { ColumnDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createTableFilter } from "./table-filter";
import { flushPromises, mockColumn, startTableState } from "../__tests__/table-helpers";

const eq = (value: string) => [{ type: "eq" as const, value: [value] }];

describe("createTableFilter", () => {
  const a = mockColumn("a");
  const b = mockColumn("b");

  function setup() {
    const { state } = startTableState({ columns: [a, b] });
    state.filters.value = { a: eq("1"), b: eq("2") };
    const column = shallowRef<ColumnDef>(a);
    const { filter, start } = createTableFilter(column, state);
    return { state, column, filter, start };
  }

  it("edits a draft and applies it to its column", () => {
    const { state, filter, start } = setup();
    start();
    filter.updateCondition(0, { value: ["9"] });
    expect(state.filters.value.a).toEqual(eq("1"));
    filter.apply();
    expect(state.filters.value).toEqual({ a: eq("9"), b: eq("2") });
  });

  it("follows the column while started, and keeps its edits over a stop and a start", async () => {
    const { column, filter, start } = setup();
    const stop = start();
    filter.updateCondition(0, { value: ["9"] });
    stop();
    start();
    await flushPromises();
    expect(filter.conditions.value).toEqual(eq("9"));
    column.value = b;
    await nextTick();
    expect(filter.conditions.value).toEqual(eq("2"));
  });

  it("takes a column changed before the start or while stopped", () => {
    const { column, filter, start } = setup();
    column.value = b;
    const stop = start();
    expect(filter.conditions.value).toEqual(eq("2"));
    stop();
    column.value = a;
    start();
    expect(filter.conditions.value).toEqual(eq("1"));
  });
});
