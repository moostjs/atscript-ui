import { afterEach, describe, it, expect } from "vitest";
import {
  createFormData,
  createFormDef,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
} from "@atscript/ui";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, reactive, ref, toRaw } from "vue";
import AsField from "../components/as-field.vue";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsField } from "../composables/use-as-field";
import { useAsForm } from "../composables/use-as-form";
import {
  defineAnnotatedType,
  serializeAnnotatedType,
  type TAtscriptAnnotatedType,
} from "@atscript/typescript/utils";
import { mountForm, objectType, stringProp } from "./helpers";

// Since 0.1.177 a form reset gives the form the data it has when first
// prepared empty — `createFormData`, the preparation `createAsFormDef` seeds a
// form with — instead of writing `""` into every non-optional scalar field,
// which put a string into number / boolean / select / date fields (a type
// error on submit) and left added array rows and switched-on optional
// structures in place. Since 0.1.196 `revert()` (second describe) writes the
// change-tracking baseline instead, with the same remount and error clearing.

type Wrapper = ReturnType<typeof mountForm>["wrapper"];

/** `{ name: string; shipping?: { city: string; country: string } }` — `shipping` unlabelled, so its leaves are flattened into the form's fields. */
function optionalInline() {
  const shipping = defineAnnotatedType("object")
    .prop("city", stringProp())
    .prop("country", stringProp());
  shipping.optional();
  return objectType({ name: stringProp(), shipping: shipping.$type });
}

async function load() {
  const { ResetForm } = await import("./fixtures/reset-forms.as");
  return ResetForm;
}

/** The field labelled `label` (its required marker aside). */
function fieldOf(wrapper: Wrapper, label: string) {
  const field = wrapper.findAll(".as-default-field").find(
    (f) =>
      f
        .find(".as-field-label")
        .text()
        .replace(/\s*\*$/, "") === label,
  );
  if (!field) throw new Error(`no field labelled ${label}`);
  return field;
}

/** The error a field displays (`""` when none — the footer row is then not rendered). */
function errorOf(wrapper: Wrapper, label: string): string {
  const slot = fieldOf(wrapper, label).find(".as-error-slot");
  return slot.exists() ? slot.text() : "";
}

/** Switch the form's union to the variant labelled `label` through its picker. */
async function pickVariant(
  wrapper: { find: Wrapper["find"]; findAll: Wrapper["findAll"] },
  label: string,
) {
  await wrapper.find(".as-variant-trigger").trigger("click");
  await nextTick();
  const item = wrapper.findAll(".as-dropdown-item").find((b) => b.text().includes(label));
  await item!.trigger("click");
  await nextTick();
}

/** A stored `ResetForm` row: every field filled, none at its new-form value. */
const storedRecord = () => ({
  count: 12,
  active: true,
  status: "done",
  priority: "low",
  due: "2026-01-02",
  title: "Stored",
  optTitle: "Stored too",
  name: "Stored name",
  seats: 2,
  address: { street: "Old St", zip: 1 },
  lines: [{ sku: "S-1", qty: 1 }],
  point: [5, 6],
  contact: { email: "a@b.c" },
});

/** The `resetting` field component of `ResetCustomForm`: registers `resetValue: ""`. */
const Resetting = defineComponent({
  inheritAttrs: false,
  props: { model: { type: Object, required: true }, path: { type: String, required: true } },
  setup(props) {
    const model = props.model as { value: unknown };
    useAsField({
      getValue: () => model.value,
      setValue: (v) => {
        model.value = v;
      },
      path: () => props.path,
      resetValue: "",
    });
    return () => h("input", { class: "resetting", value: model.value });
  },
});

