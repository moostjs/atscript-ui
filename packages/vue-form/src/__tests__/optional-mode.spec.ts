import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import type { DOMWrapper, VueWrapper } from "@vue/test-utils";
import { setDefaultOptionalMode, type TOptionalMode } from "@atscript/ui";
import { defineAnnotatedType } from "@atscript/typescript/utils";
import { createDefaultTypes } from "../composables/create-default-types";
import { fieldOf, mountForm, objectType, stringProp } from "./helpers";
import { OptionalModeForm, OptionalStructuresForm } from "./fixtures/optional-mode-forms.as";

// Since 0.1.205 an optional scalar field is "business" by default: a plain input,
// as for a required one. "technical" (the tri-state) is an opt-in per form, app-wide
// or per field.

afterEach(() => {
  setDefaultOptionalMode("business");
  document.body.innerHTML = "";
});

const SCALARS = ["Note", "Memo", "Email", "Qty", "Weight", "Price", "Due", "Status", "Size"];
const TRI_STATE = ".as-no-data, .as-no-data-textarea";
const unsetX = (field: DOMWrapper<Element>) => field.findAll("button.as-field-remove-btn");

async function mountModes(
  opts: { optionalMode?: TOptionalMode; edit?: boolean; initialValue?: unknown } = {},
) {
  const mounted = mountForm(OptionalModeForm, {
    optionalMode: opts.optionalMode,
    initialValue: opts.initialValue,
    defOptions: opts.edit ? { mode: "edit" } : undefined,
    trackChanges: true,
  });
  await nextTick();
  return mounted;
}

const FILLED = {
  note: "n",
  memo: "m",
  email: "a@b.c",
  qty: 2,
  weight: 3,
  price: "4",
  due: "2026-12-01",
  status: "open",
  size: "S",
  active: true,
  tech: "t",
  biz: "b",
  title: "T",
};

/** The checkbox of the field labelled `label`. */
const checkboxOf = (wrapper: VueWrapper, label: string) =>
  wrapper
    .findAll<HTMLInputElement>(".as-checkbox-row")
    .find((r) => r.text().includes(label))!
    .find<HTMLInputElement>("input[type=checkbox]");

describe("business mode renders an optional scalar like a required one", () => {
  // WHY: the owner's default — no "Not set", no unset ×, for every scalar input.
  it("unset: every scalar shows its input — no placeholder, no ×", async () => {
    const { wrapper } = await mountModes({ initialValue: {} });
    for (const label of SCALARS) {
      const field = fieldOf(wrapper, label);
      expect(field.find(TRI_STATE).exists(), label).toBe(false);
      expect(field.find("input, textarea, select").exists(), label).toBe(true);
    }
    // the technical field keeps its placeholder
    expect(fieldOf(wrapper, "Tech").find(".as-no-data").exists()).toBe(true);
  });

  // WHY: holding a value, a business field still offers no unset ×.
  it("filled: no unset × on any scalar, nor on the checkbox", async () => {
    const { wrapper } = await mountModes({ initialValue: { ...FILLED } });
    for (const label of [...SCALARS, "Biz"]) {
      expect(unsetX(fieldOf(wrapper, label)), label).toHaveLength(0);
    }
    expect(wrapper.find(".as-checkbox-row button.as-field-remove-btn").exists()).toBe(false);
    expect(unsetX(fieldOf(wrapper, "Tech"))).toHaveLength(1);
  });

  // WHY: optional structures keep their Add / remove chrome (owner).
  it("an optional union and multiselect keep their placeholder", async () => {
    const { wrapper } = mountForm(OptionalStructuresForm, { initialValue: {} });
    await nextTick();
    expect(wrapper.find(".as-object-empty-add").exists()).toBe(true);
    expect(fieldOf(wrapper, "Roles").find(".as-no-data").exists()).toBe(true);
  });
});

