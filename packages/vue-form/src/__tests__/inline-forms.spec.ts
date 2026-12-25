import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installDynamicResolver } from "@atscript/ui-fns";
import { ComparedForm, HiddenFirstForm, InlineForm, LookForm } from "./fixtures/inline-forms.as";
import { fieldOf, mountForm, sectionOf } from "./helpers";

beforeEach(() => installDynamicResolver());

let wrapper: VueWrapper<any>;
afterEach(() => wrapper.unmount());

function mounted(type: Parameters<typeof mountForm>[0], initialValue: Record<string, unknown>) {
  const form = mountForm(type, { initialValue, attachTo: document.body });
  wrapper = form.wrapper;
  return form.formData;
}
const input = (label: string) => fieldOf(wrapper, label).find("input");
function errorAt(label: string) {
  const slot = fieldOf(wrapper, label).find(".as-error-slot");
  return slot.exists() ? slot.text() : "";
}
async function submit() {
  await wrapper.find("form").trigger("submit");
  await flushPromises();
}

// WHY: the hidden first field (an id, a kind) refused the focus, and nothing else was tried.
describe("the first field that came in, when a hidden one is before it", () => {
  it("has the focus after Add, and after a variant is chosen", async () => {
    mounted(HiddenFirstForm, { lines: [] });
    await sectionOf(wrapper, "Lines").find(".as-array-add-btn").trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(input("Product").element);
    await wrapper.find(".as-object-empty-add").trigger("click");
    await wrapper.findAll(".as-dropdown-item").at(-1)!.trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(input("IBAN").element);
  });
});

describe("an object without a label", () => {
  const LOADED = () => ({ fixed: { city: "Oslo", tags: ["a"] }, address: { town: "Bergen" } });

  // WHY: with a label @meta.readonly locked the fields, without one it did nothing.
  it("that is @meta.readonly locks its fields", () => {
    mounted(InlineForm, LOADED());
    expect(input("City").attributes("readonly")).toBeDefined();
    expect(sectionOf(wrapper, "Tags").find("input").attributes("readonly")).toBeDefined();
    expect(sectionOf(wrapper, "Tags").find(".as-field-remove-btn").exists()).toBe(false);
    expect(input("Zip").attributes("readonly")).toBeUndefined();
  });

  // WHY: the submit went through while "Need it" showed at the field.
  it("that is optional and not in the data shows no error, until something is typed", async () => {
    const data = mounted(InlineForm, LOADED());
    await submit();
    expect(wrapper.emitted("submit")).toHaveLength(1);
    expect(errorAt("Zip")).toBe("");
    await input("Zip").setValue("5003");
    await input("Zip").setValue("");
    expect(data.value.box).toEqual({ zip: "" });
    expect(errorAt("Zip")).toBe("Need it");
    await submit();
    expect(wrapper.emitted("submit")).toHaveLength(1);
  });
});

it("@ui.form.fn.label gives the header of an object", async () => {
  const data = mounted(InlineForm, { fixed: { city: "", tags: [] }, address: { town: "Bergen" } });
  expect(sectionOf(wrapper, "Address in Bergen").exists()).toBe(true);
  data.value.address.town = "Oslo";
  await flushPromises();
  expect(sectionOf(wrapper, "Address in Oslo").exists()).toBe(true);
});

it("the error of a rule that compares two fields goes when the other one is corrected", async () => {
  mounted(ComparedForm, { gift: true });
  await submit();
  expect(errorAt("Gift")).toBe("Write a greeting");
  await input("Greeting").setValue("Hi");
  expect(errorAt("Gift")).toBe("");
});

it("fixed and computed classes and styles add up", async () => {
  const data = mounted(LookForm, { total: 5 });
  const total = fieldOf(wrapper, "Total").element as HTMLElement;
  expect([...total.classList]).toEqual(expect.arrayContaining(["fixed", "late"]));
  expect([total.style.opacity, total.style.color]).toEqual(["1", "red"]);
  data.value.total = 1;
  await flushPromises();
  expect(total.classList.contains("late")).toBe(false);
  expect(total.classList.contains("fixed")).toBe(true);
  expect(total.style.color).toBe("blue");
});
