import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { PhonesArrayForm, SingularLabelArray } from "./fixtures/array-forms.as";
import { mountForm } from "./helpers";

// WHY: removing a row removed the focused button with it, and the focus fell to `<body>`: a
// keyboard user started again at the top of the page.
const mounted: VueWrapper[] = [];
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
  document.body.innerHTML = "";
});

function setup(type: Parameters<typeof mountForm>[0], items: unknown[]) {
  const { wrapper, formData } = mountForm(type, {
    initialValue: { items },
    attachTo: document.body,
  });
  mounted.push(wrapper);
  const removeButtons = () => wrapper.findAll<HTMLElement>(".as-field-remove-btn");
  return {
    wrapper,
    formData,
    /** Removes a row as a click does where it focuses the button (Safari does not). */
    remove: async (index: number, focus = true) => {
      const button = removeButtons()[index]!;
      if (focus) button.element.focus();
      await button.trigger("click");
      await flushPromises();
    },
    value: () => (document.activeElement as HTMLInputElement).value,
  };
}

describe("focus after removing an array row", () => {
  it("goes to the next row, else the row before, else the add button", async () => {
    const { wrapper, formData, remove, value } = setup(SingularLabelArray, ["a", "b", "c"]);
    await remove(1);
    expect(formData.value.items).toEqual(["a", "c"]);
    expect(value()).toBe("c");
    await remove(1);
    expect(value()).toBe("a");
    await remove(0);
    expect(document.activeElement).toBe(wrapper.find(".as-array-add-btn").element);
  });

  it("goes to the first control of a row of several", async () => {
    const { remove, value } = setup(PhonesArrayForm, [
      { label: "home", number: "1" },
      { label: "work", number: "2" },
    ]);
    await remove(0);
    expect(value()).toBe("work");
  });

  it("leaves the focus alone when it was not in the row", async () => {
    const { remove } = setup(SingularLabelArray, ["a", "b", "c"]);
    const input = document.body.querySelector("input")!;
    input.focus();
    await remove(1, false);
    expect(document.activeElement).toBe(input);
    input.blur();
    await remove(1, false);
    expect(document.activeElement).toBe(document.body);
  });
});
