import { flushPromises } from "@vue/test-utils";
import { expect, it } from "vitest";
import AsConfigDialog from "../components/defaults/as-config-dialog.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

it("Clear all of the sorters unchecks them, and the next change does not write them back", async () => {
  const { state } = mountWithTableContext(AsConfigDialog, {
    columns: [mockColumn("name"), mockColumn("price")],
  });
  state.sorters.value = [{ field: "price", direction: "desc" }];
  state.showConfigDialog("sorters");
  await flushPromises();
  const dialog = document.querySelector(".as-config-dialog-content")!;
  const option = (label: string) =>
    [...dialog.querySelectorAll<HTMLElement>("[role=option]")].find((el) =>
      el.textContent!.includes(label),
    )!;
  const press = async (text: string) => {
    [...dialog.querySelectorAll("button")].find((el) => el.textContent!.trim() === text)!.click();
    await flushPromises();
  };
  expect(option("price").getAttribute("aria-selected")).toBe("true");
  await press("Clear all");
  expect(option("price").getAttribute("aria-selected")).toBe("false");
  option("name").click();
  await flushPromises();
  await press("Apply");
  expect(state.sorters.value).toEqual([{ field: "name", direction: "asc" }]);
});

it("each list has a name, and its search input, not a box around it, names the marked option", async () => {
  const { state } = mountWithTableContext(AsConfigDialog, {
    columns: [mockColumn("name"), mockColumn("price")],
  });
  for (const [tab, name] of [
    ["columns", "Columns"],
    ["filters", "Filters"],
    ["sorters", "Sorters"],
  ] as const) {
    state.showConfigDialog(tab);
    await flushPromises();
    const box = [...document.querySelectorAll(".as-orderable-list-box")].at(-1)!;
    expect(box.querySelector("[role=listbox]")!.getAttribute("aria-label")).toBe(name);
    expect(box.hasAttribute("aria-label")).toBe(false);
    const toolbar = box.querySelector(".as-orderable-list-toolbar")!;
    expect(toolbar.getAttributeNames()).toEqual(["class"]);
    const input = toolbar.querySelector("input")!;
    input.value = "pri";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    const options = [...box.querySelectorAll("[role=option]")];
    expect(options.map((option) => option.textContent!.trim())).toEqual([
      expect.stringContaining("price"),
    ]);
    expect(input.getAttribute("aria-activedescendant")).toBe(options[0]!.id);
  }
});
