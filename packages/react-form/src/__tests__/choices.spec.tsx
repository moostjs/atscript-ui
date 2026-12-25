import { expect, it } from "vitest";
import { ChoicesForm } from "./fixtures/choices.as";
import { renderForm } from "./form-helpers";
import { choose, click, control, field } from "./helpers";

const newForm = async (value?: Record<string, unknown>) => {
  const rendered = await renderForm(ChoicesForm, value);
  const { container } = rendered;
  const radio = (label: string, option: string) =>
    [...field(container, label).querySelectorAll("label")]
      .find((one) => one.textContent === option)!
      .querySelector("input")!;
  return { ...rendered, radio };
};

// WHY: a boolean as radios or as a dropdown was stored, but no value was shown as the chosen one.
it("a boolean as radios or in a dropdown shows which value it has", async () => {
  const { container, data, radio } = await newForm({ wrapped: true, insured: true });
  expect([radio("Wrapped", "Yes").checked, radio("Wrapped", "No").checked]).toEqual([true, false]);
  const insured = control(container, "Insured", "select");
  expect(insured.value).toBe("true");
  await click(radio("Wrapped", "No"));
  await choose(insured, "false");
  expect(data).toMatchObject({ wrapped: false, insured: false });
  expect([radio("Wrapped", "Yes").checked, radio("Wrapped", "No").checked]).toEqual([false, true]);
  expect(insured.value).toBe("false");
});
