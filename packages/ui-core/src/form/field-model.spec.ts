import { resetMetaCache } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { fieldOf, root, texts, tripForm, type Trip } from "../__tests__/form-helpers";
import { NullableTypesForm } from "../__tests__/fixtures/nullable-types.as";
import { createAsFormDef } from "./create-as-form-def";
import { createForm, type FormOptions } from "./create-form";
import { createFieldModel, type FieldModelProps } from "./field-model";

beforeAll(() => installDynamicResolver());
afterEach(() => {
  resetMetaCache();
  vi.restoreAllMocks();
});

function setup(
  path: string,
  value: Partial<Trip> = {},
  options?: Partial<FormOptions<{ value: Trip }>>,
  props?: Partial<FieldModelProps>,
) {
  const trip = tripForm(value, options);
  const field = createFieldModel(
    trip.form.handle,
    root,
    { field: fieldOf(trip.def, path), ...props },
    { id: "f1", level: 0, locale: () => undefined, texts },
  );
  return { ...trip, field };
}

describe("createFieldModel", () => {
  it("resolves what a control shows: texts, ids, required, the emptied value", () => {
    const { form, field } = setup("traveller");
    form.start();
    field.start();
    expect(field.shown.value).toMatchObject({
      label: "Traveller",
      hint: "As in the passport",
      required: true,
      readonly: false,
      optional: false,
    });
    expect(field.fixed).toMatchObject({ inputId: "f1", errorId: "f1-err", emptiedValue: "" });
    expect(field.ariaDescribedBy.value).toBe("f1-err");
    expect(field.classes()).toEqual({ disabled: false, required: true, error: false });
  });

  // WHY: they got the type `union`: a declared textarea was one line, a password could be read.
  it("the type of a nullable text or number is the declared one, that of a union of types is not", () => {
    const { def, formData } = createAsFormDef(NullableTypesForm);
    const form = createForm({ def: () => def, formData: () => formData }, { texts });
    const types = def.fields.map((field) => {
      const env = { id: field.path, level: 0, locale: () => undefined, texts };
      return createFieldModel(form.handle, root, { field }, env).fixed.type;
    });
    expect(types).toEqual(["textarea", "password", "number", "union", "union"]);
  });

  it("creating it writes nothing and registers nothing", () => {
    const { form, data, field } = setup("title", { cityName: "Bonn" });
    form.start();
    expect(data.value.title).toBe("");
    expect(form.onSubmit().ok).toBe(false);
    expect(field.error.value).toBeUndefined();
  });

  it("a derived value is written at the start and followed, over stop and start", async () => {
    const { form, data, field } = setup("title", { cityName: "Bonn" });
    form.start();
    const stop = field.start();
    expect(data.value.title).toBe("To Bonn");
    stop();
    data.value.cityName = "Lyon";
    await nextTick();
    expect(data.value.title).toBe("To Bonn");
    field.start();
    expect(data.value.title).toBe("To Lyon");
  });

  // WHY: the write at the start looked like an edit of the user, so a rule would show its error on
  // an untouched field.
  it("the derived value a new field gets is no edit of it", async () => {
    const { form, field } = setup(
      "title",
      { cityName: "Bonn" },
      { firstValidation: () => "touched-on-blur" },
    );
    form.start();
    form.onSubmit();
    const onChange = vi.spyOn(form.handle, "change");
    field.start();
    await nextTick();
    // added after a submit, it shows no error until it is edited
    expect(form.handle.state.freshFields.size).toBe(1);
    field.fixed.onBlur();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("typing dismisses the server's error; an unchanged field keeps it", async () => {
    const errors = ref<Record<string, string>>({ traveller: "Unknown", city: "Closed" });
    const { form, field } = setup(
      "traveller",
      { traveller: "Ada" },
      { errors: () => errors.value },
    );
    form.start();
    field.start()();
    field.start();
    expect(field.error.value).toBe("Unknown");
    expect(field.classes().error).toBe(true);
    field.fixed.model.value = "Bob";
    await nextTick();
    expect(field.error.value).toBeUndefined();
    expect(form.errors.value).toEqual({ city: "Closed" });
  });

  // WHY: a computed value that changed with the server's answer took the server's error along.
  it("a change that is not the user's keeps the server's error: a computed value, new data", async () => {
    const errors = ref({ title: "Taken", traveller: "Unknown" });
    const options = { errors: () => errors.value };
    const { form, data, field } = setup("title", { cityName: "Bonn", traveller: "Ada" }, options);
    form.start();
    field.start();
    data.value.cityName = "Lyon";
    data.value.traveller = "Bob";
    await nextTick();
    expect(data.value.title).toBe("To Lyon");
    expect(field.error.value).toBe("Taken");
    expect(form.errors.value).toEqual({ title: "Taken", traveller: "Unknown" });
  });

  it("on blur it validates, and reports a changed value once", async () => {
    const change = vi.fn();
    const { form, field } = setup(
      "traveller",
      { traveller: "Ada" },
      { firstValidation: () => "on-blur", emits: { change } },
    );
    form.start();
    field.start();
    field.fixed.onBlur();
    expect(change).not.toHaveBeenCalled();
    field.fixed.model.value = "";
    await nextTick();
    expect(field.error.value).toBe("Who travels?");
    field.fixed.onBlur();
    field.fixed.onBlur();
    expect(change).toHaveBeenCalledOnce();
    expect(change.mock.calls[0]!.slice(0, 3)).toEqual(["update", "traveller", ""]);
  });

  it("the app's own error shows below the server's", () => {
    const { form, field } = setup("traveller", {}, undefined, { error: "Own" });
    form.start();
    field.start();
    expect(field.error.value).toBe("Own");
  });

  it("stopped, it is out of the form's fields", () => {
    const { form, field } = setup("traveller", {}, { firstValidation: () => "on-change" });
    form.start();
    const stop = field.start();
    form.onSubmit();
    expect(form.descendantErrorCounts.value.get("traveller")).toBe(1);
    field.fixed.model.value = "Ada";
    stop();
    expect(field.isDirty.value).toBe(false);
    field.start();
    expect(field.error.value).toBeUndefined();
    expect(form.onSubmit().ok).toBe(true);
  });
});

describe("a field that starts before its form", () => {
  it("is reported, once per form, and not in the right order or for a restart", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const wrong = setup("traveller", {}, { trackChanges: () => true });
    wrong.field.start();
    wrong.form.start();
    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0]![0]).toContain('The field "traveller" started before its form');

    error.mockClear();
    const right = setup("traveller", {}, { trackChanges: () => true });
    let stopForm = right.form.start();
    let stopField = right.field.start();
    stopForm();
    stopField();
    stopForm = right.form.start();
    stopField = right.field.start();
    expect(error).not.toHaveBeenCalled();

    stopForm();
    stopField();
    right.field.start();
    expect(error).toHaveBeenCalledOnce();
  });
});
