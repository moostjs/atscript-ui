import type { FormArrayFieldDef, FormUnionFieldDef } from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { NewNumbersForm } from "../__tests__/fixtures/new-numbers.as";
import { fieldOf, root, texts } from "../__tests__/form-helpers";
import { createArrayField } from "./array-field";
import { createAsFormDef } from "./create-as-form-def";
import { createForm } from "./create-form";
import { createFieldAccess } from "./field-access";
import { createFieldModel } from "./field-model";
import { createFieldShell } from "./field-shell";
import { createOptionalField } from "./optional-field";
import { computed, ref } from "../reactivity";
import { createUnionField } from "./union-field";

const START = {
  name: "",
  discount: 0,
  limit: null,
  pair: [undefined, ""],
  lines: [],
  scores: [],
  mixed: [],
};

function newForm() {
  const { def, formData } = createAsFormDef(NewNumbersForm);
  const data = formData as unknown as { value: Record<string, any> };
  const change = vi.fn();
  const form = createForm(
    { def: () => def, formData: () => data, trackChanges: () => true, emits: { change } },
    { texts },
  );
  form.start();
  const scopeAt = (path: string) => ({ path: createFieldAccess(form.handle, root).joinPath(path) });
  const rows = (path: string) =>
    createArrayField(form.handle, scopeAt(path), fieldOf(def, path) as FormArrayFieldDef);
  const model = (path: string) =>
    createFieldModel(
      form.handle,
      root,
      { field: fieldOf(def, path) },
      { texts, id: path, level: 0, locale: () => "en" },
    );
  const errors = () => {
    const result = form.onSubmit();
    return result.ok ? {} : Object.fromEntries(result.errors.map((e) => [e.path, e.message]));
  };
  return { def, data, form, change, rows, model, errors, scopeAt };
}

// WHY: a new form held a 0 nobody typed: "required" never showed, and the 0 was sent.
describe("a required number in a new form", () => {
  it("is empty, refused with its message, and no edit; a reset empties it again", async () => {
    const it = newForm();
    expect(it.data.value).toStrictEqual(START);
    expect(it.form.patch!.isDirty.value).toBe(false);
    expect(it.errors()).toEqual({
      seats: "How many?",
      price: "Must not be empty",
      serial: "Must not be empty",
      "pair.0": "Must not be empty",
    });
    Object.assign(it.data.value, { seats: 2, price: "1.50", serial: "7", pair: [1, "a"] });
    expect(it.errors()).toEqual({});
    expect(it.form.patch!.getPatch()).toEqual({
      seats: 2,
      price: "1.50",
      serial: "7",
      pair: [1, "a"],
    });
    await it.form.reset();
    expect(it.data.value).toStrictEqual(START);
    expect(it.form.patch!.isDirty.value).toBe(false);
  });

  it("is empty in an added row, an added number, and an optional object switched on", () => {
    const { data, rows, form, def, errors } = newForm();
    rows("lines").addItem();
    rows("scores").addItem();
    createOptionalField(form.handle, root, fieldOf(def, "size")).toggle(true);
    expect(data.value).toMatchObject({ lines: [{ sku: "" }], scores: [undefined], size: {} });
    expect(Object.keys(errors())).toEqual(
      expect.arrayContaining(["lines.0.qty", "scores.0", "size.width"]),
    );
  });
});

describe("a number added to an array of several types", () => {
  it("shows as the number it was added as, also after a row above it is gone", () => {
    const { rows, form, scopeAt, data } = newForm();
    const mixed = rows("mixed");
    const variantOf = (index: number) => {
      const field = mixed.getItemField(index);
      const model = { value: data.value.mixed[index] };
      return createUnionField(form.handle, scopeAt(`mixed.${index}`), { field, model })
        .localUnionIndex.value;
    };
    mixed.addItem(0);
    mixed.addItem(1);
    expect(data.value.mixed).toEqual(["", undefined]);
    expect([variantOf(0), variantOf(1)]).toEqual([0, 1]);
    expect((mixed.rowField(mixed.itemKeys[1]!) as FormUnionFieldDef).startVariant).toBe(1);
    mixed.removeItem(0);
    expect(variantOf(0)).toBe(1);
    // What it holds decides, once it holds something.
    data.value.mixed[0] = "text";
    expect(variantOf(0)).toBe(0);
  });
});

describe("an optional number switched on", () => {
  it("shows its empty input until it is left, and writes nothing", () => {
    const { data, model, change, form } = newForm();
    const weight = model("weight");
    const shell = createFieldShell(
      {
        model: weight.fixed.model,
        optional: true,
        optionalMode: "technical",
        get switchedOn() {
          return weight.shown.value.switchedOn;
        },
        inputId: "i",
        errorId: "e",
      },
      ref(false),
    );
    expect(shell.showPlaceholder.value).toBe(true);
    weight.shown.value.onToggleOptional!(true);
    expect([shell.showPlaceholder.value, shell.showOptionalClear.value]).toEqual([false, true]);
    expect(data.value).toStrictEqual(START);
    expect([change.mock.calls.length, form.patch!.isDirty.value]).toEqual([0, false]);
    weight.fixed.onBlur();
    expect(shell.showPlaceholder.value).toBe(true);
    // A value of its own keeps it.
    weight.shown.value.onToggleOptional!(true);
    weight.fixed.model.value = 0;
    weight.fixed.onBlur();
    expect([shell.showPlaceholder.value, data.value.weight]).toEqual([false, 0]);
  });

  it("without a control of ours: enabled until it is switched off; a stored null stays", () => {
    const { data, form, def } = newForm();
    data.value.weight = null;
    const weight = createOptionalField(form.handle, root, fieldOf(def, "weight"));
    weight.toggle(true);
    expect([weight.enabled.value, data.value.weight]).toEqual([true, null]);
    weight.toggle(false);
    expect([weight.enabled.value, data.value.weight]).toEqual([false, undefined]);
  });

  it("as a variant of an optional union: the variant shows until it is left", () => {
    const { def, form, model } = newForm();
    const field = fieldOf(def, "note");
    const note = model("note");
    const union = createUnionField(
      form.handle,
      { path: computed(() => "note") },
      { field, model: note.fixed.model, optional: true },
    );
    const now = () => [
      union.optionalEnabled.value,
      union.localUnionIndex.value,
      note.shown.value.switchedOn,
    ];
    expect(now()).toEqual([false, 0, undefined]);
    union.changeVariant(1);
    expect(now()).toEqual([true, 1, true]);
    note.fixed.onBlur();
    expect(now()[0]).toBe(false);
    union.changeVariant(2);
    expect([note.fixed.model.value, ...now()]).toEqual([{}, true, 2, undefined]);
  });
});