describe("technical mode — the opt-ins", () => {
  const triStateShown = async (mounted: { wrapper: VueWrapper }) => {
    await nextTick();
    return fieldOf(mounted.wrapper, "Note").find(".as-no-data").exists();
  };

  // WHY: each of the three knobs restores the tri-state on its own.
  it('<AsForm optional-mode="technical"> and setDefaultOptionalMode("technical") restore the tri-state', async () => {
    expect(await triStateShown(await mountModes({ initialValue: {} }))).toBe(false);
    expect(
      await triStateShown(await mountModes({ initialValue: {}, optionalMode: "technical" })),
    ).toBe(true);
    setDefaultOptionalMode("technical");
    expect(await triStateShown(await mountModes({ initialValue: {} }))).toBe(true);
    // the form's prop beats the app-wide default
    expect(
      await triStateShown(await mountModes({ initialValue: {}, optionalMode: "business" })),
    ).toBe(false);
  });

  // WHY: the field's annotation beats the form's mode both ways.
  it("@ui.form.optionalMode beats the form's mode, both ways", async () => {
    const business = await mountModes({ initialValue: {} });
    expect(fieldOf(business.wrapper, "Tech").find(".as-no-data").exists()).toBe(true);
    const technical = await mountModes({ initialValue: {}, optionalMode: "technical" });
    expect(fieldOf(technical.wrapper, "Biz").find(".as-no-data").exists()).toBe(false);
    expect(fieldOf(technical.wrapper, "Note").find(".as-no-data").exists()).toBe(true);
  });

  // WHY: a technical checkbox stays tri-state (indeterminate + its ×).
  it("a technical checkbox is indeterminate while unset and has its ×", async () => {
    const { wrapper } = await mountModes({
      initialValue: { active: true },
      optionalMode: "technical",
    });
    expect(wrapper.find(".as-checkbox-row button.as-field-remove-btn").exists()).toBe(true);
  });
});

describe("custom components get the mode and the emptied value", () => {
  // WHY: the contract a custom input needs — hide its unset control unless technical, write emptiedValue.
  it("optional fields get optionalMode + emptiedValue; required ones no mode", async () => {
    const seen: Record<string, { optionalMode?: unknown; emptiedValue?: unknown }> = {};
    const Probe = defineComponent({
      props: ["name", "optionalMode", "emptiedValue", "optional", "onToggleOptional"],
      setup(props) {
        seen[props.name as string] = {
          optionalMode: props.optionalMode,
          emptiedValue: props.emptiedValue,
        };
        return () => h("div");
      },
    });
    const types = { ...createDefaultTypes(), text: Probe };
    for (const edit of [false, true]) {
      const { wrapper } = mountForm(OptionalModeForm, {
        types,
        initialValue: {},
        defOptions: edit ? { mode: "edit" } : undefined,
      });
      await nextTick();
      expect(seen.note).toEqual({ optionalMode: "business", emptiedValue: edit ? "" : undefined });
      expect(seen.email).toEqual({
        optionalMode: "business",
        emptiedValue: edit ? null : undefined,
      });
      expect(seen.tech).toEqual({ optionalMode: "technical", emptiedValue: undefined });
      expect(seen.title).toEqual({ optionalMode: undefined, emptiedValue: "" });
      wrapper.unmount();
    }
  });
});

