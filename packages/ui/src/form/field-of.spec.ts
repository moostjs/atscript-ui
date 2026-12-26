import { describe, expect, expectTypeOf, it } from "vitest";
import { PhantomObject, SimpleObject } from "../__tests__/fixtures/create-form-def.as";
import type { PathsOrder } from "../__tests__/fixtures/field-paths.as";
import type { MutualA, TreeNode } from "../__tests__/fixtures/recursive.as";
import { createFormDef } from "./create-form-def";
import { fieldOf, type FieldPathOf, type FieldValueAt } from "./field-of";
import type { FormDef, FormFieldDef } from "./types";

describe("fieldOf", () => {
  it("finds a field by its name, with the type of its value", () => {
    const def = createFormDef(SimpleObject);
    const name = fieldOf(def, "name");
    expect(name).toBe(def.fields.find((field) => field.name === "name"));
    expectTypeOf(name).toEqualTypeOf<FormFieldDef<string>>();
    expectTypeOf(fieldOf(def, "age")).toEqualTypeOf<FormFieldDef<number>>();
  });

  it("says which fields there are when there is none of the name", () => {
    const def = createFormDef(SimpleObject);
    // @ts-expect-error -- the type has no such name
    const wrong = () => fieldOf(def, "nam");
    expect(wrong).toThrow('no field "nam", only "name", "age", "active"');
  });

  it("takes any name for a def whose type is not known, or without data", () => {
    const def: FormDef = createFormDef(PhantomObject);
    expect(fieldOf(def, "note").phantom).toBe(true);
    expect(() => fieldOf(def, "other")).toThrow('no field "other"');
  });

  // WHY: `shallowRef(createFormDef(A))` took no def of another form (0.1.239).
  it("keeps the type in a def that takes the place of any other", () => {
    let def = createFormDef(SimpleObject);
    const other = createFormDef(PhantomObject);
    expectTypeOf(other).toExtend<typeof def>();
    expectTypeOf(def).toExtend<typeof other>();
    expectTypeOf(def).toExtend<FormDef>();
    expectTypeOf<FormDef>().toExtend<typeof def>();
    expectTypeOf(def.__data).not.toBeAny();
    expectTypeOf(fieldOf(def, "age")).toEqualTypeOf<FormFieldDef<number>>();
    def = other;
    expect(def.fields).toBe(other.fields);
  });

  it("knows the value below an object without a section of its own", () => {
    type Order = { address?: { city: string } };
    const def = createFormDef(SimpleObject) as FormDef<Order>;
    const city = () => fieldOf(def, "address.city");
    expectTypeOf(city).returns.toEqualTypeOf<FormFieldDef<string>>();
    expect(city).toThrow('no field "address.city"');
  });
});

describe("the types of paths", () => {
  it("name every field to the end, through objects that may be missing and unions", () => {
    expectTypeOf<FieldPathOf<PathsOrder>>().toEqualTypeOf<
      | "status"
      | "stock"
      | "address"
      | "address.city"
      | "address.geo"
      | "address.geo.lat"
      | "billing"
      | "billing.zip"
      | "payment"
      | "payment.kind"
      | "payment.last4"
      | "payment.dueDays"
      | "lines"
    >();
    expectTypeOf<FieldValueAt<PathsOrder, "address.geo.lat">>().toEqualTypeOf<number>();
    expectTypeOf<FieldValueAt<PathsOrder, "billing.zip">>().toEqualTypeOf<string>();
    expectTypeOf<FieldValueAt<PathsOrder, "payment.kind">>().toEqualTypeOf<"card" | "invoice">();
    expectTypeOf<FieldValueAt<PathsOrder, "payment.last4">>().toEqualTypeOf<string>();
    // @ts-expect-error -- a misspelt field below another one
    const wrong: FieldPathOf<PathsOrder> = "address.ctiy";
    void wrong;
  });

  it("have an end in a type that contains itself: any text below the third level", () => {
    expectTypeOf<"parent.parent.name">().toExtend<FieldPathOf<TreeNode>>();
    expectTypeOf<"b.a.title">().toExtend<FieldPathOf<MutualA>>();
    expectTypeOf<"parent.parent.parent.any.thing">().toExtend<FieldPathOf<TreeNode>>();
    expectTypeOf<"parent.parent.nam">().not.toExtend<FieldPathOf<TreeNode>>();
    expectTypeOf<"children.name">().not.toExtend<FieldPathOf<TreeNode>>();
  });

  it("are any text where nothing is known", () => {
    expectTypeOf<FieldPathOf<unknown>>().toEqualTypeOf<string>();
    expectTypeOf<FieldPathOf<any>>().toEqualTypeOf<string>();
    expectTypeOf<FieldPathOf<Record<string, unknown>>>().toEqualTypeOf<string>();
    expectTypeOf<FieldValueAt<Record<string, unknown>, "a.b">>().toBeUnknown();
  });
});
