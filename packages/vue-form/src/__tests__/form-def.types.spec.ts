// Type-level checks: where an app keeps the defs of several forms. Each of them compiled when a def
// did not know the type of its data.
import { ref, shallowRef } from "vue";
import { createFormDef, fieldOf, type FormDef } from "@atscript/ui";
import { describe, expect, expectTypeOf, it } from "vitest";
import { createAsFormDef } from "../index";
import { RefClearForm, RefOtherForm } from "./fixtures/ref-forms.as";

describe("defs of different forms", () => {
  const a = createFormDef(RefClearForm);
  const b = createFormDef(RefOtherForm);
  const plain: FormDef = a;

  it("go into one ref", () => {
    const shallow = shallowRef(createFormDef(RefClearForm));
    shallow.value = createFormDef(RefOtherForm);
    shallow.value = plain;
    const deep = ref(createFormDef(RefClearForm));
    deep.value = createFormDef(RefOtherForm);
    deep.value = plain;
    const declared = ref<FormDef>(a);
    declared.value = b;
    const later = shallowRef<FormDef | null>(null);
    later.value = b;
    const made = shallowRef(createAsFormDef(RefClearForm).def);
    made.value = createAsFormDef(RefOtherForm).def;
    expect(shallow.value).toBe(plain);
  });

  it("go into one variable, collection and parameter", () => {
    let def = createFormDef(RefClearForm);
    def = createFormDef(RefOtherForm);
    def = plain;
    const byName = new Map([["a", a]]);
    byName.set("b", b);
    const both = new Map([
      ["a", a],
      ["b", b],
    ]);
    const record: Record<string, FormDef> = { a, b };
    const list = [a];
    list.push(b, plain);
    const names = (of: FormDef) => of.fields.map((field) => field.name);
    const ofA: (of: typeof a) => string[] = names;
    const pick = (first: boolean) => (first ? a : b);
    expect([names(b), names(pick(false)), ofA(a).length, record.a, both.size, def]).toEqual([
      ["owner"],
      ["owner"],
      a.fields.length,
      byName.get("a"),
      list.length - 1,
      list[2],
    ]);
  });
});

it("`fieldOf` knows the fields of a def in a ref", () => {
  const def = shallowRef(createFormDef(RefClearForm));
  expectTypeOf(fieldOf(def.value, "categoryId").__value).toEqualTypeOf<number | undefined>();
  // @ts-expect-error -- the type has no such name
  expect(() => fieldOf(def.value, "wrong")).toThrow('no field "wrong"');
});
