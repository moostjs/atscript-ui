import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, markRaw } from "vue";
import AsObject from "../components/defaults/as-object.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import {
  NestedRowsForm,
  PhonesArrayForm,
  SingularLabelArray,
  UnionRowsForm,
} from "./fixtures/array-forms.as";
import { mountForm } from "./helpers";

// WHY: removing a row removed the focused button with it, and the focus fell to `<body>`: a
// keyboard user started again at the top of the page. It goes to a button, not to an input: a
// second Enter there would submit the form, and a picker would open its list.
const mounted: VueWrapper[] = [];
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
  document.body.innerHTML = "";
});

function setup(
  type: Parameters<typeof mountForm>[0],
  rows: unknown[],
  { name = "items", types = {} }: { name?: string; types?: Record<string, unknown> } = {},
) {
  const { wrapper, formData } = mountForm(type, {
    initialValue: { [name]: rows },
    types: { ...createDefaultTypes(), ...types },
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
    /** The index of the Remove button with the focus. */
    focusedAt: () => removeButtons().findIndex((b) => b.element === document.activeElement),
    addButton: () => wrapper.findAll<HTMLElement>(".as-array-add-btn").at(-1)!.element,
  };
}

describe("focus after removing an array row", () => {
  it("goes to the next row's Remove, else the one before, else the add button", async () => {
    const { formData, remove, focusedAt, addButton } = setup(SingularLabelArray, ["a", "b", "c"]);
    await remove(1);
    expect(formData.value.items).toEqual(["a", "c"]);
    expect(focusedAt()).toBe(1);
    await remove(1);
    expect(focusedAt()).toBe(0);
    await remove(0);
    expect(document.activeElement).toBe(addButton());
  });

  it("goes to the row's own Remove, also in a closed section", async () => {
    const { wrapper, remove, focusedAt } = setup(PhonesArrayForm, [
      { label: "home", number: "1" },
      { label: "work", number: "2" },
      { label: "car", number: "3" },
    ]);
    const work = wrapper.findAll<HTMLDetailsElement>("details details")[1]!;
    work.element.open = false;
    await work.trigger("toggle");
    await remove(0);
    expect(focusedAt()).toBe(0);
    expect(work.element.open).toBe(false);
  });

  it("goes to the Remove of a row of several types", async () => {
    const { remove, focusedAt } = setup(UnionRowsForm, ["a", 2, "c"]);
    await remove(0);
    expect(focusedAt()).toBe(0);
    await remove(1);
    expect(focusedAt()).toBe(0);
  });

  it("goes to the add button while the minimum length disables Remove", async () => {
    const { remove, addButton } = setup(PhonesArrayForm, [
      { label: "home", number: "1" },
      { label: "work", number: "2" },
    ]);
    await remove(0);
    expect(document.activeElement).toBe(addButton());
  });

  it("a row without a Remove of its own: not to one of an array inside it", async () => {
    // Removes its row from a button of its own.
    const Line = defineComponent({
      inheritAttrs: false,
      setup(_, { attrs }) {
        const { onRemove, ...props } = attrs as Record<string, never>;
        return () =>
          /^lines\.\d+$/.test(attrs.path as string)
            ? h("div", [
                h("button", { class: "own", onClick: onRemove }),
                h(AsObject, props as never),
              ])
            : h(AsObject, attrs as never);
      },
    });
    const line = (title: string) => ({ title, subs: [{ name: "x", tags: [] }] });
    const { wrapper, addButton } = setup(NestedRowsForm, [line("a"), line("b")], {
      name: "lines",
      types: { object: markRaw(Line) },
    });
    const own = wrapper.find<HTMLElement>(".own");
    own.element.focus();
    await own.trigger("click");
    await flushPromises();
    expect(wrapper.findAll(".own")).toHaveLength(1);
    expect(document.activeElement).toBe(addButton());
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

  it("a held Enter presses Remove and the add button once", () => {
    const { wrapper, addButton } = setup(PhonesArrayForm, [{ label: "home", number: "1" }]);
    const leaf = setup(SingularLabelArray, ["a"]);
    const union = setup(UnionRowsForm, ["a"]);
    const buttons = [
      wrapper.find(".as-field-remove-btn").element,
      addButton(),
      leaf.wrapper.find(".as-field-remove-btn").element,
      union.addButton(),
    ];
    for (const button of buttons) {
      const press = (repeat: boolean) =>
        button.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true, cancelable: true }),
        );
      expect([press(false), press(true)]).toEqual([true, false]);
    }
  });

  it("Clear hands the focus to the add button", async () => {
    const { wrapper, addButton } = setup(SingularLabelArray, ["a", "b"]);
    const clear = wrapper.find<HTMLElement>(".as-optional-clear");
    clear.element.focus();
    await clear.trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(addButton());
  });
});
