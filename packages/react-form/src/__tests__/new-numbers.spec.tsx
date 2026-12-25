import { expect, it, vi } from "vitest";
import type { AsFormHandle } from "../index";
import { NewNumbersForm } from "./fixtures/new-numbers.as";
import { renderForm, submit } from "./form-helpers";
import { click, control, field, settle, type } from "./helpers";

const START = { mixed: [] };

async function newForm() {
  const onSubmit = vi.fn();
  let form!: AsFormHandle<any>;
  const rendered = await renderForm(NewNumbersForm, undefined, {
    trackChanges: true,
    onSubmit,
    renderAfter: (state: { form: AsFormHandle<any> }) => {
      form = state.form;
      return null;
    },
  } as never);
  return { ...rendered, onSubmit, isDirty: () => form.getState().isDirty };
}

// WHY: a new form held a 0 nobody typed: "required" never showed, and the 0 was sent.
it("a required number starts empty, is refused with its message, and is no edit", async () => {
  const { container, form, data, onSubmit, isDirty } = await newForm();
  expect(control(container, "Seats").value).toBe("");
  expect([data, isDirty()]).toEqual([START, false]);
  await submit(form);
  await settle();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(field(container, "Seats").textContent).toContain("How many?");
  await type(control(container, "Seats"), "0");
  await submit(form);
  expect(onSubmit.mock.lastCall![0]).toEqual({ ...START, seats: 0 });
});

it.each([
  ["Weight", "weight", 7],
  ["Fee", "fee", "7.00"],
])("%s, optional, switched on: the empty input, until it is left", async (label, key, value) => {
  const { container, data, isDirty } = await newForm();
  const open = () => click(field(container, label).querySelector(".as-no-data"));
  await open();
  expect(control(container, label).value).toBe("");
  expect(document.activeElement).toBe(control(container, label));
  expect([data, isDirty()]).toEqual([START, false]);
  (document.activeElement as HTMLElement).blur();
  await settle();
  expect(field(container, label).querySelector(".as-no-data")).toBeTruthy();
  await open();
  await type(control(container, label), "7");
  (document.activeElement as HTMLElement).blur();
  await settle();
  expect(data[key]).toBe(value);
  expect(field(container, label).querySelector(".as-no-data")).toBeNull();
});

it("a number added to an optional union: its empty input, focused, until it is left", async () => {
  const { container, data } = await newForm();
  await click(container.querySelector(".as-object-empty-add"));
  await click(container.querySelectorAll(".as-dropdown-item")[1]);
  const input = control(container, "Extra");
  expect([input.type, input.value, data.extra]).toEqual(["number", "", undefined]);
  expect(document.activeElement).toBe(input);
  input.blur();
  await settle();
  expect(container.querySelector(".as-object-empty-add")).toBeTruthy();
});

it("a number added to an array of several types: the empty input of that type", async () => {
  const { container, data } = await newForm();
  await click(container.querySelector(".as-array-add .as-dropdown button, .as-array-add-btn"));
  await click([...container.querySelectorAll(".as-dropdown-item")][1]);
  expect(data.mixed).toEqual([undefined]);
  const input = container.querySelector<HTMLInputElement>("details input[type=number]")!;
  await type(input, "3");
  expect(data.mixed).toEqual([3]);
});
