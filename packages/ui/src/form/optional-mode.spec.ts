import { defineAnnotatedType } from "@atscript/typescript/utils";
import { afterEach, describe, expect, it } from "vitest";
import { OptionalScalars, RequiredPlainCat } from "../__tests__/fixtures/optional-mode.as";
import { RequiredMarker } from "../__tests__/fixtures/required-marker.as";
import { createFormDef } from "./create-form-def";
import {
  emptiedValue,
  getDefaultOptionalMode,
  resolveOptionalMode,
  setDefaultOptionalMode,
  type TOptionalMode,
} from "./optional-mode";
import type { FormFieldDef } from "./types";

const def = createFormDef(OptionalScalars);
const field = (path: string): FormFieldDef => {
  const f = def.fields.find((x) => x.path === path);
  if (!f) throw new Error(`no field ${path}`);
  return f;
};

afterEach(() => setDefaultOptionalMode("business"));

describe("resolveOptionalMode", () => {
  // WHY: the one precedence rule every optional field is offered by.
  it("annotation ▸ form ▸ app-wide default ▸ business", () => {
    expect(getDefaultOptionalMode()).toBe("business");
    expect(resolveOptionalMode(field("note"))).toBe("business");
    expect(resolveOptionalMode(field("note"), "technical")).toBe("technical");
    setDefaultOptionalMode("technical");
    expect(resolveOptionalMode(field("note"))).toBe("technical");
    expect(resolveOptionalMode(field("note"), "business")).toBe("business");
    // the field's own annotation wins both ways
    expect(resolveOptionalMode(field("bizNote"), "technical")).toBe("business");
    expect(resolveOptionalMode(field("bizNote"))).toBe("business");
    setDefaultOptionalMode("business");
    expect(resolveOptionalMode(field("techNote"), "business")).toBe("technical");
    expect(resolveOptionalMode(field("techNote"))).toBe("technical");
  });

  // WHY: the owner's rule — optional structures keep their Add / remove chrome.
  it("an object, array, tuple or union field (T | null included) is always technical", () => {
    for (const path of ["tags", "address", "pair", "either", "maybe"]) {
      expect([path, field(path).type, resolveOptionalMode(field(path), "business")]).toEqual([
        path,
        expect.stringMatching(/^(array|object|tuple|union)$/),
        "technical",
      ]);
    }
  });
});

describe("emptiedValue", () => {
  const edit = (path: string, mode: TOptionalMode = "business") =>
    emptiedValue(field(path), { mode, edit: true });

  // WHY: technical keeps today's "emptied = unset"; a create form omits the key so defaults apply.
  it("technical, or a business create form: undefined", () => {
    for (const path of ["note", "qty", "active", "status", "authorId", "errorCode", "due"]) {
      expect(edit(path, "technical"), path).toBeUndefined();
      expect(emptiedValue(field(path), { mode: "business", edit: false }), path).toBeUndefined();
    }
  });

  // WHY: a business edit form writes an empty value the server accepts, so an update clears the field.
  it('business edit: "" for plain text, null where the type rejects "" (A1), false for a boolean', () => {
    expect(edit("note")).toBe("");
    expect(edit("memo")).toBe("");
    expect(edit("code")).toBeNull(); // @expect.pattern
    expect(edit("email")).toBeNull(); // string.email
    expect(edit("nick")).toBeNull(); // @expect.minLength 1
    expect(edit("country")).toBeNull(); // optional + @meta.required
    expect(edit("qty")).toBeNull();
    expect(edit("price")).toBeNull();
    expect(edit("due")).toBeNull();
    expect(edit("status")).toBeNull(); // a literal union select
    expect(edit("authorId")).toBeNull(); // a number key
    expect(edit("errorCode")).toBeNull(); // a string key: "" would break the FK
    expect(edit("active")).toBe(false);
  });

  // WHY: a foreign key whose target has no `/http` path renders as plain text; "" is no key either.
  it('a string foreign key without value help: null on a business edit form, "" when required', () => {
    expect([field("catId").type, field("catId").valueHelpInfo]).toEqual(["text", undefined]);
    expect(edit("catId")).toBeNull();
    expect(emptiedValue(field("catId"), { mode: "business", edit: false })).toBeUndefined();
    const required = createFormDef(RequiredPlainCat).fields[0]!;
    expect(emptiedValue(required, { mode: "business", edit: true })).toBe("");
  });

  // WHY: an empty set-only input means "keep the secret", never "clear it".
  it("a set-only (@db.writeOnly) field is undefined in every mode", () => {
    expect(edit("secret")).toBeUndefined();
    expect(edit("secret", "technical")).toBeUndefined();
  });

  // WHY: an edit form's emptied `""` would overwrite the stored secret; a new row needs one.
  it("a required set-only field is undefined where the form keeps the stored value", () => {
    const secret = defineAnnotatedType()
      .designType("string")
      .annotate("db.writeOnly" as never, true as never);
    const type = defineAnnotatedType("object").prop("secret", secret.$type).$type;
    const required = createFormDef(type).fields[0]!;
    expect(emptiedValue(required, { edit: true, kept: true })).toBeUndefined();
    expect(emptiedValue(required, { edit: true })).toBe("");
  });

  // WHY: required fields keep today's emptied values (text / string key "", else null).
  it('required: text "", number null, string key "", number key null', () => {
    for (const editForm of [false, true]) {
      const of = (path: string) => emptiedValue(field(path), { mode: "business", edit: editForm });
      expect(of("title")).toBe("");
      expect(of("pages")).toBeNull();
      expect(of("reqCode")).toBe("");
      expect(of("reqAuthor")).toBeNull();
    }
  });

  // WHY: a checkbox is unchecked, never emptied — a required boolean's emptied value is `false`
  // (it was `null`, which the validator refuses: the required marker read it as required).
  it("a required boolean empties to false", () => {
    const active = createFormDef(RequiredMarker).fields.find((f) => f.path === "active")!;
    for (const edit of [false, true]) {
      expect(emptiedValue(active, { mode: "business", edit })).toBe(false);
      expect(emptiedValue(active, { mode: "technical", edit })).toBe(false);
    }
  });

  // WHY: `long` (atscript >= 0.2.31) renders as a text input but its value is an integer — "" is none.
  it("a long field (a text input) empties to null, never an empty string", () => {
    const long = (optional: boolean) => {
      const h = defineAnnotatedType().designType("long" as never);
      if (optional) h.optional();
      const prop = h.$type;
      return { path: "n", prop, type: "text", phantom: false, name: "n" } as FormFieldDef;
    };
    expect(emptiedValue(long(true), { mode: "business", edit: true })).toBeNull();
    expect(emptiedValue(long(true), { mode: "business", edit: false })).toBeUndefined();
    expect(emptiedValue(long(false), { mode: "business", edit: true })).toBeNull();
  });
});
