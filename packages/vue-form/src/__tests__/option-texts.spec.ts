import { installDynamicResolver } from "@atscript/ui-fns";
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { OptionTextsForm } from "./fixtures/option-texts.as";
import { fieldOf, mountForm } from "./helpers";

enableAutoUnmount(afterEach);
installDynamicResolver();

const LEVELS = [{ key: "1", label: "Low", description: "Takes its time." }, "High"];

function newForm(initialValue: Record<string, unknown> = {}, props: Record<string, unknown> = {}) {
  const { wrapper, formData } = mountForm(OptionTextsForm, {
    initialValue,
    formContext: { levels: LEVELS },
    attachTo: document.body,
    ...props,
  });
  const radios = (label: string) =>
    fieldOf(wrapper, label)
      .findAll<HTMLInputElement>("input[type=radio]")
      .map((one) => one.element);
  return { wrapper, formData, radios };
}

const textAt = (id: string | null) => id && document.getElementById(id)?.textContent;
const read = (radio: HTMLInputElement) => [
  textAt(radio.getAttribute("aria-labelledby")) ?? radio.closest("label")!.textContent!.trim(),
  textAt(radio.getAttribute("aria-describedby")),
];

it("a radio is named by its label and described by its sentence", () => {
  const { radios } = newForm();
  expect(radios("Document").map(read)).toEqual([
    ["Invoice", "Still to be paid."],
    ["Receipt", "Already paid, for example in a shop."],
    ["Other", null],
  ]);
});

it("a click on the sentence chooses the option", async () => {
  const { wrapper, formData } = newForm();
  const sentence = fieldOf(wrapper, "Document").findAll(".as-radio-description")[1]!;
  (sentence.element as HTMLElement).click();
  await wrapper.vm.$nextTick();
  expect(formData.value).toMatchObject({ document: "receipt" });
});

it("the ids are unique on the page and stay after a choice", async () => {
  const { wrapper, radios } = newForm({ parts: [{}, {}] });
  const ids = () =>
    wrapper.findAll("input[type=radio]").flatMap((one) => {
      const { element } = one;
      return [element.getAttribute("aria-labelledby"), element.getAttribute("aria-describedby")];
    });
  const before = ids();
  const given = before.filter(Boolean);
  // Two explained choices in the document and in each part, one in the level.
  expect(given).toHaveLength(14);
  expect(new Set(given).size).toBe(14);
  for (const id of given) expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
  radios("Document")[0]!.click();
  await wrapper.vm.$nextTick();
  expect(ids()).toEqual(before);
});

it("options an app computes can have one too", () => {
  const { radios } = newForm();
  expect(radios("Level").map(read)).toEqual([
    ["Low", "Takes its time."],
    ["High", null],
  ]);
});

it("a choice without a sentence is a label with its input and text", () => {
  const { wrapper } = newForm();
  const label = fieldOf(wrapper, "Plain").findAll(".as-radio-group label")[0]!.element;
  expect(label.getAttributeNames()).toEqual([]);
  expect([...label.children].map((one) => one.tagName)).toEqual(["INPUT"]);
  expect(label.textContent!.trim()).toBe("a");
  expect(label.querySelector("input")!.getAttributeNames().toSorted()).toEqual([
    "name",
    "type",
    "value",
  ]);
});
