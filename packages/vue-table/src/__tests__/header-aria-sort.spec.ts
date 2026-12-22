import { nextTick } from "vue";
import { afterEach, expect, it } from "vitest";
import AsTable from "../components/as-table.vue";
import { mockColumn, mountWithTableContext, thByPath } from "./helpers";

afterEach(() => {
  document.body.innerHTML = "";
});

it("a header says how its column is sorted", async () => {
  const { state } = mountWithTableContext(AsTable, {
    columns: [mockColumn("id"), mockColumn("name", { sortable: true })],
    seedRows: [{ id: 1, name: "a" }],
  });
  await nextTick();
  const sort = (path: string) => thByPath(document.body, path).getAttribute("aria-sort");
  expect(sort("name")).toBeNull();
  state.sorters.value = [{ field: "name", direction: "desc" }];
  await nextTick();
  expect(sort("name")).toBe("descending");
  expect(sort("id")).toBeNull();
});
