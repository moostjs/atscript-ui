import { resetMetaCache } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import { afterEach, expect, it } from "vitest";
import { nextTick } from "vue";
import { flushPromises, mockColumn, startTableState } from "../__tests__/table-helpers";
import { createFilterSummary } from "./filter-summary";

afterEach(() => resetMetaCache());

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const columns = [
  mockColumn("country", { label: "Country" }),
  mockColumn("status", {
    label: "Status",
    type: "enum",
    options: [
      { key: "a", label: "Active" },
      { key: "b", label: "Blocked" },
    ],
  }),
  mockColumn("revenue", { label: "Revenue", type: "number" }),
  mockColumn("soldAt", { label: "Sold at", type: "date", valueKind: "timestamp" }),
];
async function setup() {
  const { state } = startTableState({ columns });
  await nextTick();
  await flushPromises();
  const summary = createFilterSummary(state);
  /** `text` and the filters in words, as the line has them. */
  const line = () =>
    [summary.text.value, ...summary.items.value.map((i) => `${i.label} ${i.text}`.trim())].join(
      " · ",
    );
  return { state, summary, line };
}

it("counts fields in the order they were set, and says what each of them filters by", async () => {
  const { state, summary, line } = await setup();
  expect(line()).toBe("No filters");
  expect(summary.label.value).toBe("No filters");
  state.setFieldFilter("country", eq("DE"));
  expect(line()).toBe("1 filter · Country DE");
  state.setFieldFilter("status", eq("a", "b"));
  state.setFieldFilter("revenue", [{ type: "gt", value: [100] }]);
  expect(line()).toBe("3 filters · Country DE · Status Active, Blocked · Revenue >100");
  expect(summary.label.value).toBe("3 filters: Country DE; Status Active, Blocked; Revenue >100");
});

// WHY: a tap on a chart sets a filter; the first words of the line stay where they are.
it("a new filter comes last, one that is changed keeps its place, and the fields shown change nothing", async () => {
  const { state, line } = await setup();
  state.setFieldFilter("revenue", [{ type: "gt", value: [100] }]);
  state.setFieldFilter("country", eq("DE"));
  state.setFieldFilter("revenue", [{ type: "gt", value: [200] }]);
  state.filterFields.value = ["country", "status", "revenue"];
  expect(line()).toBe("2 filters · Revenue >200 · Country DE");
});

it("a date reads as a part of the line, not as the chip beside its field", async () => {
  const { state, line } = await setup();
  state.setFieldFilter("soldAt", eq("2026-11"));
  expect(line()).toBe("1 filter · Sold at Nov 2026");
  state.setFieldFilter("soldAt", eq("year"));
  expect(line()).toBe("1 filter · Sold at this year");
  state.setFieldFilter("soldAt", [{ type: "gte", value: ["2026-10-05"] }]);
  expect(line()).toBe("1 filter · Sold at on or after Oct 5, 2026");
});

it("up to three values, from the fourth on their number", async () => {
  const { state, line } = await setup();
  state.setFieldFilter("country", eq("DE", "FR", "IT"));
  expect(line()).toBe("1 filter · Country DE, FR, IT");
  state.setFieldFilter("country", eq("DE", "FR", "IT", "ES"));
  expect(line()).toBe("1 filter · Country 4 values");
});

it("a condition that no field can hold is counted last; the search and `forceFilters` are not", async () => {
  const { state, line, summary } = await setup();
  state.searchTerm.value = "tea";
  expect(line()).toBe("No filters");
  state.residualFilters.value = [{ $or: [{ country: "DE" }, { revenue: { $gt: 5 } }] }];
  state.setFieldFilter("country", eq("DE"));
  expect(line()).toBe("2 filters · Country DE · Custom filter");
  for (const one of summary.items.value.toReversed()) one.clear();
  expect(line()).toBe("No filters");
  expect(state.residualFilters.value).toEqual([]);
  expect(state.filters.value.country ?? []).toEqual([]);
});
