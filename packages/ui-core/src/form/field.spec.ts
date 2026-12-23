import { getUiTexts } from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { computed, createSSRApp, nextTick, reactive, ref, type Ref } from "vue";
import { renderToString } from "vue/server-renderer";
import { createField, type UseAsFieldOptions } from "./field";
import { createFormState } from "./form-state";
import type { TFormFieldRegistration, TFormState } from "./types";

const { t } = getUiTexts();
const root = { path: computed(() => "") };

/** A started field of a form whose state records the registrations. */
function setupFormField(
  opts: Partial<UseAsFieldOptions> & { getValue?: () => unknown },
  formStateOverrides?: Partial<TFormState>,
) {
  // Shared ref so getValue/setValue stay in sync when no custom ones given
  const valueRef = ref(opts.getValue ? opts.getValue() : "") as Ref<unknown>;

  const formState = reactive<TFormState>({
    firstSubmitHappened: false,
    firstValidation: "on-change",
    freshFields: new Set<symbol>(),
    register: vi.fn(),
    unregister: vi.fn(),
    displayText: () => "",
    ...formStateOverrides,
  });
  const field = createField({ t, state: formState }, root, {
    getValue: () => valueRef.value,
    setValue: (v: unknown) => {
      valueRef.value = v;
    },
    path: () => "field",
    ...opts,
  });
  return { ...field, field, formState, stop: field.start() };
}

/** Get the registration that was passed to formState.register */
function getRegistration(formState: TFormState): TFormFieldRegistration {
  const mock = formState.register as ReturnType<typeof vi.fn>;
  return mock.mock.calls[0]![1];
}

/** Get the symbol id that was passed to formState.register */
function getRegisteredId(formState: TFormState): symbol {
  const mock = formState.register as ReturnType<typeof vi.fn>;
  return mock.mock.calls[0]![0];
}

/** A field whose value every rule refuses, in a form with a real state. */
function setupInForm(initial = "") {
  const form = createFormState({ texts: getUiTexts() });
  form.start();
  const value = ref(initial);
  const field = createField({ t, state: form.formState }, root, {
    getValue: () => value.value,
    setValue: (v: string) => {
      value.value = v;
    },
    rules: [() => "err"],
    path: () => "field",
  });
  return { form, value, field };
}