describe("emptied values — create vs edit form", () => {
  type Wrapper = VueWrapper;
  const control = (wrapper: Wrapper, label: string) =>
    fieldOf(wrapper, label).find<HTMLInputElement>("input, textarea, select");

  async function emptyText(wrapper: Wrapper, label: string) {
    const el = control(wrapper, label);
    await el.setValue("");
    await el.trigger("change");
    await el.trigger("blur");
    await nextTick();
  }

  /** The user focuses the integer half of the dual decimal input and deletes it. */
  async function emptyDecimal(wrapper: Wrapper, label: string) {
    const integer = fieldOf(wrapper, label).find(".as-decimal-integer");
    await integer.trigger("focus");
    await integer.setValue("");
    await integer.trigger("blur");
  }

  // WHY: a create form leaves an emptied optional field out — column defaults apply.
  it("a create form: every emptied input is unset again (key left out)", async () => {
    const { wrapper, formData } = await mountModes({ initialValue: { ...FILLED } });
    for (const label of ["Note", "Memo", "Email", "Qty", "Due"]) await emptyText(wrapper, label);
    await fieldOf(wrapper, "Weight").find("input").setValue("");
    await emptyDecimal(wrapper, "Price");
    await fieldOf(wrapper, "Status").find("select").setValue("");
    await nextTick();
    for (const key of ["note", "memo", "email", "qty", "due", "weight", "price", "status"]) {
      expect(formData.value[key], key).toBeUndefined();
    }
  });

  // WHY: an edit form holds the empty value, so a whole-record update clears the field too.
  it('an edit form: "" for plain text, null for an e-mail, a number, a decimal, a date, a select', async () => {
    const { wrapper, formData } = await mountModes({ initialValue: { ...FILLED }, edit: true });
    for (const label of ["Note", "Memo", "Email", "Qty", "Due"]) await emptyText(wrapper, label);
    await fieldOf(wrapper, "Weight").find("input").setValue("");
    await emptyDecimal(wrapper, "Price");
    const select = fieldOf(wrapper, "Status").find<HTMLSelectElement>("select");
    select.element.selectedIndex = 0; // the enabled empty option
    await select.trigger("change");
    await nextTick();
    expect(formData.value).toMatchObject({
      note: "",
      memo: "",
      email: null,
      qty: null,
      due: null,
      weight: null,
      price: null,
      status: null,
    });
  });

  // WHY: without an unset ×, a decimal with decimals must empty by deleting both halves (not stick at 0.00).
  it("a decimal emptied half by half (integer, then decimals) is emptied, not zero", async () => {
    const { wrapper, formData } = await mountModes({
      initialValue: { ...FILLED, price: "50.40" },
      edit: true,
    });
    const integer = fieldOf(wrapper, "Price").find<HTMLInputElement>(".as-decimal-integer");
    const decimals = fieldOf(wrapper, "Price").find<HTMLInputElement>(".as-decimal-decimal");
    await integer.trigger("focus");
    await integer.setValue("");
    // the integer half stays empty while the decimals are kept
    expect(formData.value.price).toBe("0.40");
    expect(integer.element.value).toBe("");
    await decimals.trigger("focus");
    await decimals.setValue("");
    expect(formData.value.price).toBeNull();
    await decimals.trigger("blur");
  });

  // WHY: never switched on via "Not set", an unset string-stored date must still commit a string.
  it("an unset string-stored date commits the input's string, not epoch-ms", async () => {
    const { wrapper, formData } = await mountModes({ initialValue: {} });
    const due = fieldOf(wrapper, "Due").find<HTMLInputElement>("input");
    await due.setValue("2026-12-24");
    await due.trigger("change");
    expect(formData.value.due).toBe("2026-12-24");
  });

  // WHY: a business optional select needs an enabled empty option, else it could not be emptied.
  it("a business optional select offers an enabled empty option; a technical one does not", async () => {
    const business = await mountModes({ initialValue: { status: "open" } });
    const first = fieldOf(business.wrapper, "Status").find("option").element as HTMLOptionElement;
    expect(first.disabled).toBe(false);
    expect(first.textContent!.trim()).toBe("");
    const technical = await mountModes({
      initialValue: { status: "open" },
      optionalMode: "technical",
    });
    const options = fieldOf(technical.wrapper, "Status").findAll("option");
    expect(options.map((o) => o.text())).toEqual(["open", "closed"]);
  });

  // WHY: a checkbox is clicked, not emptied — unset reads unchecked; a click writes false (A2).
  it("a business checkbox: unset is unchecked (not indeterminate); unchecking writes false", async () => {
    const { wrapper, formData } = await mountModes({ initialValue: {} });
    const box = checkboxOf(wrapper, "Active");
    expect(box.element.checked).toBe(false);
    expect(box.element.indeterminate).toBe(false);
    await box.setValue(true);
    expect(formData.value.active).toBe(true);
    await box.setValue(false);
    expect(formData.value.active).toBe(false);
  });

  // WHY: E3 end-to-end — typing into a stored-null text and emptying it again is no edit.
  it("a stored-null text typed and emptied on an edit form is not dirty", async () => {
    const { wrapper, formData } = await mountModes({
      initialValue: { ...FILLED, note: null },
      edit: true,
    });
    const vm = wrapper.vm as unknown as { isDirty: boolean; getPatch: () => unknown };
    const note = control(wrapper, "Note");
    await note.setValue("x");
    expect(vm.isDirty).toBe(true);
    await note.setValue("");
    await nextTick();
    expect(formData.value.note).toBe("");
    expect(vm.isDirty).toBe(false);
    expect(vm.getPatch()).toEqual({});
  });
});

