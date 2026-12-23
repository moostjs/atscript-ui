import { afterEach, expect, it } from "vitest";
import { nextTick } from "vue";
import type { VueWrapper } from "@vue/test-utils";
import { TypedValuesForm } from "./fixtures/typed-values.as";
import { mountForm } from "./helpers";

let wrapper: VueWrapper | undefined;
afterEach(() => wrapper?.unmount());

// WHY: Vue makes an attribute of every prop a component does not declare. What a user types may be
// a secret, and scripts and recordings of the page read the attributes.
it("no value a user typed is in an attribute", async () => {
  wrapper = mountForm(TypedValuesForm, {
    initialValue: { rows: [{ secret: "" }], inner: { secret: "" }, either: "", pair: ["", ""] },
    optionalMode: "business",
  }).wrapper;
  const boxes = wrapper.findAll<HTMLInputElement>("input, textarea");
  expect(boxes.length).toBeGreaterThanOrEqual(10);
  for (const box of boxes) {
    const { type, inputMode } = box.element;
    await box.setValue(type === "number" || inputMode === "decimal" ? "987654" : "typed-987654");
    await box.trigger("blur");
  }
  await nextTick();
  // A number may show with separators.
  const typed = /987.?654/;
  expect(boxes.filter((box) => typed.test(box.element.value)).length).toBeGreaterThanOrEqual(9);
  const page = wrapper.element.outerHTML;
  // The input's own value may be: the decimal input keeps the text it formats there.
  expect(page.replaceAll(/ value="[^"]*"/g, "")).not.toMatch(typed);
});