describe("createField", () => {
  // ── model ─────────────────────────────────────────────────

  it("model.get calls getValue", () => {
    const getValue = vi.fn(() => "hello");
    const { model } = setupFormField({ getValue });
    expect(model.value).toBe("hello");
    expect(getValue).toHaveBeenCalled();
  });

  it("model.set calls setValue", () => {
    const setValue = vi.fn();
    const { model } = setupFormField({ getValue: () => "", setValue });
    model.value = "world";
    expect(setValue).toHaveBeenCalledWith("world");
  });

  // ── error — inactive ─────────────────────────────────────

  it("error returns undefined when validation is inactive (not touched, not submitted)", () => {
    const { error } = setupFormField({
      rules: [() => "Required"],
    });
    // on-change mode, not touched, not submitted => inactive
    expect(error.value).toBeUndefined();
  });

  // ── error — active ───────────────────────────────────────

  it("error returns rule error when on-change mode and touched", async () => {
    const valueRef = ref("initial");
    const { error, model: _model } = setupFormField({
      getValue: () => valueRef.value,
      setValue: (v: unknown) => {
        valueRef.value = v as string;
      },
      rules: [() => "Required"],
    });
    // Trigger the watcher by changing the underlying ref
    valueRef.value = "changed";
    await nextTick();
    // Now touched is true, on-change is active
    expect(error.value).toBe("Required");
  });

  it("error returns external error with priority over rule errors", async () => {
    const valueRef = ref("");
    const { error, formState } = setupFormField({
      getValue: () => valueRef.value,
      setValue: (v: unknown) => {
        valueRef.value = v as string;
      },
      rules: [() => "Rule error"],
    });
    // Touch the field so validation is active
    valueRef.value = "x";
    await nextTick();
    expect(error.value).toBe("Rule error");

    // Set external error via the registered callbacks
    const registration = getRegistration(formState);
    registration.callbacks.setExternalError("External error");
    await nextTick();

    expect(error.value).toBe("External error");
  });

  // ── validation modes ──────────────────────────────────────

  it("on-change: active after touch or after firstSubmitHappened", async () => {
    const valueRef = ref("");
    const { error } = setupFormField(
      {
        getValue: () => valueRef.value,
        setValue: (v: unknown) => {
          valueRef.value = v as string;
        },
        rules: [() => "err"],
      },
      { firstValidation: "on-change" },
    );

    // Not touched, not submitted -> inactive
    expect(error.value).toBeUndefined();

    // Touch -> active
    valueRef.value = "a";
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("on-change: active after firstSubmitHappened", async () => {
    const { error, formState } = setupFormField(
      { rules: [() => "err"] },
      { firstValidation: "on-change" },
    );
    expect(error.value).toBeUndefined();
    formState.firstSubmitHappened = true;
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("on-blur: active after blur or after firstSubmitHappened", async () => {
    const { error, onBlur } = setupFormField(
      { rules: [() => "err"] },
      { firstValidation: "on-blur" },
    );
    expect(error.value).toBeUndefined();

    onBlur();
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("on-blur: active after firstSubmitHappened", async () => {
    const { error, formState } = setupFormField(
      { rules: [() => "err"] },
      { firstValidation: "on-blur" },
    );
    expect(error.value).toBeUndefined();
    formState.firstSubmitHappened = true;
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("touched-on-blur: active only after touch AND blur, or after firstSubmitHappened", async () => {
    const valueRef = ref("");
    const { error, onBlur } = setupFormField(
      {
        getValue: () => valueRef.value,
        setValue: (v: unknown) => {
          valueRef.value = v as string;
        },
        rules: [() => "err"],
      },
      { firstValidation: "touched-on-blur" },
    );

    // Neither touched nor blurred
    expect(error.value).toBeUndefined();

    // Only touched (not blurred) -> still inactive
    valueRef.value = "a";
    await nextTick();
    expect(error.value).toBeUndefined();

    // Now blur -> active (touched AND blurred)
    onBlur();
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("touched-on-blur: active after firstSubmitHappened", async () => {
    const { error, formState } = setupFormField(
      { rules: [() => "err"] },
      { firstValidation: "touched-on-blur" },
    );
    expect(error.value).toBeUndefined();
    formState.firstSubmitHappened = true;
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("on-submit: active only after firstSubmitHappened", async () => {
    const valueRef = ref("");
    const { error, onBlur, formState } = setupFormField(
      {
        getValue: () => valueRef.value,
        setValue: (v: unknown) => {
          valueRef.value = v as string;
        },
        rules: [() => "err"],
      },
      { firstValidation: "on-submit" },
    );

    // Touch + blur should NOT activate
    valueRef.value = "a";
    await nextTick();
    onBlur();
    await nextTick();
    expect(error.value).toBeUndefined();

    // Submit activates it
    formState.firstSubmitHappened = true;
    await nextTick();
    expect(error.value).toBe("err");
  });

  it("none: never active", async () => {
    const valueRef = ref("");
    const { error, onBlur, formState } = setupFormField(
      {
        getValue: () => valueRef.value,
        setValue: (v: unknown) => {
          valueRef.value = v as string;
        },
        rules: [() => "err"],
      },
      { firstValidation: "none" },
    );

    valueRef.value = "a";
    await nextTick();
    onBlur();
    await nextTick();
    formState.firstSubmitHappened = true;
    await nextTick();
    expect(error.value).toBeUndefined();
  });

  // ── clearErrors ───────────────────────────────────────────

  it("clearErrors resets touched, blur, submitError, externalError", async () => {
    const valueRef = ref("");
    const { error, onBlur, formState } = setupFormField({
      getValue: () => valueRef.value,
      setValue: (v: unknown) => {
        valueRef.value = v as string;
      },
      rules: [() => "err"],
    });

    // Touch + blur to make validation active
    valueRef.value = "x";
    await nextTick();
    onBlur();
    await nextTick();
    expect(error.value).toBe("err");

    // Call clearErrors through the registered callbacks
    const registration = getRegistration(formState);
    registration.callbacks.clearErrors();
    await nextTick();

    // After clear, touched and blur are reset -> validation inactive -> no error
    expect(error.value).toBeUndefined();
  });

  // ── reset ─────────────────────────────────────────────────

  // The form resets its data to the empty-form values itself (since 0.1.177);
  // a field without `resetValue` must not overwrite that — before, it wrote
  // `""` whatever the field's type.
  it("reset leaves the model alone when no resetValue is set", () => {
    const valueRef = ref(42);
    const setValue = vi.fn();
    const { formState } = setupFormField({ getValue: () => valueRef.value, setValue });

    const registration = getRegistration(formState);
    registration.callbacks.reset();
    expect(setValue).not.toHaveBeenCalled();
    expect(valueRef.value).toBe(42);
  });

  it("reset sets model to custom resetValue when provided", () => {
    const valueRef = ref("hello");
    const { formState } = setupFormField({
      getValue: () => valueRef.value,
      setValue: (v: unknown) => {
        valueRef.value = v as string;
      },
      resetValue: "default",
    });

    const registration = getRegistration(formState);
    registration.callbacks.reset();
    expect(valueRef.value).toBe("default");
  });

  // A field whose value lives outside the form data can ask to be unset.
  it("reset writes an explicit `resetValue: undefined`", () => {
    const setValue = vi.fn();
    const { formState } = setupFormField({
      getValue: () => "hello",
      setValue,
      resetValue: undefined,
    });

    getRegistration(formState).callbacks.reset();
    expect(setValue).toHaveBeenCalledWith(undefined);
  });

  // ── watcher ───────────────────────────────────────────────

  it("watcher clears submitError and externalError when model changes", async () => {
    const valueRef = ref("");
    const { error, formState } = setupFormField({
      getValue: () => valueRef.value,
      setValue: (v: unknown) => {
        valueRef.value = v as string;
      },
      rules: [() => "err"],
    });

    // Simulate submit that sets submitError via the validate callback
    const registration = getRegistration(formState);
    registration.callbacks.validate(); // sets submitError
    await nextTick();
    expect(error.value).toBe("err");

    // Set external error too
    registration.callbacks.setExternalError("external");
    await nextTick();
    expect(error.value).toBe("external"); // external has priority

    // Now change the model -> watcher should clear both
    valueRef.value = "new";
    await nextTick();
    // Validation is active (touched), but submit/external errors are cleared.
    // Rule still returns "err" so error should come from the rule.
    expect(error.value).toBe("err");
  });

  it("watcher sets touched to true when model changes", async () => {
    const valueRef = ref("");
    const { error } = setupFormField(
      {
        getValue: () => valueRef.value,
        setValue: (v: unknown) => {
          valueRef.value = v as string;
        },
        rules: [() => "err"],
      },
      { firstValidation: "on-change" },
    );

    // Not yet touched -> no error
    expect(error.value).toBeUndefined();

    // Change triggers watcher -> touched = true -> on-change is active
    valueRef.value = "x";
    await nextTick();
    expect(error.value).toBe("err");
  });

  // ── registration ──────────────────────────────────────────

  it("is registered with the form's state while started only", () => {
    const { field, formState, stop } = setupFormField({});
    expect(formState.register).toHaveBeenCalledOnce();
    const id = getRegisteredId(formState);
    stop();
    expect(formState.unregister).toHaveBeenCalledWith(id);
    field.start();
    expect(formState.register).toHaveBeenLastCalledWith(id, getRegistration(formState));
  });

  it("registration getError mirrors the displayed error (live-error feed)", async () => {
    const { model, formState } = setupFormField({
      rules: [(v) => (v ? true : "Required")],
    });
    const reg = getRegistration(formState);

    // Untouched (on-change gating) → the field displays nothing.
    expect(reg.callbacks.getError!()).toBeUndefined();

    // Touch then clear → the live rule error is what the field displays.
    model.value = "x";
    await nextTick();
    model.value = "";
    await nextTick();
    expect(reg.callbacks.getError!()).toBe("Required");

    // Fixing the value clears it — no submit involved.
    model.value = "ok";
    await nextTick();
    expect(reg.callbacks.getError!()).toBeUndefined();
  });

  // ── restart ───────────────────────────────────────────────

  it("a restart keeps the value, what was touched and the errors", async () => {
    const { form, field } = setupInForm();
    let stop = field.start();
    field.model.value = "typed";
    await nextTick();
    expect(field.error.value).toBe("err");
    stop();
    stop = field.start();
    expect([field.model.value, field.error.value]).toEqual(["typed", "err"]);

    form.setErrors({ field: "From the server" });
    stop();
    field.start();
    expect(field.error.value).toBe("From the server");
    expect(form.liveErrors.value).toEqual({ field: "From the server" });
  });

  it("a value changed while stopped counts as an edit at the next start", () => {
    const { value, field } = setupInForm();
    field.start()();
    value.value = "edited meanwhile";
    expect(field.error.value).toBeUndefined();
    field.start();
    expect(field.error.value).toBe("err");
  });

  it("a restarted field is as new to the form as before: fresh after a submit, or judged by it", () => {
    const { form, field } = setupInForm();
    let stop = field.start();
    form.submit();
    form.clearErrorsAt(new Set(["field"]));
    stop();
    stop = field.start();
    expect(field.error.value).toBe("err");
    stop();

    const added = setupInForm();
    added.form.submit();
    added.field.start()();
    added.field.start();
    expect(added.field.error.value).toBeUndefined();
  });

  it("creating a field registers nothing and follows nothing", async () => {
    const { form, value, field } = setupInForm();
    value.value = "changed";
    await nextTick();
    expect(form.registeredPaths.value.size).toBe(0);
    expect(field.error.value).toBeUndefined();
  });
});

// WHY: a server render caches no computed once something changed, so a value that is a new object
// on every read looked edited at the start: an untouched field showed its error.
// WHY: the fields of a removed row are there until the next render, and their errors opened the
// sections around them.
it("a field in a row that left its array is not judged", async () => {
  const path = ref("lines.0.size");
  const { error, field, formState } = setupFormField({
    path: () => path.value,
    rules: [() => "Required"],
  });
  field.model.value = "x";
  await nextTick();
  expect(error.value).toBe("Required");
  path.value = "lines.-1.size";
  expect(error.value).toBeUndefined();
  expect(getRegistration(formState).callbacks.validate()).toBe(true);
});

it("on a server, a value that is a new object on every read is no edit", async () => {
  const form = createFormState({ texts: getUiTexts() });
  const data = ref<string[]>();
  const app = createSSRApp({
    setup() {
      const field = createField({ t, state: form.formState }, root, {
        getValue: () => data.value ?? [],
        setValue: () => {},
        rules: [() => "err"],
        path: () => "field",
      });
      field.start();
      return () => field.error.value ?? "no error";
    },
  });
  expect(await renderToString(app)).toBe("no error");
});
