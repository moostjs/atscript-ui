import { expect, it } from "vitest";
import { OptionTextsForm } from "./fixtures/option-texts.as";
import { renderForm } from "./form-helpers";
import { click, field } from "./helpers";

const LEVELS = [{ key: "1", label: "Low", description: "Takes its time." }, "High"];

async function newForm(value?: Record<string, unknown>) {
  const rendered = await renderForm(OptionTextsForm, value, { formContext: { levels: LEVELS } });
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
  // Two explained choices in the document and in each part, one in the level.
  expect(given).toHaveLength(14);
  expect(new Set(given).size).toBe(14);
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
