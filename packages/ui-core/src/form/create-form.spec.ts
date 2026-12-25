import {
  createFieldValidator,
  createUiTexts,
  getUiTexts,
  type FormArrayFieldDef,
  type FormDef,
  type FormFieldDef,
  type FormObjectFieldDef,
  type FormTupleFieldDef,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { describe, expect, it, vi } from "vitest";
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import { ComparedForm } from "../__tests__/fixtures/compared-form.as";
import { BoxForm, OrderForm } from "../__tests__/fixtures/order-form.as";
import type { Unit } from "../reactivity";
import { createArrayField } from "./array-field";
import { createAsFormDef } from "./create-as-form-def";
import { createForm, type Form, type FormOptions } from "./create-form";
import type { FieldScope } from "./context";
import { createField } from "./field";
import { createFieldAccess } from "./field-access";
import { createTupleField } from "./tuple-field";

interface Order {
  name: string;
  email?: string;
  lines: { product: string; qty: number }[];
}
type OrderData = { value: Order };

installDynamicResolver();
const texts = getUiTexts();
const loaded = (): Order => ({ name: "Ada", email: "", lines: [] });
const root: FieldScope = { path: computed(() => "") };

function orderForm(options?: Partial<FormOptions<OrderData>>, value?: Order) {
  const { def, formData } = createAsFormDef(OrderForm);
  const data = formData as OrderData;
  if (value) data.value = value;
  const form = createForm<OrderData>(
    { def: () => def, formData: () => data, ...options },
    { texts },
  );
  return { def, data, form };
}

/** What a framework renders a field of the form with, without any component. */
function fieldAt(form: Form<OrderData>, scope: FieldScope, def: FormFieldDef) {
  const { handle } = form;
  const { joinPath, getByPath, setByPath } = createFieldAccess(handle, scope);
  const path = joinPath(def.path);
  const validate = createFieldValidator(def.prop, { t: handle.t });
  return createField<unknown>(
    handle,
    scope,
    {
      getValue: () => getByPath(path.value),
      setValue: (v) => setByPath(path.value, v),
      path: () => path.value,
      rules: [
        (v) => validate(v, { data: form.normalizedData.value, context: {}, path: path.value }),
      ],
    },
    {},
  );
}

const defOf = (def: FormDef, path: string) => def.fields.find((f) => f.path === path)!;

/** Starts `units` in order; `restart` stops them all and starts them again, as React's StrictMode does. */
function running(units: Unit[]) {
  let stops = units.map((unit) => unit.start());
  const stop = () => stops.forEach((s) => s());
  return {
    stop,
    restart: () => {
      stop();
      stops = units.map((unit) => unit.start());
    },
    add<U extends Unit>(unit: U): U {
      units.push(unit);
      stops.push(unit.start());
      return unit;
    },
  };
}

describe("createForm", () => {
  it("runs a form without components: edit, validate, submit, server errors, rows, revert, reset", async () => {
    const errors = ref<Record<string, string>>();
    const emits = { submit: vi.fn(), error: vi.fn(), change: vi.fn() };
    const { def, data, form } = orderForm({
      errors: () => errors.value,
      trackChanges: () => true,
      emits,
    });
    const name = fieldAt(form, root, defOf(def, "name"));
    const linesDef = defOf(def, "lines") as FormArrayFieldDef;
    const linesScope: FieldScope = { path: computed(() => "lines") };
    const lines = createArrayField(form.handle, linesScope, linesDef);
    const run = running([form, name, lines]);
    run.restart();

    // validate
    expect(form.onSubmit()).toEqual({
      ok: false,
      errors: [{ path: "name", message: "Name is required" }],
    });
    expect(emits.error).toHaveBeenCalledOnce();
    expect([name.error.value, form.descendantErrorCounts.value.get("name")]).toEqual([
      "Name is required",
      1,
    ]);
    run.restart();
    expect(name.error.value).toBe("Name is required");

    // edit
    name.model.value = "Ada";
    await nextTick();
    expect(name.error.value).toBeUndefined();
    expect(name.isDirty.value).toBe(true);
    run.restart();
    expect(form.patch!.getPatch()).toEqual({ name: "Ada" });

    // rows, seen at once by whoever follows them
    const seen: [number, number][] = [];
    const unwatch = watch(
      () => lines.arrayValue.value.length,
      (rows) => seen.push([rows, lines.itemKeys.length]),
      { flush: "sync" },
    );
    lines.addItem();
    lines.addItem();
    expect(seen).toEqual([
      [1, 1],
      [2, 2],
    ]);
    unwatch();
    expect(emits.change).toHaveBeenLastCalledWith(
      "array-add",
      "lines",
      data.value.lines,
      data.value,
    );
    const [first, second] = lines.itemKeys;
    const index = ref(1);
    const rowScope: FieldScope = { path: computed(() => `lines.${index.value}`) };
    const { objectDef } = linesDef.itemField as FormObjectFieldDef;
    const product = run.add(fieldAt(form, rowScope, defOf(objectDef, "product")));
    run.restart();
    expect(lines.itemKeys).toEqual([first, second]);
    form.onSubmit();
    expect(product.error.value).toBe("Product is required");
    product.model.value = "Lamp";
    lines.removeItem(0);
    index.value = 0;
    expect(product.model.value).toBe("Lamp");
    expect(lines.itemKeys).toEqual([second]);
    expect(data.value.lines).toEqual([{ product: "Lamp" }]);
    data.value.lines[0]!.qty = 2;

    // submit
    const sent = { name: "Ada", lines: [{ product: "Lamp", qty: 2 }] };
    expect(form.onSubmit()).toEqual({ ok: true, data: sent });
    expect(emits.submit).toHaveBeenCalledWith(sent);

    // server errors: shown, dismissed, and back with the next response only
    errors.value = { name: "Taken", __form: "Try again" };
    await nextTick();
    expect([form.errors.value, form.formError.value]).toEqual([{ name: "Taken" }, "Try again"]);
    form.dismissError("name");
    form.dismissFormError();
    run.restart();
    expect([form.errors.value, form.formError.value]).toEqual([{}, undefined]);
    errors.value = { name: "Still taken" };
    await nextTick();
    expect(form.errors.value).toEqual({ name: "Still taken" });

    // back to what was loaded, and to a new form
    form.patch!.rebase();
    name.model.value = "Bob";
    await form.revert();
    expect([name.model.value, form.patch!.isDirty.value]).toEqual(["Ada", false]);
    await form.reset();
    expect(data.value).toEqual({ name: "", lines: [] });

    run.stop();
    name.model.value = "after";
    await nextTick();
    expect(form.handle.state.freshFields.size).toBe(0);
    expect(name.error.value).toBeUndefined();
  });

  // WHY: a button outside the form (`<button form="…">`) submitted it again while the first save
  // ran, and the record was created twice.
  it("does not submit while it is loading, and leaves what it shows alone", async () => {
    const submit = vi.fn();
    const error = vi.fn();
    const loading = ref(false);
    const { form, data } = orderForm(
      { loading: () => loading.value, emits: { submit: () => submit(), error } },
      { ...loaded(), name: "" },
    );
    form.start();
    expect(form.onSubmit().ok).toBe(false);
    const shown = { ...form.internalErrors.value };
    expect(Object.keys(shown)).toEqual(["name"]);

    data.value.name = "Ada";
    loading.value = true;
    expect(form.onSubmit()).toEqual({ ok: false, errors: [] });
    expect(submit).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
    expect(form.internalErrors.value).toEqual(shown);

    loading.value = false;
    expect(form.onSubmit().ok).toBe(true);
    expect(submit).toHaveBeenCalledOnce();
  });

  it("creating it writes nothing; the start prepares loaded data once, and that is no edit", () => {
    const { data, form } = orderForm({ trackChanges: () => true }, loaded());
    expect(data.value).toEqual(loaded());
    const stop = form.start();
    expect(data.value.email).toBeUndefined();
    expect(form.patch!.isDirty.value).toBe(false);

    // the app's own later write is not loaded data
    data.value.email = "";
    stop();
    form.start();
    expect(data.value.email).toBe("");
  });

  it("an edit made before the start, or while stopped, is an edit", () => {
    const { data, form } = orderForm({ trackChanges: () => true }, loaded());
    data.value.name = "early";
    const stop = form.start();
    expect(form.patch!.getPatch()).toEqual({ name: "early" });
    stop();
    data.value.name = "while stopped";
    form.start();
    expect(form.patch!.getPatch()).toEqual({ name: "while stopped" });
  });

  it("a section the user closed over its errors stays closed at a restart", async () => {
    const errors = ref<Record<string, string>>({ "lines.0.product": "Sold out" });
    const { form } = orderForm({ errors: () => errors.value });
    expect(form.sections.isOpen("lines")).toBe(false);
    const stop = form.start();
    expect(form.sections.isOpen("lines")).toBe(true);
    form.sections.setOpen("lines", false);
    stop();
    form.start();
    expect(form.sections.isOpen("lines")).toBe(false);
    errors.value = { "lines.0.product": "Still sold out" };
    await nextTick();
    expect(form.sections.isOpen("lines")).toBe(true);
  });

  it("a tuple is filled at its start, once", () => {
    const { def, formData } = createAsFormDef(BoxForm);
    const change = vi.fn();
    const form = createForm(
      { def: () => def, formData: () => formData, emits: { change } },
      { texts },
    );
    formData.value = {} as typeof formData.value;
    form.start();
    const tuple = createTupleField(
      form.handle,
      { path: computed(() => "size") },
      defOf(def, "size") as FormTupleFieldDef,
    );
    expect(formData.value).toEqual({});
    tuple.start()();
    tuple.start();
    expect(formData.value).toEqual({ size: [undefined, undefined] });
    expect(change).toHaveBeenCalledOnce();
  });
});

// WHY: a refused submit put its errors on the fields until each was edited itself: the one of a rule
// that compares fields stayed after the other field was corrected, also after a submit that went out.
describe("the errors of the last submit while the data changes", () => {
  interface Compared {
    gift: boolean;
    greeting?: string;
    note?: string;
  }
  const ASK = "Write a greeting";

  async function refused() {
    const { def, formData } = createAsFormDef(ComparedForm);
    const data = formData as { value: Compared };
    data.value = { gift: true };
    const form = createForm<{ value: Compared }>(
      { def: () => def, formData: () => data },
      { texts },
    );
    const at = (path: string) =>
      fieldAt(form as unknown as Form<OrderData>, root, defOf(def, path));
    const gift = at("gift");
    const units = running([form, gift]);
    expect(form.onSubmit()).toEqual({ ok: false, errors: [{ path: "gift", message: ASK }] });
    expect(gift.error.value).toBe(ASK);
    // The page has shown it.
    await nextTick();
    return { data, form, gift, units, at };
  }

  it("an error goes when the other field is corrected, and comes back with it", async () => {
    const { data, form, gift } = await refused();
    data.value.greeting = "Hi";
    await nextTick();
    expect([gift.error.value, form.internalErrors.value]).toEqual([undefined, {}]);
    data.value.greeting = "";
    await nextTick();
    expect(gift.error.value).toBe(ASK);
  });

  it("a submit that goes out leaves none, right after the correction too", async () => {
    const { data, form, gift } = await refused();
    data.value.greeting = "Hi";
    expect(form.onSubmit()).toMatchObject({ ok: true });
    expect([gift.error.value, form.internalErrors.value]).toEqual([undefined, {}]);
  });

  it("an error of the app stays until its field is edited, whatever its text", async () => {
    const { data, form, gift } = await refused();
    form.setErrors({ gift: ASK });
    data.value.greeting = "Hi";
    await nextTick();
    expect(gift.error.value).toBe(ASK);
    form.onSubmit();
    expect(gift.error.value).toBe(ASK);
    data.value.gift = false;
    await nextTick();
    expect(gift.error.value).toBeUndefined();
  });

  it("the error of a rule of a control goes as well, from the field around it too", async () => {
    const { data, form, units, at } = await refused();
    const note = units.add(at("note"));
    const control = units.add(
      createField<unknown>(
        form.handle,
        { path: computed(() => "note") },
        {
          getValue: () => data.value.note,
          setValue: () => {},
          path: () => "note",
          rules: [(_, all) => (all as { value: Compared }).value.greeting === "Hi" || "Say Hi"],
        },
      ),
    );
    data.value.greeting = "Hey";
    form.onSubmit();
    expect([note.error.value, control.error.value]).toEqual(["Say Hi", "Say Hi"]);
    data.value.greeting = "Hi";
    await nextTick();
    expect([note.error.value, control.error.value]).toEqual([undefined, undefined]);
  });

  it("the error of a field that is not on the page goes too", async () => {
    const { data, form, units } = await refused();
    units.stop();
    form.start();
    await nextTick();
    expect(form.hiddenErrors.value).toMatchObject([{ path: "gift", message: ASK }]);
    data.value.greeting = "Hi";
    await nextTick();
    expect(form.hiddenErrors.value).toEqual([]);
  });
});

// WHY: the errors of a refused submit stayed in the last language until their fields were edited.
describe("the errors of the last submit in another language", () => {
  const locale = ref("en");
  const german = createUiTexts({ locale: () => locale.value, dicts: shallowRef({}) });

  function refused() {
    locale.value = "en";
    const { def, formData } = createAsFormDef(OrderForm);
    const data = formData as OrderData;
    data.value = { name: "", email: "no", lines: [] };
    const errors = ref<Record<string, string>>({ lines: "Name is required" });
    const form = createForm<OrderData>(
      { def: () => def, formData: () => data, errors: () => errors.value },
      { texts: german },
    );
    const name = fieldAt(form, root, defOf(def, "name"));
    const email = fieldAt(form, root, defOf(def, "email"));
    running([form, name, email]);
    form.onSubmit();
    return { data, form, name, email };
  }

  it("are read again, with the texts that arrive later too; those of the server stay", async () => {
    const { form, name, email } = refused();
    expect(name.error.value).toBe("Name is required");
    german.merge("de", { "Name is required": "Name fehlt" });
    locale.value = "de";
    await nextTick();
    expect(name.error.value).toBe("Name fehlt");
    expect(form.internalErrors.value.name).toBe("Name fehlt");
    const before = email.error.value;
    german.merge("de", { [before!]: "Keine E-Mail" });
    await nextTick();
    expect(form.errors.value).toEqual({ lines: "Name is required" });
    locale.value = "en";
    await nextTick();
    expect(name.error.value).toBe("Name is required");
  });

  it("a field edited since shows what is true now, and one of the app keeps its error", async () => {
    const { data, form, name, email } = refused();
    data.value.name = "Ada";
    await nextTick();
    form.setErrors({ email: "Taken" });
    german.merge("de", { "Name is required": "Name fehlt" });
    locale.value = "de";
    await nextTick();
    expect(name.error.value).toBeUndefined();
    expect(email.error.value).toBe("Taken");
  });
});
