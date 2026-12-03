import { describe, expect, it } from "vitest";
import { DerivedRow } from "../__tests__/fixtures/create-form-def.as";
import { OptionalScalars } from "../__tests__/fixtures/optional-mode.as";
import { RequiredMarker } from "../__tests__/fixtures/required-marker.as";
import { createFormDef } from "./create-form-def";
import { emptiedValue, type TOptionalMode } from "./optional-mode";
import { createFieldValidator, isFieldRequired } from "./validate";
import { holdsFields, type FormFieldDef, type FormUnionFieldDef } from "./types";

const fieldsOf = (edit: boolean) =>
  createFormDef(RequiredMarker, edit ? { mode: "edit" } : undefined).fields;
const marked = (edit: boolean, mode: TOptionalMode = "business") =>
  fieldsOf(edit)
    .filter((f) => isFieldRequired(f, { mode, edit }))
    .map((f) => f.path);

describe("isFieldRequired (since 0.1.208)", () => {
  // WHY: the marker showed `@meta.required` only — a required number, date, reference or non-empty
  // array refuses what emptying leaves yet had no `*`; required text that takes "" needs none.
  it("marks a field whose emptied value the validator refuses", () => {
    const required = [
      "name", // @meta.required text refuses ""
      "email", // an e-mail refuses ""
      "code", // a pattern refuses ""
      "pages", // number: null
      "price", // decimal: null
      "seq", // long: null
      "due", // date text: null
      "at", // timestamp: null
      "status", // a selection: null
      "agreed", // @meta.required boolean refuses an unchecked box
      "authorId", // a number key: null
      "errorCode", // a string key picker: "" is no key
    ];
    // a required array is left with [] once every item is gone
    const structures = [
      "labels", // @expect.minLength 1 refuses []
    ];
    expect(marked(false)).toEqual([...required, ...structures]);
    expect(marked(false, "technical")).toEqual([...required, ...structures]);
    expect(marked(true, "technical")).toEqual([...required, ...structures]);
    // a business edit form: an optional field holds its empty value — `null` on @meta.required text
    expect(marked(true)).toEqual([...required, "country", ...structures]);
  });

  // WHY: plain required text takes "", a plain boolean an unchecked box, an optional field is
  // unset — none is refused, so none is marked.
  it("leaves unmarked what the validator takes emptied", () => {
    const unmarked = marked(true);
    for (const path of ["title", "memo", "active", "note", "qty", "flag"]) {
      expect(unmarked, path).not.toContain(path);
    }
  });

  // WHY: a phantom, server-owned or read-only field takes no input; an object or a tuple keeps
  // its fields / positions, and an array that takes [], an optional array and a union shown
  // without its variant are left with nothing refused — the marker must never show on them.
  it("never marks a phantom, derived, read-only, object, tuple, array taking [] or bare union", () => {
    for (const path of [
      "hint",
      "shown",
      "tags",
      "extras",
      "tag",
      "either",
      "remark",
      "maybe",
      "pair",
    ]) {
      expect(marked(true), path).not.toContain(path);
    }
    const derived = createFormDef(DerivedRow).fields.find((f) => f.path === "customerId")!;
    expect(derived.derived).toBe(true);
    expect(isFieldRequired(derived)).toBe(false);
    const pages = fieldsOf(false).find((f) => f.path === "pages")!;
    expect(isFieldRequired(pages, { readonly: true })).toBe(false);
    const shown = fieldsOf(false).find((f) => f.path === "shown")!;
    expect(isFieldRequired(shown, { readonly: false })).toBe(true);
  });

  // WHY: the marker is the validator's verdict, not a table of types — this pins it to the
  // field validator across every leaf field × optional mode × create / edit form.
  it("equals the field validator's verdict on the emptied value", () => {
    const leaf = (f: FormFieldDef) =>
      !f.phantom && !f.derived && !f.prop.metadata.has("meta.readonly") && !holdsFields(f);
    let compared = 0;
    for (const type of [RequiredMarker, OptionalScalars]) {
      for (const edit of [false, true]) {
        const def = createFormDef(type, edit ? { mode: "edit" } : undefined);
        for (const f of def.fields.filter(leaf)) {
          for (const mode of ["business", "technical"] as const) {
            const emptied = emptiedValue(f, { mode, edit });
            const refused =
              emptied !== undefined &&
              createFieldValidator(f.prop, { picker: f.picker })(emptied) !== true;
            expect([f.path, mode, edit, isFieldRequired(f, { mode, edit })]).toEqual([
              f.path,
              mode,
              edit,
              refused,
            ]);
            compared++;
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(100);
  });

  // WHY: `@meta.required x: string | null` lost its `*`: a union was never marked by its variant.
  it("marks a required union by its shown variant", () => {
    const union = (path: string) =>
      fieldsOf(false).find((f) => f.path === path) as FormUnionFieldDef;
    const variant = (path: string, i: number) => union(path).unionVariants[i]!.itemField!;
    // @meta.required on `string | null`: the string variant empties to "", refused
    expect(isFieldRequired(union("remark"), { variant: variant("remark", 0) })).toBe(true);
    // `string | number`: "" is a string, null is neither
    expect(isFieldRequired(union("either"), { variant: variant("either", 0) })).toBe(false);
    expect(isFieldRequired(union("either"), { variant: variant("either", 1) })).toBe(true);
    // an optional union is unset when emptied; a read-only one takes no input
    expect(isFieldRequired(union("maybe"), { variant: variant("maybe", 1) })).toBe(false);
    expect(
      isFieldRequired(union("either"), { variant: variant("either", 1), readonly: true }),
    ).toBe(false);
  });
});
