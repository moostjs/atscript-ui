import { expect, it } from "vitest";
import { OptionTextsForm } from "./fixtures/option-texts.as";
import { renderForm } from "./form-helpers";
import { choose, click, control, field, settle } from "./helpers";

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

async function newForm(value?: Record<string, unknown>) {
  const rendered = await renderForm(OptionTextsForm, value, {
    formContext: { levels: LEVELS, cities: CITIES, stops: STOPS },
  });
  const radios = (label: string) => [
    ...field(rendered.container, label).querySelectorAll<HTMLInputElement>("input[type=radio]"),
  ];
  return { ...rendered, radios };
}

const textAt = (id: string | null) => id && document.getElementById(id)?.textContent;
const read = (radio: HTMLInputElement) => [
  textAt(radio.getAttribute("aria-labelledby")) ?? radio.closest("label")!.textContent,
  textAt(radio.getAttribute("aria-describedby")),
];

it("a radio is named by its label and described by its sentence", async () => {
  const { radios } = await newForm();
  expect(radios("Document").map(read)).toEqual([
    ["Invoice", "Still to be paid."],
    ["Receipt", "Already paid, for example in a shop."],
    ["Other", null],
  ]);
});

it("a click on the sentence chooses the option", async () => {
  const { container, data } = await newForm();
  await click(field(container, "Document").querySelectorAll(".as-radio-description")[1]);
  expect(data).toMatchObject({ document: "receipt" });
});

it("the ids are unique on the page and stay after a choice", async () => {
  const { container, radios } = await newForm({ parts: [{}, {}] });
  const ids = () =>
    [...container.querySelectorAll("input[type=radio]")].flatMap((one) => [
      one.getAttribute("aria-labelledby"),
      one.getAttribute("aria-describedby"),
    ]);
  const before = ids();
  const given = before.filter(Boolean);
  // Two explained choices in the document and in each part, one in the level and the stop.
  expect(given).toHaveLength(16);
  expect(new Set(given).size).toBe(16);
  for (const id of given) expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
  await click(radios("Document")[0]);
  expect(ids()).toEqual(before);
});

it("options an app computes can have one too", async () => {
  const { radios } = await newForm();
  expect(radios("Level").map(read)).toEqual([
    ["Low", "Takes its time."],
    ["High", null],
  ]);
});

it("a choice without a sentence is a label with its input and text", async () => {
  const { radios } = await newForm();
  expect(radios("Plain")[0]!.closest("label")!.outerHTML).toBe(
    '<label><input type="radio" value="a" name="plain">a</label>',
  );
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
  const { container, data } = await newForm();
  const select = control(container, "City", "select");
  expect(shape(select)).toEqual(CITY_SHAPE);
  for (const key of ["ber", "ams", "ham", "Anywhere"]) {
    await choose(select, key);
    expect(data).toMatchObject({ city: key });
    expect(select.value).toBe(key);
  }
});

it("a dropdown without a group has its options alone", async () => {
  const { container } = await newForm();
  const select = control(container, "Flat", "select");
  expect([...select.children].map((one) => one.outerHTML)).toEqual([
    '<option value=""></option>',
    '<option value="a">a</option>',
    '<option value="b">b</option>',
  ]);
});

it("radios stand in groups with a heading, and are one choice", async () => {
  const { container, data, radios } = await newForm();
  const group = field(container, "Stop").querySelector("[role=radiogroup]")!;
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
  await click(radios("Stop")[1]);
  expect(data).toMatchObject({ stop: 3 });
  expect(radios("Stop").map((one) => one.checked)).toEqual([false, true, false, false]);
});

it("a multi-select lists the options of all groups in their order", async () => {
  const { container, data } = await newForm({ stops: [] });
  await click(field(container, "Stops").querySelector("input"));
  const items = [...document.querySelectorAll("[role=option]")];
  expect(items.map((one) => one.textContent)).toEqual([
    "Anywhere",
    "Hamburg",
    "Amsterdam",
    "Berlin",
  ]);
  await click(items[3]);
  await settle();
  expect(data).toMatchObject({ stops: ["ber"] });
});
