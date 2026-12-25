import { expect, it, vi } from "vitest";
import { ChoicesForm } from "./fixtures/choices.as";
import { renderForm, submit } from "./form-helpers";
import { choose, click, control, field, settle } from "./helpers";

const newForm = async (value?: Record<string, unknown>) => {
  const onSubmit = vi.fn();
  const rendered = await renderForm(ChoicesForm, value, { onSubmit });
  const { container } = rendered;
  const radio = (label: string, option: string) =>
    [...field(container, label).querySelectorAll("label")]
      .find((one) => one.textContent === option)!
      .querySelector("input")!;
  return { ...rendered, onSubmit, radio };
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

// WHY: they stored texts, and the submit refused them.
it("the options of a number, or of a list of numbers, store numbers", async () => {
  const { container, data, form, onSubmit, radio } = await newForm();
  await choose(control(container, "Rating", "select"), "2");
  await click(radio("Level", "High"));
  await click(field(container, "Sizes").querySelector("[role=combobox], button, input"));
  await click(
    [...document.querySelectorAll("[role=option]")].find((one) => one.textContent === "Large"),
  );
  await settle();
  expect(data).toMatchObject({ status: "paid", rating: 2, level: 2, sizes: [2] });
  expect(control(container, "Rating", "select").value).toBe("2");
  expect(radio("Level", "High").checked).toBe(true);
  await submit(form);
  expect(onSubmit).toHaveBeenCalledTimes(1);
});
