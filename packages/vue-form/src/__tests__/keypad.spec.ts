import { expect, it } from "vitest";
import { nextTick } from "vue";
import { fieldOf, mountForm } from "./helpers";
import { KeypadForm } from "./fixtures/keypad-form.as";

// WHY: `@ui.form.attr 'inputmode'` never reached an input of ours, so no field could ask for a
// keyboard with a minus.
it.each([
  ["Number", ["text"]],
  ["Integer", ["text"]],
  ["Degrees", ["text"]],
  ["Decimal", ["text", "text"]],
  ["Nullable decimal", ["text"]],
  ["Plain decimal", ["text"]],
  ["Long", ["text"]],
  ["Pin", ["numeric"]],
  // Without the attribute, our own.
  ["Price", ["decimal", "numeric"]],
])("%s: the field chooses its on-screen keyboard", async (label, expected) => {
  const { wrapper } = mountForm(KeypadForm);
  await nextTick();
  const inputs = fieldOf(wrapper, label).findAll("input");
  expect(inputs.map((input) => input.attributes("inputmode"))).toEqual(expected);
});