/** Edit every kind of field the way a user would end up: values typed, rows added, optional parts switched on. */
async function editEverything(wrapper: Wrapper, formData: { value: Record<string, any> }) {
  await wrapper.find<HTMLInputElement>('input[name="count"]').setValue("7");

  // Two rows added with the array's own button.
  const add = wrapper.find(".as-array-add-btn");
  await add.trigger("click");
  await add.trigger("click");

  // The optional union switched on through its placeholder (Phone variant).
  const contact = wrapper.findAll(".as-object-empty-add").find((b) => b.text().includes("Contact"));
  await contact!.trigger("click");
  await nextTick();
  const phone = wrapper.findAll(".as-dropdown-item").find((b) => b.text().includes("Phone"));
  await phone!.trigger("click");
  await nextTick();

  Object.assign(formData.value, {
    active: true,
    status: "done",
    priority: "high",
    due: "2026-11-21",
    title: "Changed",
    optCount: 3,
    optActive: false,
    optStatus: "done",
    optDue: "2026-12-01",
    optTitle: "Set",
    name: "Renamed",
    seats: 9,
    greeting: "Hi",
    address: { street: "Main St", zip: 12345 },
    extra: { note: "On" },
    point: [1, 2],
  });
  formData.value.contact.phone = "+1 555";
  formData.value.lines[0].sku = "A-1";
  await nextTick();
}

