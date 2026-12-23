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
