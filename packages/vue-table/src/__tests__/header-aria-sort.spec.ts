import { h, nextTick } from "vue";
import { afterEach, expect, it } from "vitest";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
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

it.each([
  ["AsTable", AsTable],
  ["AsWindowTable", AsWindowTable],
])("the description of a column is the tooltip of its header's button in %s", async (_, table) => {
  mountWithTableContext(table, {
    columns: [
      mockColumn("iban", { description: "As the bank knows it" }),
      mockColumn("name"),
      mockColumn("own", { description: "Not shown" }),
    ],
    slots: { "header-own": () => h("b", "Own") },
  });
  await nextTick();
  const tooltip = (path: string) => thByPath(document.body, path).querySelector("button")?.title;
  expect([tooltip("iban"), tooltip("name"), tooltip("own")]).toEqual([
    "As the bank knows it",
    "",
    undefined,
  ]);
  expect(thByPath(document.body, "own").outerHTML).not.toContain("Not shown");
});

it("a column of numbers has its name on the right, as its numbers", async () => {
  mountWithTableContext(AsTable, {
    columns: [mockColumn("price", { type: "number", sortable: true }), mockColumn("name")],
  });
  await nextTick();
  const isRight = (path: string) =>
    thByPath(document.body, path).querySelector("button")!.classList.contains("as-th-btn-number");
  expect([isRight("price"), isRight("name")]).toEqual([true, false]);
});
