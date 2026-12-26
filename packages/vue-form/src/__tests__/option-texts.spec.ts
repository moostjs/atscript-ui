import { installDynamicResolver } from "@atscript/ui-fns";
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { OptionTextsForm } from "./fixtures/option-texts.as";
import { fieldOf, mountForm } from "./helpers";

enableAutoUnmount(afterEach);
installDynamicResolver();

const LEVELS = [{ key: "1", label: "Low", description: "Takes its time." }, "High"];
// Berlin is not next to the other German city.
const CITIES = [
  "Anywhere",
  { key: "ham", label: "Hamburg", group: "Germany" },
  { key: "ams", label: "Amsterdam", group: "Netherlands" },
  { key: "ber", label: "Berlin", group: "Germany" },
];
const STOPS = [
  { key: "1", label: "One", group: "North", description: "At the station." },
  { key: "2", label: "Two", group: "South" },
  { key: "3", label: "Three", group: "North" },
  { key: "0", label: "None" },
];

function newForm(initialValue: Record<string, unknown> = {}, props: Record<string, unknown> = {}) {
  const { wrapper, formData } = mountForm(OptionTextsForm, {
    initialValue,
    formContext: { levels: LEVELS, cities: CITIES, stops: STOPS },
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
  // Two explained choices in the document and in each part, one in the level and the stop.
  expect(given).toHaveLength(16);
  expect(new Set(given).size).toBe(16);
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

/** The options of a dropdown as the user sees them: the texts, those of a group in a list. */
const shape = (select: HTMLSelectElement) =>
  [...select.children].map((one) =>
    one instanceof HTMLOptGroupElement
      ? [one.label, ...[...one.children].map((option) => option.textContent!.trim())]
      : one.textContent!.trim(),
  );
const CITY_SHAPE = [
  "Choose…",
  "Anywhere",
  ["Germany", "Hamburg", "Berlin"],
  ["Netherlands", "Amsterdam"],
];

it("a dropdown shows the groups, and stores what was chosen", async () => {
  const { wrapper, formData } = newForm();
  const select = fieldOf(wrapper, "City").find<HTMLSelectElement>("select");
  expect(shape(select.element)).toEqual(CITY_SHAPE);
  for (const key of ["ber", "ams", "ham", "Anywhere"]) {
    await select.setValue(key);
    expect(formData.value).toMatchObject({ city: key });
    expect(select.element.value).toBe(key);
  }
});

it("a dropdown without a group has its options alone", () => {
  const { wrapper } = newForm();
  const select = fieldOf(wrapper, "Flat").find<HTMLSelectElement>("select").element;
  expect([...select.children].map((one) => one.outerHTML)).toEqual([
    "<option></option>",
    '<option value="a">a</option>',
    '<option value="b">b</option>',
  ]);
});

it("radios stand in groups with a heading, and are one choice", async () => {
  const { wrapper, formData, radios } = newForm();
  const group = fieldOf(wrapper, "Stop").find("[role=radiogroup]").element;
  const parts = [...group.children].map((one) => [
    one.getAttribute("role"),
    textAt(one.getAttribute("aria-labelledby")),
    [...one.querySelectorAll("input")].map((input) => input.value),
  ]);
  expect(parts).toEqual([
    ["group", "North", ["1", "3"]],
    ["group", "South", ["2"]],
    [null, null, ["0"]],
  ]);
  expect(new Set(radios("Stop").map((one) => one.name))).toEqual(new Set(["stop"]));
  expect(read(radios("Stop")[0]!)).toEqual(["One", "At the station."]);
  radios("Stop")[1]!.click();
  await wrapper.vm.$nextTick();
  expect(formData.value).toMatchObject({ stop: 3 });
  expect(radios("Stop").map((one) => one.checked)).toEqual([false, true, false, false]);
});

it("a multi-select lists the options of all groups in their order", async () => {
  const { wrapper, formData } = newForm({ stops: [] });
  await fieldOf(wrapper, "Stops").find("input").trigger("click");
  const items = [...document.querySelectorAll<HTMLElement>("[role=option]")];
  expect(items.map((one) => one.textContent!.trim())).toEqual([
    "Anywhere",
    "Hamburg",
    "Amsterdam",
    "Berlin",
  ]);
  items[3]!.click();
  await wrapper.vm.$nextTick();
  expect(formData.value).toMatchObject({ stops: ["ber"] });
});
