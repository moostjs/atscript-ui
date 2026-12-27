import { serializeMetaType } from "@atscript/db/meta";
import type { Client } from "@atscript/db-client";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createTableDef, getUiTexts, resetMetaCache } from "@atscript/ui";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { Delivery } from "../__tests__/fixtures/days.as";
import { createMockMeta, flushPromises, startTableState } from "../__tests__/table-helpers";
import { createFilterField } from "./filter-field";
import { createTableFilter } from "./table-filter";

// WHY: a service of SAP may take one value for a date and no range: every filter for a day sent one.

const stops: (() => void)[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.UTC(2026, 9, 5, 12));
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  resetMetaCache();
  vi.useRealTimers();
});

function setup(filterOps = ["$eq", "$in"]) {
  const single = { sortable: true, filterable: true, groupable: true, filterOps };
  const def = createTableDef({
    ...createMockMeta([]),
    type: serializeMetaType(Delivery as unknown as TAtscriptAnnotatedType),
    fields: { id: { sortable: true, filterable: true }, due: single, sentAt: single },
  });
  const aggregate = vi.fn(async () => [{ due: "2026-10-05" }, { due: "2026-10-07" }]);
  const onUrlQueryChange = vi.fn();
  const meta = async () => createMockMeta([]);
  const { state } = startTableState({
    columns: def.columns,
    def,
    timeZone: "Europe/Berlin",
    clientFactory: () => ({ meta, aggregate }) as unknown as Client,
    onUrlQueryChange,
  });
  const column = (path: string) => def.columns.find((c) => c.path === path)!;
  const field = createFilterField(() => column("due"), state, { texts: getUiTexts() });
  stops.push(field.start());
  const settle = async () => {
    await nextTick();
    await flushPromises();
    await flushPromises();
  };
  return { state, field, column, settle, onUrlQueryChange, sent: () => state.buildQuery().filter };
}

it("typed: a day is sent as it is, a month is refused and stays in the input", () => {
  const { state, field, sent } = setup();
  field.setSearch("2026-10");
  expect(field.commitTyped()).toBe(false);
  expect([field.search.value, state.filters.value.due]).toEqual(["2026-10", undefined]);
  field.setSearch("2026-10-05");
  expect(field.commitTyped()).toBe(true);
  expect(field.chips.value.map((chip) => chip.label)).toEqual(["on Oct 5, 2026"]);
  expect(sent()).toEqual({ due: "2026-10-05" });
});

it("picked: two days are two values", async () => {
  const { field, sent, settle } = setup();
  expect(field.hasPicker).toBe(true);
  field.openPicker();
  await settle();
  field.selected.value = field.rows.value.map(field.rowValueFn);
  await settle();
  expect(sent()).toEqual({ due: { $in: ["2026-10-05", "2026-10-07"] } });
});

it("pasted: many days are one list, a month among them stays in the input", () => {
  const { field, sent } = setup();
  field.paste("2026-10-05\n2026-10-07\n2026-10\n2026-10-05");
  expect(sent()).toEqual({ due: { $in: ["2026-10-05", "2026-10-07"] } });
  expect(field.search.value).toBe("2026-10");
  expect(field.pasteResult.value).toMatchObject({ added: 2, rest: ["2026-10"] });
});

it("pasted where the server takes no list either: each day by itself", () => {
  const { field, sent } = setup(["$eq"]);
  field.paste("2026-10-05 2026-10-07");
  expect(sent()).toEqual({ $or: [{ due: "2026-10-05" }, { due: "2026-10-07" }] });
});

it("in the dialog: on this day, and the quick filters of one day", () => {
  const { state, column, sent } = setup();
  const { filter } = createTableFilter(column("due"), state);
  expect(filter.availableConditions.value).toEqual(["eq"]);
  expect(filter.shortcuts.value.map(({ label }) => label)).toEqual(["Today", "Yesterday"]);
  filter.applyShortcut(filter.shortcuts.value[1]!);
  filter.apply();
  expect(sent()).toEqual({ due: "2026-10-04" });
});

it("in an address and a saved view: there and back, and still relative", async () => {
  const { state, sent, settle, onUrlQueryChange } = setup();
  state.setFieldFilter("due", [{ type: "eq", value: ["today"] }]);
  await settle();
  const address = onUrlQueryChange.mock.lastCall![0] as string;
  expect(address).toContain("due=today");
  state.setFieldFilter("due", []);
  await settle();
  expect(sent()).toBeUndefined();
  state.applyUrlQuery(address);
  await settle();
  expect(state.filters.value.due).toEqual([{ type: "eq", value: ["today"] }]);
  expect(sent()).toEqual({ due: "2026-10-05" });
  state.preset.apply({ filterOps: { due: [{ type: "eq", value: ["today-1"] }] } });
  expect(sent()).toEqual({ due: "2026-10-04" });
});

it("an instant has no condition there; one picked from its own values is sent as it is", () => {
  const { state, column, sent } = setup();
  const { filter } = createTableFilter(column("sentAt"), state);
  expect(filter.availableConditions.value).toEqual([]);
  expect(filter.shortcuts.value).toEqual([]);
  expect(filter.pickerMode.value).toBe("distinct");
  filter.picked.value = [{ type: "eq", value: ["2026-10-05T10:00:00Z"] }];
  filter.apply();
  expect(sent()).toEqual({ sentAt: "2026-10-05T10:00:00Z" });
});
