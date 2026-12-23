import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { h, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { NumberForm } from "./fixtures/number-forms.as";

enableAutoUnmount(afterEach);

// WHY: a number input without a `step` counts in ones, so the browser refused to submit a 12.5.
it("a number takes any decimals, an integer whole steps", () => {
  const value = {
    rate: 12.5,
    stored: 12.5,
    maybe: 12.5,
    between: 1.25,
    count: 1,
    marked: 1,
    maybeCount: 1,
    rates: [1.5],
  };
  const formData = reactive({ value });
  const def = createFormDef(NumberForm);
  const types = createDefaultTypes();
  const wrapper = mount(() => h(AsForm, { def, formData, types }));
  const steps = wrapper
    .findAll<HTMLInputElement>('input[type="number"]')
    .map((input) => [input.element.value, input.attributes("step")]);
  expect(steps).toEqual([
    ["12.5", "any"],
    ["12.5", "any"],
    ["12.5", "any"],
    ["1.25", "any"],
    ["1", undefined],
    ["1", undefined],
    ["1", undefined],
    ["1.5", "any"],
  ]);
});
