import { createFormData, type FormObjectFieldDef } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { computed, effect, nextTick, shallowRef, watchEffect } from "vue";
import { fieldOf, root, texts } from "../__tests__/form-helpers";
import {
  BrokenForm,
  FailingForm,
  LabelledForm,
  LockedForm,
  OrderForm,
} from "../__tests__/fixtures/throwing-form.as";
import { createArrayField } from "./array-field";
import { createAsFormDef } from "./create-as-form-def";
import { createForm, type FormOptions } from "./create-form";
import { createFieldModel, type FieldModel } from "./field-model";
import { createOptionalField } from "./optional-field";
import { createUnionField } from "./union-field";
import { createFieldAccess } from "./field-access";

installDynamicResolver();

type Row = Record<string, any>;

let log: MockInstance;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** The fields the console names, in order. */
const named = () => log.mock.calls.map(([message]) => /field "(.*)" threw/.exec(message)?.[1]);

function formOf(
  type: typeof OrderForm | typeof BrokenForm | typeof LabelledForm | typeof LockedForm,
  value?: Row,
  options: Partial<FormOptions<{ value: Row }>> = {},
  onError?: (error: unknown, path: string) => void,
) {
  const { def, formData } = createAsFormDef(type as typeof OrderForm);
  const data = formData as unknown as { value: Row };
  if (value) data.value = value;
  const form = createForm<{ value: Row }>(
    { def: () => def, formData: () => data, ...options },
    { texts, onError },
  );
  const field = (path: string) =>
    createFieldModel(
      form.handle,
      root,
      { field: fieldOf(def, path) },
      { id: path, level: 0, locale: () => undefined, texts },
    );
  return { def, data, form, field };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

/** The fields started in the order of the form, as a page does it. */
async function started(it: ReturnType<typeof formOf>, paths: string[]) {
  const stops = [it.form.start(), ...paths.map((path) => it.field(path).start())];
  await settle();
  return () => stops.forEach((stop) => stop());
}

describe("a @ui.form.fn.value that throws while defaults are made", () => {
  it("reads the new data, and a value another one computes", () => {
    const expected = { title: "0 LINES", label: "0 lines", count: 0, lines: [] };
    expect(createAsFormDef(OrderForm).formData.value).toEqual(expected);
    expect(createAsFormDef(OrderForm, { a: 1 }).formData.value).toEqual(expected);
    expect(createFormData(OrderForm).value).toEqual(expected);
    expect(log).not.toHaveBeenCalled();
  });

  it("leaves its field unset, the others get theirs, and the console names each field once", () => {
    const { value } = createFormData(BrokenForm);
    expect(value).toStrictEqual({
      name: "",
      parts: [],
      codes: [],
      pack: "",
      place: [0, undefined],
    });
    expect(named()).toEqual(["boss", "address", "team_name", "size", "place.1"]);
    expect(log.mock.calls[0]).toEqual([
      '[atscript-ui] The @ui.form.fn.value of the field "boss" threw.',
      expect.any(TypeError),
    ]);
  });

  it("is not told twice by a form, whose read-only fields compute theirs again", async () => {
    const it = formOf(BrokenForm);
    expect(named()).toEqual(["boss", "address", "size", "place.1"]);
    log.mockClear();
    // A paragraph shows its value, and writes none.
    expect(it.field("about").shown.value.value).toBeUndefined();
    const stop = await started(it, ["name", "boss", "team_name"]);
    expect(new Set(named())).toEqual(new Set(["about", "team_name"]));
    expect(log).toHaveBeenCalledTimes(2);
    it.data.value.team = { name: "Red", boss: "Ann" };
    await nextTick();
    expect(it.data.value.team_name).toBe("Red");
    expect(it.data.value).not.toHaveProperty("boss");
    stop();
  });

  it("a reset and what a user adds: the same, and the app's own handler gets it", async () => {
    const onError = vi.fn();
    const it = formOf(BrokenForm, { name: "A", parts: [], codes: [] }, {}, onError);
    const told = () => onError.mock.calls.splice(0).map(([, path]) => path);
    log.mockClear();
    const stop = it.form.start();
    const scopeAt = (path: string) => ({
      path: createFieldAccess(it.form.handle, root).joinPath(path),
    });
    const rows = (path: string) =>
      createArrayField(it.form.handle, scopeAt(path), fieldOf(it.def, path) as never);
    rows("parts").addItem();
    expect(it.data.value.parts).toEqual([{ name: "" }]);
    expect(told()).toEqual(["parts.0.shelf"]);
    rows("codes").addItem();
    expect(it.data.value.codes).toEqual([undefined]);
    expect(told()).toEqual(["codes.0"]);
    const toggle = (path: string) =>
      createOptionalField(it.form.handle, root, fieldOf(it.def, path)).toggle(true);
    // Only the value shows that it is switched on.
    toggle("size");
    expect(it.data.value.size).toBe(0);
    expect(told()).toEqual(["size"]);
    toggle("box");
    expect(it.data.value.box).toEqual({ size: 0 });
    expect(told()).toEqual(["box.colour"]);
    const pack = it.field("pack").fixed.model;
    const union = createUnionField(it.form.handle, scopeAt("pack"), {
      field: fieldOf(it.def, "pack"),
      model: pack,
    });
    union.changeVariant(1);
    expect(pack.value).toEqual({ size: 0 });
    expect(told()).toEqual(["pack.colour"]);
    await it.form.reset();
    expect(it.data.value).toEqual({
      name: "",
      parts: [],
      codes: [],
      pack: "",
      place: [0, undefined],
    });
    expect(told()).toEqual(["boss", "address", "size", "place.1"]);
    expect(log).not.toHaveBeenCalled();
    stop();
  });
});

describe("a computed field that throws", () => {
  const PATHS = ["title", "label", "count"];

  it("says nothing when a field below computes what it reads", async () => {
    const it = formOf(OrderForm, { lines: ["a"] });
    const stop = await started(it, PATHS);
    expect(it.data.value).toEqual({
      title: "1 LINES",
      label: "1 lines",
      count: 1,
      lines: ["a"],
    });
    expect(log).not.toHaveBeenCalled();
    stop();
  });

  it("says once what it throws, and again only for another error or after it worked", async () => {
    const it = formOf(OrderForm, { note: "" });
    const stop = await started(it, ["count"]);
    expect(named()).toEqual(["count"]);
    const times = async () => {
      await settle();
      return named().length;
    };
    it.data.value = { note: "b" };
    expect(await times()).toBe(1);
    it.data.value = { note: "b", lines: null };
    expect(await times()).toBe(2);
    it.data.value = { note: "b", lines: [] };
    expect(await times()).toBe(2);
    expect(it.data.value.count).toBe(0);
    it.data.value = { note: "b", lines: null };
    expect(await times()).toBe(3);
    stop();
  });
});

// WHY: `shown` says what it said before after a throw, for all of the field: it stayed enabled.
it("`readShown` has what is new of a field one of whose texts threw", () => {
  const { data, field } = formOf(LabelledForm, { title: "", owner: { name: "Ann" } });
  const title = field("title");
  expect(title.readShown()).toEqual(title.shown.value);
  const stop = watchEffect(() => void title.readShown(), { flush: "post" });
  data.value = { title: "", lock: true };
  expect(() => title.readShown()).toThrow("name");
  expect(title.readShown()).toMatchObject({
    label: "Of Ann",
    placeholder: "Locked",
    disabled: true,
  });
  stop();
});

/** What a field says once each of its functions that throw has done so. */
function saidBy(field: FieldModel) {
  for (let run = 0; run < 5; run++) {
    try {
      return field.readShown();
    } catch {
      // The next one may be the turn of another function.
    }
  }
  throw new Error("It throws for good.");
}

// WHY: each function got an `entry` with the state and the options of the field in it, so one of these
// that threw kept every text of the field at the old data.
it("the texts of a field follow while its state or its options throw", () => {
  const { data, field } = formOf(LockedForm, {
    title: "a",
    name: "Ann",
    lock: { isOn: false },
    names: ["a"],
  });
  const title = field("title");
  const said = () => saidBy(title);
  // A computed says what it said before only while something follows it.
  const { effect: follower } = effect(() => void said(), { scheduler: () => {} });
  for (const [v, name] of ["bB", "cC"]) {
    data.value = { title: v, name };
    expect(said()).toMatchObject({ label: `Of ${name}`, hint: `Now ${v}`, disabled: false });
  }
  data.value = { title: "d", name: "D", asks: true, lock: { isOn: true } };
  expect(said()).toMatchObject({ label: "Of D", hint: "Now d!", disabled: true, options: ["a"] });
  follower.stop();
});

describe("the errors of a form while a function of a field throws", () => {
  type Fails = Partial<Record<"label" | "hidden" | "rule", boolean>>;

  async function failing(value: Row) {
    const { def, formData } = createAsFormDef(FailingForm);
    const data = formData as unknown as { value: Row };
    data.value = value;
    const fails = shallowRef<Fails>({});
    const onFunctionError = vi.fn();
    const form = createForm<{ value: Row }, { fails: Fails }>(
      { def: () => def, formData: () => data, formContext: () => ({ fails: fails.value }) },
      { texts, onFunctionError },
    );
    const env = { level: 0, locale: () => undefined, texts };
    const fields = ["name", "code", "rated", "box.city"].map((path) => {
      const field =
        path === "box.city"
          ? fieldOf((fieldOf(def, "box") as FormObjectFieldDef).objectDef, "city")
          : fieldOf(def, path);
      const scope = path === "box.city" ? { path: computed(() => "box") } : root;
      return createFieldModel(form.handle, scope, { field }, { ...env, id: path });
    });
    const stops = [form.start(), ...fields.map((field) => field.start())];
    // As a page does, which shows both.
    stops.push(watchEffect(() => void [form.hiddenErrors.value, form.descendantErrorCounts.value]));
    await settle();
    const listed = () => form.hiddenErrors.value.map((one) => `${one.label}: ${one.message}`);
    const told = async () => {
      await settle();
      return onFunctionError.mock.calls.splice(0).map(([error, name]) => [error.message, name]);
    };
    return {
      form,
      data,
      rated: fields[2]!,
      fails,
      listed,
      told,
      stop: () => stops.forEach((stop) => stop()),
    };
  }

  // WHY: one computed asked for the label of each: the list stayed as it was for all of them.
  it("the banner has those of now, one without its label under the name of the field", async () => {
    const it = await failing({ name: "", code: "a", rated: "", box: { city: "" } });
    it.form.onSubmit();
    expect(it.listed()).toEqual(["Name of : Name is missing", "City: City is missing"]);
    it.fails.value = { label: true };
    it.data.value.box.city = "Bonn";
    await nextTick();
    expect(it.listed()).toEqual(["name: Name is missing"]);
    it.data.value.code = "";
    await nextTick();
    expect(it.listed()).toEqual(["name: Name is missing", "Code: Code is missing"]);
    expect(await it.told()).toEqual([["no label", '@ui.form.fn.label of the field "name"']]);
    it.fails.value = {};
    expect(it.listed()).toEqual(["Name of Bonn: Name is missing", "Code: Code is missing"]);
    it.stop();
  });

  it("the banner has the error of a field that does not say whether it is hidden", async () => {
    const it = await failing({ name: "a", code: "", rated: "", box: { city: "" } });
    it.fails.value = { hidden: true };
    it.form.onSubmit();
    expect(it.listed()).toEqual(["Code: Code is missing", "City: City is missing"]);
    it.data.value.box.city = "Bonn";
    await nextTick();
    expect(it.listed()).toEqual(["Code: Code is missing"]);
    expect(await it.told()).toEqual([["no answer", '@ui.form.fn.hidden of the field "code"']]);
    it.stop();
  });

  // WHY: the rule threw in the computed of all errors, and those of the fields behind it were not in.
  it("a rule that throws keeps no error of another field out", async () => {
    const it = await failing({ name: "", code: "a", rated: "x", box: { city: "" } });
    it.form.onSubmit();
    const counts = () => Object.fromEntries(it.form.descendantErrorCounts.value);
    expect(it.listed()).toEqual(["Name of : Name is missing", "City: City is missing"]);
    const all = { name: 1, rated: 1, box: 1 };
    expect(counts()).toMatchObject(all);
    for (const [rated, city] of [
      ["y", ""],
      ["x", "Bonn"],
    ]) {
      Object.assign(it.data.value, { rated, box: { city } });
      await nextTick();
    }
    expect(counts()).not.toHaveProperty("box");
    expect(it.rated.error.value).toBe("Not x");
    it.fails.value = { rule: true };
    it.data.value.box.city = "";
    await nextTick();
    expect(it.listed()).toEqual(["Name of : Name is missing", "City: City is missing"]);
    // The field shows what its rule said last, and counts. It throws once, for its component.
    expect(counts()).toMatchObject(all);
    expect(() => it.rated.error.value).toThrow("no rates");
    expect(it.rated.error.value).toBe("Not x");
    expect(await it.told()).toEqual([["no rates", 'validation of the field "rated"']]);
    it.fails.value = {};
    it.data.value.rated = "y";
    await nextTick();
    expect(counts()).not.toHaveProperty("rated");
    it.stop();
  });

  it("a rule that throws from the start gives its field no error, and the others theirs", async () => {
    const it = await failing({ name: "a", code: "a", rated: "x", box: { city: "" } });
    it.fails.value = { rule: true };
    // Its validator is that of all fields.
    expect(() => it.form.onSubmit()).toThrow("no rates");
    expect(it.listed()).toEqual(["City: City is missing"]);
    expect(Object.fromEntries(it.form.descendantErrorCounts.value)).toEqual({
      box: 1,
      "box.city": 1,
    });
    it.stop();
  });
});
