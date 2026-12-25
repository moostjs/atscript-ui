import { expect, it } from "vitest";
import { KeypadForm } from "./fixtures/keypad-form.as";
import { renderForm } from "./form-helpers";
import { control } from "./helpers";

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
  const { container } = await renderForm(KeypadForm);
  const field = control(container, label).closest(".as-default-field")!;
  const inputs = [...field.querySelectorAll("input")];
  expect(inputs.map((input) => input.getAttribute("inputmode"))).toEqual(expected);
});
