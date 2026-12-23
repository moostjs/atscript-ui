import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { SingularLabelArray, UnionRowsForm } from "./fixtures/array-forms.as";
import { OptionalMultiselect } from "./fixtures/multiselect-forms.as";
import { OptionalObjectUnionForm } from "./fixtures/union-forms.as";
import { mountForm } from "./helpers";

enableAutoUnmount(afterEach);

/** Sends an Enter that is down since before; whether it did what Enter does there. */
function repeatEnter(el = document.activeElement!): boolean {
  const event = new KeyboardEvent("keydown", {
    key: "Enter",
    repeat: true,
    bubbles: true,
    cancelable: true,
  });
  return el.dispatchEvent(event);
}

// WHY: "Add" moves the focus into the new input; the repeats of a held Enter submitted the form.
describe("Enter held on an Add button", () => {
  it.each([
    ["an array", SingularLabelArray, [".as-array-add-btn"]],
    ["an array of several types", UnionRowsForm, [".as-array-add-btn", ".as-dropdown-item"]],
    ["an optional union", OptionalObjectUnionForm, [".as-object-empty-add", ".as-dropdown-item"]],
  ])("%s: the focus is in the new input, and the key does nothing there", async (_, type, path) => {
    const { wrapper } = mountForm(type, { attachTo: document.body });
    for (const button of path) {
      await wrapper.find<HTMLElement>(button).trigger("click");
      await flushPromises();
    }
    expect(document.activeElement!.tagName).toBe("INPUT");
    expect(repeatEnter()).toBe(false);
  });

  it("the Add of a union with several types opens its menu once", async () => {
    const { wrapper } = mountForm(OptionalObjectUnionForm, { attachTo: document.body });
    expect(repeatEnter(wrapper.find(".as-object-empty-add").element)).toBe(false);
  });

  // WHY: this placeholder acts on the keydown, so the rest of the same press reached the input.
  it("the placeholder of an unset field keeps the press to itself", async () => {
    const { wrapper } = mountForm(OptionalMultiselect, { attachTo: document.body });
    const press = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    expect(wrapper.find(".as-no-data").element.dispatchEvent(press)).toBe(false);
    await flushPromises();
    expect(document.activeElement!.className).toContain("as-multi-select-input");
    expect(repeatEnter()).toBe(false);
  });
});
