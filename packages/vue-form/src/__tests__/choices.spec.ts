import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { ChoicesForm } from "./fixtures/choices.as";
import { fieldOf, mountForm } from "./helpers";

enableAutoUnmount(afterEach);

function newForm(initialValue?: Record<string, unknown>) {
  const { wrapper, formData } = mountForm(ChoicesForm, {
    ...(initialValue && { initialValue }),
    attachTo: document.body,
  });
  const radio = (label: string, option: string) =>
    fieldOf(wrapper, label)
      .findAll("label")
      .find((one) => one.text() === option)!
      .find<HTMLInputElement>("input");
  const select = (label: string) => fieldOf(wrapper, label).find<HTMLSelectElement>("select");
  return { wrapper, formData, radio, select };
}

it("a boolean as radios or in a dropdown shows which value it has", async () => {
  const { formData, radio, select } = newForm({ wrapped: true, insured: true });
  const checked = () => ["Yes", "No"].map((one) => radio("Wrapped", one).element.checked);
  const chosen = () => select("Insured").element.selectedOptions[0]?.textContent?.trim();
  expect([checked(), chosen()]).toEqual([[true, false], "Yes"]);
  await radio("Wrapped", "No").setValue();
  await select("Insured").findAll("option").at(-1)!.setValue();
  expect(formData.value).toMatchObject({ wrapped: false, insured: false });
  expect([checked(), chosen()]).toEqual([[false, true], "No"]);
});

// WHY: they stored texts, and the submit refused them.
it("the options of a number, or of a list of numbers, store numbers", async () => {
  const { wrapper, formData, radio, select } = newForm();
  await select("Rating").findAll("option").at(-1)!.setValue();
  await radio("Level", "High").setValue();
  await fieldOf(wrapper, "Sizes").find("[role=combobox], button, input").trigger("click");
  const large = [...document.querySelectorAll<HTMLElement>("[role=option]")].find(
    (one) => one.textContent?.trim() === "Large",
  );
  large!.click();
  await wrapper.vm.$nextTick();
  expect(formData.value).toMatchObject({ status: "paid", rating: 2, level: 2, sizes: [2] });
  await wrapper.find("form").trigger("submit");
  expect(wrapper.findComponent({ name: "AsForm" }).emitted("submit")).toHaveLength(1);
});
