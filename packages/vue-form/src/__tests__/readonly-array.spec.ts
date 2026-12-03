import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { DOMWrapper } from "@vue/test-utils";
import { defineAnnotatedType } from "@atscript/typescript/utils";
import {
  createFormDef,
  type FormArrayFieldDef,
  type FormFieldDef,
  type FormTupleFieldDef,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { defineComponent, h, nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsArray, type UseAsArrayReturn } from "../composables/use-as-array";
import { useAsOptionalField } from "../composables/use-as-optional-field";
import { useAsTuple, type UseAsTupleReturn } from "../composables/use-as-tuple";
import { useAsUnion, type UseAsUnionReturn } from "../composables/use-as-union";
import type { TAsComponentProps } from "../components/types";
import {
  arrayType,
  fieldOf,
  mountForm,
  numberProp,
  objectType,
  sectionOf,
  stringProp,
  tupleType,
  unionType,
} from "./helpers";

beforeAll(() => {
  installDynamicResolver();
});

// A read-only array still offered Add / remove × / Clear (only `disabled`
// reached `useAsArray`), and its items rendered editable. It is locked like a
// disabled array now, and its lock reaches every field inside it — items,
// nested objects and arrays, union and tuple members.

async function mountArrays() {
  const { ReadonlyArrays } = await import("./fixtures/readonly-forms.as");
  return mountForm(ReadonlyArrays, {
    initialValue: {
      tags: ["a", "b"],
      lines: [{ name: "n", codes: ["x"], kind: "a" }],
      notes: ["m"],
      contacts: [{ email: "e@x.io" }],
      point: [1, 2],
      open: ["o"],
    },
  });
}

/** The section's own Clear button: its header comes before any nested one. */
const clearOf = (section: DOMWrapper<Element>) => section.find(".as-optional-clear");
/** The section's own Add button: its row comes after the items (and their nested arrays). */
const addOf = (section: DOMWrapper<Element>) => section.findAll(".as-array-add-btn").at(-1)!;

describe("a read-only array cannot be added to, removed from or cleared", () => {
  it("Add and Clear are disabled and do nothing; no item has a remove ×", async () => {
    const { wrapper, formData } = await mountArrays();
    await nextTick();
    const tags = sectionOf(wrapper, "Tags");

    const add = addOf(tags);
    expect(add.attributes("disabled")).toBeDefined();
    await add.trigger("click");
    const clear = clearOf(tags);
    expect(clear.text()).toBe("Clear");
    expect(clear.attributes("disabled")).toBeDefined();
    await clear.trigger("click");
    expect(tags.findAll("button.as-field-remove-btn")).toHaveLength(0);
    await nextTick();
    expect(formData.value.tags).toEqual(["a", "b"]);
  });

  it("a read-only optional array has no unset × either", async () => {
    const { wrapper, formData } = await mountArrays();
    await nextTick();
    const notes = sectionOf(wrapper, "Notes");
    expect(notes.findAll("button.as-field-remove-btn")).toHaveLength(0);
    expect(addOf(notes).attributes("disabled")).toBeDefined();
    expect(formData.value.notes).toEqual(["m"]);
  });

  it("an array of objects: no add, no remove × on its rows or their nested arrays", async () => {
    const { wrapper, formData } = await mountArrays();
    await nextTick();
    const lines = sectionOf(wrapper, "Lines");
    expect(addOf(lines).attributes("disabled")).toBeDefined();
    expect(lines.findAll("button.as-field-remove-btn")).toHaveLength(0);
    const codes = sectionOf(wrapper, "Codes");
    expect(addOf(codes).attributes("disabled")).toBeDefined();
    expect(clearOf(codes).attributes("disabled")).toBeDefined();
    await addOf(codes).trigger("click");
    await nextTick();
    expect(formData.value.lines).toEqual([{ name: "n", codes: ["x"], kind: "a" }]);
  });
});

describe("the items of a read-only array render read-only", () => {
  it("scalar items are read-only inputs", async () => {
    const { wrapper } = await mountArrays();
    await nextTick();
    const inputs = sectionOf(wrapper, "Tags").findAll<HTMLInputElement>("input");
    expect(inputs.map((i) => i.element.value)).toEqual(["a", "b"]);
    for (const input of inputs) expect(input.attributes("readonly")).toBeDefined();
  });

  it("object rows and everything nested in them are read-only", async () => {
    const { wrapper } = await mountArrays();
    await nextTick();
    const lines = sectionOf(wrapper, "Lines");
    // name, the nested `codes` item, and the `kind` dropdown (a read-only input, no <select>)
    const inputs = lines.findAll<HTMLInputElement>("input:not([type=hidden])");
    expect(inputs.map((i) => i.element.value)).toEqual(["n", "x", "a"]);
    for (const input of inputs) expect(input.attributes("readonly")).toBeDefined();
    expect(lines.find("select").exists()).toBe(false);
  });

  it("union items cannot switch variant; tuple positions are read-only", async () => {
    const { wrapper } = await mountArrays();
    await nextTick();
    const contacts = sectionOf(wrapper, "Contacts");
    expect(contacts.find(".as-variant-trigger").attributes("disabled")).toBeDefined();
    expect(contacts.find("input").attributes("readonly")).toBeDefined();
    const point = sectionOf(wrapper, "Point");
    const positions = point.findAll("input");
    expect(positions).toHaveLength(2);
    for (const input of positions) expect(input.attributes("readonly")).toBeDefined();
  });
});

describe("an array read-only by a fn", () => {
  it("its items follow it as it changes", async () => {
    const { DynamicReadonlyArray } = await import("./fixtures/readonly-forms.as");
    const { wrapper, formData } = mountForm(DynamicReadonlyArray, {
      initialValue: { locked: true, tags: ["a"] },
    });
    await nextTick();
    const tags = () => sectionOf(wrapper, "Tags");
    expect(tags().find("input").attributes("readonly")).toBeDefined();
    expect(addOf(tags()).attributes("disabled")).toBeDefined();
    expect(tags().findAll("button.as-field-remove-btn")).toHaveLength(0);

    formData.value.locked = false;
    await nextTick();
    expect(tags().find("input").attributes("readonly")).toBeUndefined();
    expect(addOf(tags()).attributes("disabled")).toBeUndefined();
    expect(tags().findAll("button.as-field-remove-btn")).toHaveLength(1);
  });
});

describe("a disabled array's items are disabled", () => {
  it("disables the item inputs and shows no remove ×", async () => {
    const { DisabledArray } = await import("./fixtures/readonly-forms.as");
    const { wrapper } = mountForm(DisabledArray, { initialValue: { tags: ["a"] } });
    await nextTick();
    const tags = sectionOf(wrapper, "Tags");
    expect(tags.find("input").attributes("disabled")).toBeDefined();
    expect(tags.findAll("button.as-field-remove-btn")).toHaveLength(0);
    expect(addOf(tags).attributes("disabled")).toBeDefined();
  });
});

describe("an editable array is unchanged", () => {
  it("adds, removes and clears; its items are editable", async () => {
    const { wrapper, formData } = await mountArrays();
    await nextTick();
    const open = sectionOf(wrapper, "Open");
    expect(open.find("input").attributes("readonly")).toBeUndefined();

    await addOf(open).trigger("click");
    await nextTick();
    expect(formData.value.open).toEqual(["o", ""]);

    const removes = open.findAll("button.as-field-remove-btn");
    expect(removes).toHaveLength(2);
    await removes[0]!.trigger("click");
    await nextTick();
    expect(formData.value.open).toEqual([""]);

    await clearOf(open).trigger("click");
    await nextTick();
    expect(formData.value.open).toEqual([]);
  });
});

describe("a custom array renderer is locked without passing anything", () => {
  // `useAsArray(field)` defaults its lock to the state AsField hands down: the
  // array's own disabled / read-only flag, or a parent's.
  const arrays = new Map<string, UseAsArrayReturn>();
  const CustomArray = defineComponent({
    props: ["field"],
    setup(props) {
      const field = props.field as FormArrayFieldDef;
      arrays.set(field.path, useAsArray(field));
      return () => h("div", { class: "custom-array" });
    },
  });
  const types = { ...createDefaultTypes(), array: CustomArray };
  const strings = (label: string, meta?: Record<string, unknown>) =>
    arrayType(stringProp(), { "meta.label": label, ...meta });

  async function expectLocked(path: string, value: () => unknown) {
    const arr = arrays.get(path)!;
    expect(arr.canAdd.value).toBe(false);
    expect(arr.canRemove.value).toBe(false);
    arr.addItem();
    arr.removeItem(0);
    arr.clear();
    await nextTick();
    expect(value()).toEqual(["a"]);
  }

  it("inside a read-only object, and when read-only or disabled itself", async () => {
    arrays.clear();
    const type = objectType({
      box: objectType({ items: strings("Items") }, { "meta.label": "Box", "meta.readonly": true }),
      own: strings("Own", { "meta.readonly": true }),
      off: strings("Off", { "ui.form.disabled": true }),
      free: strings("Free"),
    });
    const { formData } = mountForm(type, {
      types,
      initialValue: { box: { items: ["a"] }, own: ["a"], off: ["a"], free: ["a"] },
    });
    await nextTick();
    await expectLocked("items", () => formData.value.box.items);
    await expectLocked("own", () => formData.value.own);
    await expectLocked("off", () => formData.value.off);

    const free = arrays.get("free")!;
    expect(free.canAdd.value).toBe(true);
    free.addItem();
    await nextTick();
    expect(formData.value.free).toEqual(["a", ""]);
    free.clear();
    await nextTick();
    expect(formData.value.free).toEqual([]);
  });

  it("follows a fn-driven read-only flag", async () => {
    arrays.clear();
    const { DynamicReadonlyArray } = await import("./fixtures/readonly-forms.as");
    const { formData } = mountForm(DynamicReadonlyArray, {
      types,
      initialValue: { locked: true, tags: ["a"] },
    });
    await nextTick();
    expect(arrays.get("tags")!.canAdd.value).toBe(false);
    formData.value.locked = false;
    await nextTick();
    expect(arrays.get("tags")!.canAdd.value).toBe(true);
  });
});

/** Each group's data: a short required tuple, an optional tuple, a union holding text. */
const groupValue = () => ({ short: ["a"], opt: ["a", "b"], pick: "a" });
/** An optional field set, one unset. */
const optionalValue = () => ({ set: "x" });

// WHY: `useAsTuple`'s clear / fill and `useAsUnion`'s variant switch ignored the lock
// `useAsArray` honours — a custom renderer could change a read-only tuple or union.
describe("a custom tuple or union renderer is locked without passing anything", () => {
  const tuples = new Map<string, UseAsTupleReturn>();
  const unions = new Map<string, UseAsUnionReturn>();
  // keyed by the absolute path AsField hands its component
  const CustomTuple = defineComponent({
    props: ["field", "path"],
    inheritAttrs: false,
    setup(props) {
      tuples.set(props.path as string, useAsTuple(props.field as FormTupleFieldDef));
      return () => h("div", { class: "custom-tuple" });
    },
  });
  const CustomUnion = defineComponent({
    props: ["field", "model", "path"],
    inheritAttrs: false,
    setup(props) {
      unions.set(props.path as string, useAsUnion(props as TAsComponentProps));
      return () => h("div", { class: "custom-union" });
    },
  });
  const types = { ...createDefaultTypes(), tuple: CustomTuple, union: CustomUnion };
  it("inside a read-only object, and when read-only or disabled itself", async () => {
    tuples.clear();
    unions.clear();
    const fields = (meta?: Record<string, unknown>) => ({
      short: tupleType([stringProp(), stringProp()], meta),
      opt: tupleType([stringProp(), stringProp()], meta, true),
      pick: unionType([stringProp(), numberProp()], meta),
    });
    const type = objectType({
      box: objectType(fields(), { "meta.label": "Box", "meta.readonly": true }),
      own: objectType(fields({ "meta.readonly": true })),
      off: objectType(fields({ "ui.form.disabled": true })),
      free: objectType(fields()),
    });
    const { formData } = mountForm(type, {
      types,
      initialValue: { box: groupValue(), own: groupValue(), off: groupValue(), free: groupValue() },
    });
    await nextTick();
    for (const name of ["box", "own", "off"]) {
      // a locked required tuple is not filled on mount either
      expect(formData.value[name]).toEqual(groupValue());
      tuples.get(`${name}.short`)!.fillMissing();
      tuples.get(`${name}.opt`)!.clear();
      unions.get(`${name}.pick`)!.changeVariant(1);
      await nextTick();
      expect(formData.value[name]).toEqual(groupValue());
    }

    expect(formData.value.free.short).toEqual(["a", ""]);
    tuples.get("free.opt")!.clear();
    unions.get("free.pick")!.changeVariant(1);
    await nextTick();
    expect(formData.value.free.opt).toBeUndefined();
    expect(typeof formData.value.free.pick).toBe("number");
  });
});

// WHY: a required tuple is padded on mount unless locked — and one whose lock lifted after mount
// (a fn-driven read-only flag, its own or a parent's) was never padded.
describe("a required tuple is padded when its lock lifts", () => {
  it("its own lock or an enclosing field's", async () => {
    const lockedBy = { "ui.form.fn.readonly": "(v, data) => data.locked" };
    const pair = (meta?: Record<string, unknown>) => tupleType([stringProp(), stringProp()], meta);
    const type = objectType({
      locked: defineAnnotatedType().designType("boolean").$type,
      own: pair(lockedBy),
      box: objectType({ inner: pair() }, { "meta.label": "Box", ...lockedBy }),
    });
    const { formData } = mountForm(type, {
      initialValue: { locked: true, own: ["a"], box: { inner: ["b"] } },
    });
    await nextTick();
    expect(formData.value.own).toEqual(["a"]);
    expect(formData.value.box.inner).toEqual(["b"]);
    formData.value.locked = false;
    await nextTick();
    expect(formData.value.own).toEqual(["a", ""]);
    expect(formData.value.box.inner).toEqual(["b", ""]);
  });
});

// WHY: `useAsOptionalField`'s toggle — AsField's `onToggleOptional` — wrote through an enclosing
// field's lock: a custom control could switch a field of a read-only object on or off.
describe("a custom control cannot switch a locked optional field on or off", () => {
  const toggles = new Map<string, Array<(on: boolean) => void>>();
  const CustomText = defineComponent({
    props: ["field", "path", "onToggleOptional"],
    inheritAttrs: false,
    setup(props) {
      const own = useAsOptionalField(props.field as FormFieldDef).toggle;
      toggles.set(props.path as string, [props.onToggleOptional as (on: boolean) => void, own]);
      return () => h("div");
    },
  });
  const optionalText = () => defineAnnotatedType().designType("string").optional().$type;

  it("inside a read-only or disabled object; an editable one toggles", async () => {
    toggles.clear();
    const group = (meta: Record<string, unknown>) =>
      objectType({ set: optionalText(), unset: optionalText() }, { "meta.label": "G", ...meta });
    const type = objectType({
      ro: group({ "meta.readonly": true }),
      off: group({ "ui.form.disabled": true }),
      free: group({}),
    });
    const { formData } = mountForm(type, {
      types: { ...createDefaultTypes(), text: CustomText },
      initialValue: { ro: optionalValue(), off: optionalValue(), free: optionalValue() },
    });
    await nextTick();
    for (const name of ["ro", "off"]) {
      for (const toggle of toggles.get(`${name}.set`)!) toggle(false);
      for (const toggle of toggles.get(`${name}.unset`)!) toggle(true);
      await nextTick();
      expect(formData.value[name]).toEqual(optionalValue());
    }
    const [prop, own] = toggles.get("free.set")!;
    prop(false);
    expect(formData.value.free.set).toBeUndefined();
    own(true);
    expect(formData.value.free.set).toBe("");
  });
});

describe("a form nested in a locked field's custom component starts unlocked", () => {
  it("its fields are editable inside a read-only object", async () => {
    const inner = objectType({ name: stringProp({ "meta.label": "Inner name" }) });
    const innerDef = createFormDef(inner);
    const innerData = reactive({ value: { name: "x" } });
    const Nested = defineComponent({
      setup: () => () =>
        h(AsForm as never, { def: innerDef, formData: innerData, types: createDefaultTypes() }),
    });
    const type = objectType({
      box: objectType(
        { title: stringProp({ "meta.label": "Title" }) },
        { "meta.label": "Box", "meta.readonly": true, "ui.form.component": "Nested" },
      ),
      outer: objectType(
        { title: stringProp({ "meta.label": "Outer title" }) },
        { "meta.label": "Outer", "meta.readonly": true },
      ),
    });
    const { wrapper } = mountForm(type, {
      components: { Nested },
      initialValue: { box: { title: "t" }, outer: { title: "o" } },
    });
    await nextTick();
    // the outer lock still reaches the outer form's own fields
    expect(fieldOf(wrapper, "Outer title").find("input").attributes("readonly")).toBeDefined();
    const name = fieldOf(wrapper, "Inner name").find("input");
    expect(name.attributes("readonly")).toBeUndefined();
    expect(name.attributes("disabled")).toBeUndefined();
  });
});