// WHY: a stored / prefilled "" on a field whose type refuses it (an e-mail …) failed every save
// with an error on a field the user never touched (since 0.1.205: normalized as the data arrives).
describe('a loaded "" the field\'s type refuses', () => {
  type Vm = {
    isDirty: boolean;
    getPatch: () => unknown;
    submit: () => { ok: boolean; data?: Record<string, unknown> };
  };

  it("business edit form: becomes null before the baseline — a save of another field passes", async () => {
    const { wrapper, formData } = await mountModes({
      initialValue: { ...FILLED, email: "", qty: "" },
      edit: true,
    });
    const vm = wrapper.vm as unknown as Vm;
    expect(formData.value.email).toBeNull();
    expect(formData.value.qty).toBeNull();
    expect(vm.isDirty).toBe(false);
    await fieldOf(wrapper, "Title").find("input").setValue("t2");
    expect(vm.getPatch()).toEqual({ title: "t2" });
    const result = vm.submit();
    expect(result.ok).toBe(true);
    expect(result.data!.email).toBeNull();
  });

  it("create form, or technical: unset (the key removed)", async () => {
    for (const opts of [{}, { edit: true, optionalMode: "technical" as const }]) {
      const { formData } = await mountModes({ ...opts, initialValue: { title: "t", email: "" } });
      expect("email" in formData.value).toBe(false);
    }
  });

  it('a plain text field keeps its "", in every mode', async () => {
    for (const opts of [{}, { edit: true }, { edit: true, optionalMode: "technical" as const }]) {
      const { formData } = await mountModes({ ...opts, initialValue: { title: "t", note: "" } });
      expect(formData.value.note).toBe("");
    }
  });

  it("data swapped in later is normalized before change tracking adopts it", async () => {
    const { wrapper, formData } = await mountModes({ initialValue: { title: "t" }, edit: true });
    formData.value = { ...FILLED, email: "" };
    await nextTick();
    expect(formData.value.email).toBeNull();
    expect((wrapper.vm as unknown as Vm).isDirty).toBe(false);
  });
});

// WHY: `v-model` matches null and undefined apart — an unset optional dropdown showed blank.
describe("an optional dropdown's empty option", () => {
  for (const [label, initialValue, edit] of [
    ["edit form, key absent", { title: "t" }, true],
    ["edit form, null", { title: "t", status: null }, true],
    ["create form, null", { title: "t", status: null }, false],
    ["create form, absent", { title: "t" }, false],
  ] as const) {
    it(`is selected while the field is unset (${label})`, async () => {
      const { wrapper } = await mountModes({ initialValue: { ...initialValue }, edit });
      const select = fieldOf(wrapper, "Status").find("select").element as HTMLSelectElement;
      expect(select.selectedIndex).toBe(0);
    });
  }
});

describe("special fields", () => {
  const optional = (meta: Record<string, unknown>) => {
    const t = defineAnnotatedType().designType("string").optional();
    for (const [k, v] of Object.entries(meta)) t.annotate(k as never, v as never);
    return t.$type;
  };

  // WHY: an empty set-only input keeps the stored secret — never cleared on an edit form.
  it("a set-only (@db.writeOnly) password empties to undefined on an edit form", async () => {
    const type = objectType({
      secret: optional({ "db.writeOnly": true, "ui.form.type": "password", "meta.label": "S" }),
      name: stringProp({ "meta.label": "N" }),
    });
    const { wrapper, formData } = mountForm(type, {
      initialValue: { name: "n" },
      defOptions: { mode: "edit" },
    });
    await nextTick();
    const input = fieldOf(wrapper, "S").find("input");
    await input.setValue("pw");
    await input.setValue("");
    expect(formData.value.secret).toBeUndefined();
  });

  // WHY: the stored secret is never read back — requiring it would block every edit of the row.
  it("a required set-only field left or emptied does not block an edit form's submit", async () => {
    const type = objectType({
      secret: stringProp({ "db.writeOnly": true, "meta.required": {}, "meta.label": "S" }),
      name: stringProp({ "meta.label": "N" }),
    });
    const { wrapper, formData } = mountForm(type, {
      initialValue: { name: "n" },
      defOptions: { mode: "edit" },
    });
    await nextTick();
    const field = fieldOf(wrapper, "S");
    expect(field.find("input").attributes("aria-required")).toBeUndefined();
    await wrapper.find("form").trigger("submit");
    await nextTick();
    expect(wrapper.findAll('[role="alert"]').filter((e) => e.text())).toHaveLength(0);
    await field.find("input").setValue("pw");
    await field.find("input").setValue("");
    await field.find("input").trigger("blur");
    await wrapper.find("form").trigger("submit");
    await nextTick();
    expect(formData.value.secret).toBeUndefined();
    expect(wrapper.emitted("submit")).toHaveLength(2);
  });
});
