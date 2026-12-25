import { describe, expect, it, vi } from "vitest";
import { ComparedForm, HiddenFirstForm, InlineForm, LookForm } from "./fixtures/inline-forms.as";
import { renderForm, submit } from "./form-helpers";
import { click, control, field, section, settle, type } from "./helpers";

const errorAt = (root: ParentNode, label: string) =>
  field(root, label).querySelector(".as-error-slot")?.textContent ?? "";

// WHY: the hidden first field (an id, a kind) refused the focus, and nothing else was tried.
describe("the first field that came in, when a hidden one is before it", () => {
  it("has the focus after Add, and after a variant is chosen", async () => {
    const { container } = await renderForm(HiddenFirstForm, { lines: [] });
    await click(section(container, "Lines").querySelector(".as-array-add-btn"));
    expect(document.activeElement).toBe(control(container, "Product"));
    await click(container.querySelector(".as-variant-trigger, .as-object-empty-add"));
    const bank = [...container.querySelectorAll(".as-dropdown-item")].find((item) =>
      item.textContent!.includes("Bank"),
    );
    await click(bank);
    expect(document.activeElement).toBe(control(container, "IBAN"));
  });
});

describe("an object without a label", () => {
  const LOADED = () => ({ fixed: { city: "Oslo", tags: ["a"] }, address: { town: "Bergen" } });

  // WHY: with a label @meta.readonly locked the fields, without one it did nothing.
  it("that is @meta.readonly locks its fields", async () => {
    const { container } = await renderForm(InlineForm, LOADED());
    expect(control(container, "City").readOnly).toBe(true);
    expect(section(container, "Tags").querySelector("input")!.readOnly).toBe(true);
    expect(section(container, "Tags").querySelector(".as-field-remove-btn")).toBeNull();
    expect(control(container, "Zip").readOnly).toBe(false);
  });

  // WHY: the submit went through while "Need it" showed at the field.
  it("that is optional and not in the data shows no error, until something is typed", async () => {
    const onSubmit = vi.fn();
    const { container, form, data } = await renderForm(InlineForm, LOADED(), { onSubmit });
    await submit(form);
    await settle();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(errorAt(container, "Zip")).toBe("");
    await type(control(container, "Zip"), "5003");
    await type(control(container, "Zip"), "");
    expect(data.box).toEqual({ zip: "" });
    expect(errorAt(container, "Zip")).toBe("Need it");
    await submit(form);
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});

it("@ui.form.fn.label gives the header of an object", async () => {
  const { container, data } = await renderForm(InlineForm, {
    fixed: { city: "", tags: [] },
    address: { town: "Bergen" },
  });
  expect(section(container, "Address in Bergen")).toBeTruthy();
  data.address.town = "Oslo";
  await settle();
  expect(section(container, "Address in Oslo")).toBeTruthy();
});

it("the error of a rule that compares two fields goes when the other one is corrected", async () => {
  const { container, form } = await renderForm(ComparedForm, { gift: true });
  await submit(form);
  await settle();
  expect(errorAt(container, "Gift")).toBe("Write a greeting");
  await type(control(container, "Greeting"), "Hi");
  expect(errorAt(container, "Gift")).toBe("");
});

it("fixed and computed classes and styles add up", async () => {
  const { container, data } = await renderForm(LookForm, { total: 5 });
  const total = field(container, "Total");
  expect([...total.classList]).toEqual(expect.arrayContaining(["fixed", "late"]));
  expect([total.style.opacity, total.style.color]).toEqual(["1", "red"]);
  data.total = 1;
  await settle();
  expect(total.classList.contains("late")).toBe(false);
  expect(total.classList.contains("fixed")).toBe(true);
  expect(total.style.color).toBe("blue");
});
