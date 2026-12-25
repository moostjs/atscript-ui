import { createFormData } from "@atscript/ui";
import { describe, expect, it } from "vite-plus/test";

import { DraftForm } from "./fixtures/wf-forms.as";
import { stepApp } from "./step-app";

/** What a new form sends when the user typed the street and added a row and a tag. */
const halfFilled = {
  street: "3 Park",
  city: "",
  zip: "",
  email: "",
  nickname: "",
  size: "s",
  contact: { name: "" },
  rows: [{ title: "" }, { title: "Desk", amount: null }],
  tags: [""],
  spot: [null, null],
  terms: false,
  phones: ["1"],
  links: [],
};

const { got, send } = await stepApp("draft", [{ form: DraftForm }]);

describe("the draft of a half-filled form", () => {
  it("the step gets it as it was sent", async () => {
    const answer = await send({ action: "saveDraft", formData: halfFilled });
    expect(answer.inputRequired?.context.errors).toBeUndefined();
    expect(answer.error).toBeUndefined();
    expect(got).toEqual([halfFilled]);
  });

  it("so does the one of an untouched form", async () => {
    const formData = JSON.parse(JSON.stringify(createFormData(DraftForm).value));
    expect(formData).toMatchObject({ street: "", rows: [], spot: [null, null] });
    const answer = await send({ action: "saveDraft", formData });
    expect(answer.inputRequired?.context.errors).toBeUndefined();
    expect(got).toEqual([formData]);
  });

  it("a filled value that is wrong is still an error", async () => {
    const answer = await send({
      action: "saveDraft",
      formData: {
        ...halfFilled,
        zip: "12",
        nickname: "a",
        contact: { name: "Al" },
        rows: [{ title: 5 }],
        spot: ["", null],
        terms: "",
        phones: [5],
        links: ["a", "b", "c", "d"],
      },
    });
    expect(Object.keys(answer.inputRequired.context.errors).toSorted()).toEqual([
      "contact.name",
      "links",
      "nickname",
      "phones.0",
      "rows.0.title",
      "spot.0",
      "terms",
      "zip",
    ]);
    expect(got).toEqual([]);
  });

  it("a submit of the same data is refused", async () => {
    const errorsOf = async (formData: object) =>
      Object.keys((await send({ formData })).inputRequired.context.errors);
    expect(await errorsOf(halfFilled)).toEqual(
      expect.arrayContaining(["city", "zip", "email", "nickname", "floor", "contact.name"]),
    );
    const filled = {
      street: "3 Park",
      city: "Delft",
      zip: "26111",
      email: "a@b.nl",
      nickname: null,
      floor: 1,
      rent: "10",
      size: "s",
      contact: { name: "Ann" },
      rows: [],
      tags: [],
      spot: [1, 2],
      terms: false,
      phones: ["1"],
      links: [],
    };
    expect(await errorsOf(filled)).toEqual(["terms", "phones", "links"]);
    expect(got).toEqual([]);
  });
});