describe("form reset (since 0.1.177)", () => {
  it("drops an optional inline object a new form lacks (no `{}` left behind)", async () => {
    const { wrapper, formData } = mountForm(optionalInline(), {
      initialValue: { name: "a", shipping: { city: "Paris", country: "FR" } },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;

    await vm.reset();

    expect("shipping" in formData.value).toBe(false);
  });

  it("returns every field to the value a freshly prepared empty form holds, and the form is clean", async () => {
    const ResetForm = await load();
    const prepared = createFormData(ResetForm).value;
    const { wrapper, formData } = mountForm(ResetForm, { trackChanges: true });
    const vm = wrapper.vm as unknown as AsFormExposed;
    await nextTick();
    expect(toRaw(formData.value)).toStrictEqual(prepared);

    await editEverything(wrapper, formData);
    expect(formData.value.lines).toHaveLength(2);
    expect(formData.value.contact).toEqual({ phone: "+1 555" });
    expect(vm.isDirty).toBe(true);

    await vm.reset();

    // Annotation defaults are back, optional fields (and the switched-on
    // optional object / union) are absent again, added rows are gone.
    expect(toRaw(formData.value)).toStrictEqual(prepared);
    expect(formData.value).toMatchObject({ name: "Untitled", seats: 4, greeting: "Hello" });
    expect("optCount" in formData.value).toBe(false);
    expect("extra" in formData.value).toBe(false);
    expect("contact" in formData.value).toBe(false);
    expect(formData.value.lines).toEqual([]);

    expect(vm.isDirty).toBe(false);
    expect(vm.changes).toEqual([]);
    expect(vm.getPatch()).toEqual({});

    // The rendered form follows: no row editors, the union is back to its "Add" placeholder.
    expect(wrapper.findAll('input[name="sku"]')).toHaveLength(0);
    expect(wrapper.findAll(".as-object-empty-add").some((b) => b.text().includes("Contact"))).toBe(
      true,
    );
  });

  it("a required number holds 0 after reset, never an empty string — the reset form passes validation", async () => {
    const ResetForm = await load();
    const { wrapper, formData } = mountForm(ResetForm, { trackChanges: true });
    const vm = wrapper.vm as unknown as AsFormExposed;
    await wrapper.find<HTMLInputElement>('input[name="count"]').setValue("42");
    expect(formData.value.count).toBe(42);

    await vm.reset();

    expect(formData.value.count).toBe(0);
    expect(formData.value.active).toBe(false);
    expect(formData.value.status).toBe("draft");
    expect(ResetForm.validator().validate(formData.value, true)).toBe(true);
  });

  it("clears the errors and touched state of the edited fields", async () => {
    const ResetForm = await load();
    const { wrapper } = mountForm(ResetForm);
    const vm = wrapper.vm as unknown as AsFormExposed;
    await wrapper.find<HTMLInputElement>('input[name="count"]').setValue("500");
    await nextTick();
    expect(errorOf(wrapper, "Count")).not.toBe("");

    await vm.reset();
    await nextTick();
    expect(errorOf(wrapper, "Count")).toBe("");

    // A later submit validates the reset data — no stale error comes back.
    vm.submit();
    await nextTick();
    expect(wrapper.findAll(".as-error-slot").filter((e) => e.text() !== "")).toHaveLength(0);
  });

  // `reset()` restores the type defaults (docs/forms/validation.md), not the
  // loaded record: an edit form loaded from a stored row resets to an empty
  // form, the same as a create form.
  it("on an edit form loaded from a record, reset goes to the empty form, not back to the record", async () => {
    const ResetForm = await load();
    const record = storedRecord();
    const { wrapper, formData } = mountForm(ResetForm, {
      initialValue: structuredClone(record),
      trackChanges: true,
      defOptions: { mode: "edit" },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.title = "Edited";
    await nextTick();
    expect(vm.isDirty).toBe(true);

    await vm.reset();

    expect(toRaw(formData.value)).toStrictEqual(createFormData(ResetForm).value);
    expect(formData.value.title).not.toBe(record.title);
    expect(vm.isDirty).toBe(false);
    expect(vm.getPatch()).toEqual({});
  });

  it("dismisses the server error of a field the reset changes, as an edit would", async () => {
    const ResetForm = await load();
    const { wrapper } = mountForm(ResetForm, {
      initialValue: { ...createFormData(ResetForm).value, count: 5 },
      errors: { count: "Count is taken" },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    expect(errorOf(wrapper, "Count")).toBe("Count is taken");

    await vm.reset();
    await nextTick();
    expect(errorOf(wrapper, "Count")).toBe("");
  });

  it("a field registered with an explicit resetValue gets it after the form's data reset", async () => {
    const ResetForm = await load();
    const outside = ref("typed");
    const Probe = defineComponent({
      setup() {
        useAsField({
          getValue: () => outside.value,
          setValue: (v: string) => {
            outside.value = v;
          },
          path: () => "probe",
          resetValue: "fresh",
        });
        return () => h("span");
      },
    });
    const { wrapper, formData } = mountForm(ResetForm, { slot: () => h(Probe) });
    formData.value.title = "Changed";
    await nextTick();

    await (wrapper.vm as unknown as AsFormExposed).reset();
    expect(outside.value).toBe("fresh");
    expect(formData.value.title).toBe("");
  });

  // An app may bind the form to an inline container, `:form-data="{ value: row }"`
  // — a new plain object on every render of the parent. The reset must land in
  // the row itself: a new data object there would not be reactive, and the
  // parent's next render would bring the old row back.
  it("resets the bound data object in place, so an inline `{ value: row }` container keeps the reset", async () => {
    const ResetForm = await load();
    const def = createFormDef(ResetForm);
    const types = createDefaultTypes();
    const row = reactive({
      ...createFormData(ResetForm).value,
      title: "Stored",
      count: 5,
      lines: [{ sku: "S-1", qty: 1 }],
    });
    const renders = ref(0);
    const formRef = ref<AsFormExposed>();
    const Parent = defineComponent({
      setup() {
        return () => {
          void renders.value;
          return h(AsForm as any, {
            ref: formRef,
            def,
            formData: { value: row },
            types,
            trackChanges: true,
          });
        };
      },
    });
    const wrapper = mount(Parent);
    const vm = formRef.value!;
    expect(wrapper.findAll('input[name="sku"]')).toHaveLength(1);

    await vm.reset();

    expect(toRaw(row)).toStrictEqual(createFormData(ResetForm).value);
    expect(wrapper.findAll('input[name="sku"]')).toHaveLength(0);
    expect(vm.isDirty).toBe(false);
    expect(vm.getPatch()).toEqual({});

    renders.value++;
    await nextTick();
    expect(row.title).toBe("");
    expect(wrapper.findAll('input[name="sku"]')).toHaveLength(0);
  });

  // The old per-field reset only touched the form's fields; the version column
  // and navigation rows are not fields. Resetting the version would turn the
  // next save's `$cas` into `{ version: 0 }` — a version mismatch.
  it("leaves what the form does not render as it is: the version column, navigation rows, other keys", async () => {
    const { ResetStoredRow } = await import("./fixtures/reset-forms.as");
    const stored = { name: "Stored", version: 3, children: [{ title: "c" }], note: "kept" };
    const { wrapper, formData, def } = mountForm(ResetStoredRow, {
      initialValue: structuredClone(stored),
      trackChanges: true,
      defOptions: { mode: "edit" },
    });
    expect(def.fields.map((f) => f.path)).toEqual(["name"]);
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.name = "Edited";
    await nextTick();

    await vm.reset();

    expect(toRaw(formData.value)).toStrictEqual({ ...stored, name: "" });
    expect(vm.isDirty).toBe(false);
    formData.value.name = "New";
    await nextTick();
    expect(vm.getPatch()).toEqual({ name: "New", $cas: { version: 3 } });
  });

  // A field's `resetValue` is written by the fields of the RESET form only: the
  // fields of a removed array row or a switched-off optional object writing
  // theirs would re-create the row / the object.
  it("a resetValue inside a removed array row or optional object does not bring it back", async () => {
    const { ResetCustomForm } = await import("./fixtures/reset-forms.as");
    const { wrapper, formData } = mountForm(ResetCustomForm, {
      trackChanges: true,
      components: { resetting: Resetting },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.lines.push({ sku: "A" }, { sku: "B" });
    formData.value.extra = { note: "On" };
    await nextTick();
    expect(wrapper.findAll("input.resetting")).toHaveLength(3);

    await vm.reset();

    expect(toRaw(formData.value)).toStrictEqual({ lines: [] });
    expect(wrapper.findAll("input.resetting")).toHaveLength(0);
    expect(vm.isDirty).toBe(false);
  });

  it("a custom root built on useAsForm that binds remountKey shows the reset union variant", async () => {
    const { RequiredObjectUnionForm } = await import("./fixtures/union-forms.as");
    const def = createFormDef(RequiredObjectUnionForm);
    const formData = reactive(createFormData(RequiredObjectUnionForm)) as {
      value: Record<string, any>;
    };
    let form!: ReturnType<typeof useAsForm>;
    const Root = defineComponent({
      setup() {
        form = useAsForm({ def: () => def, formData: () => formData, types: createDefaultTypes });
        return () => h(AsField, { key: form.remountKey.value, field: def.rootField });
      },
    });
    const wrapper = mount(Root);
    await pickVariant(wrapper, "Phone");
    expect(wrapper.find('input[name="phone"]').exists()).toBe(true);

    await form.reset();

    expect("email" in formData.value.primaryContact).toBe(true);
    expect(wrapper.find('input[name="email"]').exists()).toBe(true);
    expect(wrapper.find('input[name="phone"]').exists()).toBe(false);
  });

  // A fresh copy of the loaded row swapped back in. The variant picker detects
  // its variant once, at mount: a swap that lands another variant must remount
  // the fields, or the picker shows the old one.
  it("swapping in a fresh copy of the loaded row brings a switched union back to its stored variant", async () => {
    const { RequiredObjectUnionForm } = await import("./fixtures/union-forms.as");
    const stored = { primaryContact: { email: "a@b.c" } };
    const { wrapper, formData } = mountForm(RequiredObjectUnionForm, {
      initialValue: structuredClone(stored),
      trackChanges: true,
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    await pickVariant(wrapper, "Phone");
    formData.value.primaryContact.phone = "+1 555";
    await nextTick();
    expect(vm.isDirty).toBe(true);

    formData.value = structuredClone(stored);
    await nextTick();

    expect(vm.isDirty).toBe(false);
    expect(wrapper.find('input[name="email"]').exists()).toBe(true);
    expect(wrapper.find('input[name="phone"]').exists()).toBe(false);
  });
});

describe("form revert (since 0.1.196)", () => {
  it("drops an optional inline object the baseline lacks, so no `{}` fails the next submit", async () => {
    const { wrapper, formData } = mountForm(optionalInline(), {
      initialValue: { name: "a" },
      trackChanges: true,
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    await wrapper.find<HTMLInputElement>('input[name="city"]').setValue("Paris");
    expect(vm.isDirty).toBe(true);

    await vm.revert();

    expect(toRaw(formData.value)).toStrictEqual({ name: "a" });
    expect(vm.isDirty).toBe(false);
    expect(vm.submit().ok).toBe(true);
  });

  it("returns the fields to the loaded values in the same data object; the form is clean", async () => {
    const ResetForm = await load();
    const record = storedRecord();
    const { wrapper, formData } = mountForm(ResetForm, {
      initialValue: structuredClone(record),
      trackChanges: true,
      defOptions: { mode: "edit" },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    const row = formData.value;

    await wrapper.find<HTMLInputElement>('input[name="count"]').setValue("7");
    await wrapper.find(".as-array-add-btn").trigger("click");
    Object.assign(formData.value, { title: "Edited", optCount: 3, extra: { note: "On" } });
    formData.value.address.street = "New St";
    formData.value.lines[0].sku = "S-2";
    await nextTick();
    expect(formData.value.lines).toHaveLength(2);
    expect(vm.isDirty).toBe(true);

    await vm.revert();

    expect(formData.value).toBe(row);
    expect(toRaw(formData.value)).toStrictEqual(record);
    expect(vm.isDirty).toBe(false);
    expect(vm.changes).toEqual([]);
    expect(vm.getPatch()).toEqual({});
    // The remounted fields show the loaded values.
    expect(wrapper.find<HTMLInputElement>('input[name="count"]').element.value).toBe("12");
    expect(
      wrapper.findAll<HTMLInputElement>('input[name="sku"]').map((i) => i.element.value),
    ).toEqual(["S-1"]);

    // The restored values are copies: editing them again leaves the baseline intact.
    formData.value.address.street = "Other St";
    await nextTick();
    expect(vm.isDirty).toBe(true);
    await vm.revert();
    expect(formData.value.address).toEqual({ street: "Old St", zip: 1 });
    expect(vm.isDirty).toBe(false);
  });

  it("after rebaseOnto(upstream) and further edits, reverts to the upstream values, not the first loaded ones", async () => {
    const { PatchScalarForm } = await import("./fixtures/patch-forms.as");
    const { wrapper, formData } = mountForm(PatchScalarForm, {
      initialValue: { name: "Alice", age: 30 },
      trackChanges: true,
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.name = "Bob";
    await nextTick();

    vm.rebaseOnto({ value: { name: "Alice", age: 99 } });
    await nextTick();
    expect(formData.value).toEqual({ name: "Bob", age: 99 });
    formData.value.age = 50;
    await nextTick();

    await vm.revert();

    expect(formData.value).toEqual({ name: "Alice", age: 99 });
    expect(vm.isDirty).toBe(false);
  });

  it("after rebase() (a save), reverts to the saved values", async () => {
    const { PatchScalarForm } = await import("./fixtures/patch-forms.as");
    const { wrapper, formData } = mountForm(PatchScalarForm, {
      initialValue: { name: "Alice", age: 30 },
      trackChanges: true,
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.name = "Saved";
    await nextTick();
    vm.rebase();
    formData.value.name = "Unsaved";
    await nextTick();

    await vm.revert();

    expect(formData.value).toEqual({ name: "Saved", age: 30 });
    expect(vm.isDirty).toBe(false);
  });

  it("writes no resetValue: a field registered with one keeps the baseline value", async () => {
    const { ResetCustomForm } = await import("./fixtures/reset-forms.as");
    const { wrapper, formData } = mountForm(ResetCustomForm, {
      initialValue: { lines: [{ sku: "S-1" }], extra: { note: "N" } },
      trackChanges: true,
      components: { resetting: Resetting },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.lines[0].sku = "X";
    formData.value.extra.note = "Y";
    await nextTick();

    await vm.revert();

    expect(toRaw(formData.value)).toStrictEqual({ lines: [{ sku: "S-1" }], extra: { note: "N" } });
    expect(
      wrapper.findAll<HTMLInputElement>("input.resetting").map((i) => i.element.value),
    ).toEqual(["S-1", "N"]);
    expect(vm.isDirty).toBe(false);
  });

  it("clears touched state and submit errors; dismisses a server error only where the revert changed the value", async () => {
    const ResetForm = await load();
    // A stored count that fails a newer rule (`@expect.max 100`).
    const record = { ...storedRecord(), count: 500 };
    let errors: Record<string, string | undefined> | undefined;
    const { wrapper, formData } = mountForm(ResetForm, {
      initialValue: structuredClone(record),
      trackChanges: true,
      slot: (p: { errors: typeof errors }) => {
        errors = p.errors;
        return [];
      },
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    await wrapper.find<HTMLInputElement>('input[name="count"]').setValue("600");
    formData.value.title = "Edited";
    await nextTick();
    vm.submit();
    await nextTick();
    expect(errorOf(wrapper, "Count")).not.toBe("");

    // The server answers the save with errors on an edited field and on two unedited ones.
    await wrapper.setProps({
      errors: { title: "Title is taken", name: "Name is taken", lines: "Lines are locked" },
    });
    expect(errorOf(wrapper, "Title")).toBe("Title is taken");

    await vm.revert();
    await nextTick();

    expect(formData.value.count).toBe(500);
    expect(errorOf(wrapper, "Count")).toBe("");
    expect(errorOf(wrapper, "Title")).toBe("");
    expect(errorOf(wrapper, "Name")).toBe("Name is taken");
    expect(errors).toEqual({ name: "Name is taken", lines: "Lines are locked" });
  });

  it("leaves what the form does not render as it is: the version column, other keys", async () => {
    const { ResetStoredRow } = await import("./fixtures/reset-forms.as");
    const stored = { name: "Stored", version: 3, children: [{ title: "c" }], note: "kept" };
    const { wrapper, formData, def } = mountForm(ResetStoredRow, {
      initialValue: structuredClone(stored),
      trackChanges: true,
      defOptions: { mode: "edit" },
    });
    expect(def.fields.map((f) => f.path)).toEqual(["name"]);
    const vm = wrapper.vm as unknown as AsFormExposed;
    formData.value.name = "Edited";
    formData.value.version = 4;
    formData.value.note = "changed";
    await nextTick();

    await vm.revert();

    expect(toRaw(formData.value)).toStrictEqual({ ...stored, version: 4, note: "changed" });
  });

  it("brings a switched union back to the baseline variant", async () => {
    const { RequiredObjectUnionForm } = await import("./fixtures/union-forms.as");
    const { wrapper, formData } = mountForm(RequiredObjectUnionForm, {
      initialValue: { primaryContact: { email: "a@b.c" } },
      trackChanges: true,
    });
    const vm = wrapper.vm as unknown as AsFormExposed;
    await pickVariant(wrapper, "Phone");
    formData.value.primaryContact.phone = "+1 555";
    await nextTick();
    expect(vm.isDirty).toBe(true);

    await vm.revert();

    expect(formData.value).toEqual({ primaryContact: { email: "a@b.c" } });
    expect(wrapper.find<HTMLInputElement>('input[name="email"]').element.value).toBe("a@b.c");
    expect(wrapper.find('input[name="phone"]').exists()).toBe(false);
    expect(vm.isDirty).toBe(false);
  });

  it("without track-changes, revert does nothing", async () => {
    const { PatchScalarForm } = await import("./fixtures/patch-forms.as");
    const { wrapper, formData } = mountForm(PatchScalarForm, {
      initialValue: { name: "Alice", age: 30 },
    });
    await wrapper.find<HTMLInputElement>('input[name="name"]').setValue("Bob");
    const input = wrapper.find('input[name="name"]').element;

    await (wrapper.vm as unknown as AsFormExposed).revert();
    await nextTick();

    expect(formData.value).toEqual({ name: "Bob", age: 30 });
    // Not even remounted.
    expect(wrapper.find('input[name="name"]').element).toBe(input);
  });

  it("before real data has arrived, revert does nothing", async () => {
    const { PatchScalarForm } = await import("./fixtures/patch-forms.as");
    const def = createFormDef(PatchScalarForm);
    let form!: ReturnType<typeof useAsForm>;
    const Root = defineComponent({
      setup() {
        form = useAsForm({
          def: () => def,
          formData: () => undefined,
          types: createDefaultTypes,
          trackChanges: () => true,
        });
        return () => h("form");
      },
    });
    mount(Root);

    await form.revert();

    expect(form.remountKey.value).toBe(0);
    expect(form.data.value).toEqual({});
  });
});

/** The served meta of the dictionary `type`, keyed by `key`. */
const dictMeta = (type: TAtscriptAnnotatedType, key: string) => ({
  searchable: false,
  primaryKeys: [key],
  // every field readable
  fields: Object.fromEntries(
    [...(type.type as { props: Map<string, unknown> }).props.keys()].map((k) => [k, {}]),
  ),
  type: serializeAnnotatedType(type),
});

/** A new `NewOrderForm` (the data `createAsFormDef` seeds), its dictionaries served. */
async function mountNewOrder() {
  const { NewOrderForm, FillStore, FillCity } = await import("./fixtures/ref-fill-forms.as");
  setDefaultClientFactory(
    (url) =>
      ({
        meta: () =>
          Promise.resolve(
            url === "/stores" ? dictMeta(FillStore, "id") : dictMeta(FillCity, "code"),
          ),
        query: () => Promise.resolve([]),
        invalidateMeta: () => {},
      }) as never,
  );
  const { wrapper, formData } = mountForm(NewOrderForm, { trackChanges: true });
  await flushPromises();
  return { wrapper, formData, vm: wrapper.vm as unknown as AsFormExposed };
}

/** The picker input of the field labelled `label`. */
const pickerOf = (wrapper: Wrapper, label: string) =>
  fieldOf(wrapper, label).find<HTMLInputElement>(".as-ref-input");

// Since 0.1.197 a scalar field rendered as a value-help picker starts unset in a
// new form and after a reset — never at the `0` / `""` a plain number / string
// gets, which is no valid key (the picker looked empty either way) — and a
// required one fails validation on submit.
describe("value-help fields in a new form (since 0.1.197)", () => {
  afterEach(() => {
    resetMetaCache();
    resetDefaultClientFactory();
  });

  it("start unset with an empty picker; a plain required number still starts at 0", async () => {
    const { wrapper, formData } = await mountNewOrder();

    expect(formData.value).toStrictEqual({ qty: 0 });
    expect(pickerOf(wrapper, "Store").element.value).toBe("");
    expect(pickerOf(wrapper, "City").element.value).toBe("");
  });

  it("are unset again after reset()", async () => {
    const { formData, vm } = await mountNewOrder();
    Object.assign(formData.value, { store: 2, city: "PAR", qty: 3 });
    await nextTick();

    await vm.reset();

    expect(formData.value).toStrictEqual({ qty: 0 });
    expect(vm.isDirty).toBe(false);
  });

  it("a submit with them unset shows the required error under each picker and is not sent", async () => {
    const { wrapper, formData, vm } = await mountNewOrder();
    expect(formData.value).toStrictEqual({ qty: 0 });

    vm.submit();
    await nextTick();

    // `@meta.required` words it; without it the picker reports the required text
    // (since 0.1.198 — before, the type error "Expected number, got undefined").
    expect(errorOf(wrapper, "Store")).toBe("Must not be empty");
    expect(errorOf(wrapper, "City")).toBe("Pick a city");
    expect(errorOf(wrapper, "Quantity")).toBe("");
    expect(wrapper.emitted("submit")).toBeUndefined();
  });
});
