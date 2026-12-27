import { describe, expect, it } from "vitest";
import {
  ErrorForm,
  PlainUnion,
  StripDefaults,
  StripForm,
} from "../__tests__/fixtures/unknown-props.as";
import { createFormDef } from "./create-form-def";
import { createFormData, detectUnionVariant } from "./path-utils";
import type { FormUnionFieldDef } from "./types";
import { createFieldValidator, getFormValidator } from "./validate";

/** A write to it throws, at any depth: a check that changes the data cannot stay unseen. */
function frozen<T>(value: T): T {
  if (value !== null && typeof value === "object") Object.values(value).forEach(frozen);
  return Object.freeze(value);
}

/** Valid data with one field more in every object. */
const stored = () => ({
  title: "Order",
  extra: 0,
  details: { method: "post", extra: 1, place: { city: "Rome", extra: 2 } },
  items: [
    { sku: "A1", extra: 3 },
    { sku: "B2", extra: 4 },
  ],
  pay: { card: "4242", extra: 5 },
});

const def = createFormDef(StripForm);
const field = (path: string) => def.fields.find((f) => f.path === path)!;
const { unionVariants } = field("pay") as FormUnionFieldDef;

// WHY: a model may say that the server takes unknown fields out of an object. The checks of a form
// did so too, in the data of the form, so what the user never saw was gone from what is submitted.
describe("a check never changes the data (`@expect.unknownProps 'strip'`)", () => {
  it("of the whole form: an object, one in it, one in a list, one of a union", () => {
    const validate = getFormValidator(def);
    const data = frozen(stored());
    expect(validate({ data })).toEqual({});
    expect(validate({ data: validate.normalize(data) })).toEqual({});

    const wrong = frozen({
      ...stored(),
      title: "",
      items: [{ sku: "A", extra: 3 }],
      pay: { card: "1", extra: 5 },
    });
    expect(Object.keys(validate({ data: wrong })).sort()).toEqual(["items.0.sku", "pay", "title"]);
  });

  it("of one field, with and without the fields in it", () => {
    const data = frozen(stored()) as Record<string, any>;
    for (const path of ["details", "items", "pay"]) {
      const { prop } = field(path);
      expect(createFieldValidator(prop)(data[path])).toBe(true);
      expect(createFieldValidator(prop, { rootOnly: true })(data[path])).toBe(true);
    }
  });

  it("of the variant of a union", () => {
    expect(detectUnionVariant(frozen({ card: "4242", extra: 1 }), unionVariants)).toBe(0);
    expect(detectUnionVariant(frozen({ iban: "DE1", extra: 1 }), unionVariants)).toBe(1);
    // valid for none: the one that fits best
    expect(detectUnionVariant(frozen({ card: "1", extra: 1 }), unionVariants)).toBe(0);
  });

  it("of a default value", () => {
    const details = frozen({ method: "post", extra: 1 });
    const pay = frozen({ iban: "DE1", extra: 1 });
    const values: Record<string, unknown> = { details, pay };
    const built = createFormData(StripDefaults, (_prop, path) => values[path]);
    expect(built.value).toEqual({ details, pay });
    expect(createFormData(StripDefaults).value).toEqual({ details, pay });
  });
});

describe("a form judges unknown fields by its own option", () => {
  const data = frozen({ title: "Order", extra: 0, details: { method: "post", extra: 1 } });

  it("they are no error, whatever the model says", () => {
    expect(getFormValidator(createFormDef(ErrorForm))({ data })).toEqual({});
  });

  // WHY: the field of a union said "does not match" while the user typed, and the submit went through.
  it("a field judges as the submit does, in a union too", () => {
    const plain = createFormDef(PlainUnion);
    const contact = frozen({ address: "Rome 1", extra: 1 });
    const { prop } = plain.fields.find((f) => f.path === "contact")!;
    expect(createFieldValidator(prop)(contact)).toBe(true);
    expect(getFormValidator(plain)({ data: { contact } })).toEqual({});
  });

  it("an option of the caller counts at every level", () => {
    const validate = getFormValidator(createFormDef(ErrorForm), { unknownProps: "error" });
    expect(Object.keys(validate({ data })).sort()).toEqual(["details.extra", "extra"]);
  });
});
