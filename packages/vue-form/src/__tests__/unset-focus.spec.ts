import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import {
  OptionalLabelArrayForm,
  OptionalTupleForm,
  PhonesArrayForm,
} from "./fixtures/array-forms.as";
import { OptionalModeForm } from "./fixtures/optional-mode-forms.as";
import { OptionalObjectUnionForm, OptionalPrimitiveUnionForm } from "./fixtures/union-forms.as";
import { mountForm } from "./helpers";

// WHY: the button that unsets a field goes with its value, and the focus fell to `<body>`: a
// keyboard user started again at the top of the page.
let wrapper: VueWrapper | undefined;
afterEach(() => wrapper?.unmount());

/** Presses the first `selector` as a keyboard does, and says where the focus is then. */
async function press(type: Parameters<typeof mountForm>[0], value: object, selector: string) {
  wrapper = mountForm(type, {
    initialValue: value,
    optionalMode: "technical",
    attachTo: document.body,
  }).wrapper;
  const button = wrapper.find<HTMLElement>(selector);
  button.element.focus();
  await button.trigger("click");
  await flushPromises();
  return document.activeElement!;
}

describe("the focus after a field is unset or cleared", () => {
  const ADD = "as-object-empty-add";

  it.each([
    ["array", OptionalLabelArrayForm, { items: ["a"] }],
    ["tuple", OptionalTupleForm, { coords: [1, 2] }],
    ["union of objects", OptionalObjectUnionForm, { backupContact: { email: "a@b.c" } }],
    ["union of values", OptionalPrimitiveUnionForm, { reference: "x" }],
  ])("optional %s: to the button that adds it again", async (_, type, value) => {
    const focused = await press(type, value, ".as-field-remove-btn");
    expect(focused.className).toBe(ADD);
  });

  it("an optional input: to its Not set", async () => {
    const focused = await press(OptionalModeForm, { tech: "x" }, ".as-field-remove-btn");
    expect(focused.className).toBe("as-no-data");
  });

  it("a cleared array: to its add button", async () => {
    const rows = [{ label: "home", number: "1" }];
    const focused = await press(PhonesArrayForm, { items: rows }, ".as-optional-clear");
    expect(focused.className).toBe("as-array-add-btn");
  });
});
