import {
  computed,
  ref,
  unref,
  type ComputedRef,
  type Unit,
  type WritableComputedRef,
} from "../reactivity";
import { createWatcher } from "../units";
import type { FieldScope, MaybeFormHandle } from "./context";
import { isInLeftRow } from "./field-access";
import { checkFormStarted, type TValidatedRegistration } from "./form-state";
import { afterPress } from "./press";
import type { TFormRule, TFormState } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface UseAsFieldOptions<TValue = any, TFormData = any, TContext = any> {
  getValue: () => TValue;
  setValue: (v: TValue) => void;
  /**
   * Run live (per the form's `firstValidation`) and at submit, where a failing
   * rule refuses it. Never while the field is hidden — its own
   * `@ui.form.hidden` / `@ui.form.fn.hidden` or an enclosing field's; shown
   * again, they run again.
   */
  rules?: TFormRule<TValue, TFormData, TContext>[];
  path: () => string;
  /**
   * Value written on form reset, after the form has reset its data to the
   * empty-form values. Left out (the usual case), the field keeps the value
   * that reset gives it; pass it (`undefined` included) for a value the form
   * data does not hold, e.g. when `getValue` / `setValue` reach state outside
   * the form data.
   */
  resetValue?: TValue;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface UseAsFieldReturn<TValue = any> {
  model: WritableComputedRef<TValue>;
  error: ComputedRef<string | undefined>;
  onBlur: () => void;
  /**
   * Reactive "changed-since-baseline" flag for THIS field. `true` when the
   * form has `track-changes` enabled AND the field at `opts.path()` differs
   * from the tracker's baseline. Recomputes whenever the change list does
   * (delegates to {@link AsFormPatchHandle.isDirtyPath}).
   *
   * Always `false` when tracking is off; reading `isDirty` never throws.
   * Granularity matches the change list: object/section containers light up
   * via their leaves' prefix, whole-array fields via exact match; an
   * array-ITEM leaf stays `false` (the array container lights up instead).
   */
  isDirty: ComputedRef<boolean>;
}

/** A field's state; while started, it is registered with its form and follows its value. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Field<TValue = any> extends UseAsFieldReturn<TValue>, Unit {
  /** What a field made in place of this one starts with ({@link RenderedField.state}). */
  state: () => FieldState;
}

/** What the user did with a field, and the error set on it. */
export interface FieldState {
  touched: boolean;
  blur: boolean;
  /** A submit has judged it. */
  judged: boolean;
  externalError?: string;
}

/** What a rule threw, and the error the field had before. */
interface Thrown {
  cause: unknown;
  before: string | undefined;
}

/** What a rendered field ({@link createFieldModel}) has over one a control registers itself. */
export interface RenderedField {
  /** Follows the field's derived value and writes it now; returns the stop. */
  derive?: () => () => void;
  /** Called for every edit of the value. */
  onEdit?: () => void;
  /** That of the field it takes the place of. */
  state?: FieldState;
}

/**
 * A field of `form` at `scope`; outside a form (no `form.state`) it validates on its own.
 *
 * `rendered`: its one rule is the form validator's verdict on it, which
 * a submit running that validator has already — so the submit leaves the rule out
 * ({@link TValidatedRegistration}). It runs while the field is hidden too, as the
 * form validator judges a hidden field: the form's banner shows its error.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createField<TValue = any, TFormData = any, TContext = any>(
  form: MaybeFormHandle,
  scope: FieldScope,
  opts: UseAsFieldOptions<TValue, TFormData, TContext>,
  rendered?: RenderedField,
): Field<TValue> {
  // A control's rules never run under a hidden field (its own flag or an
  // enclosing field's); the form validator's verdict (`rendered`) still does.
  const hidden = rendered ? undefined : scope.hidden;
  const { state: formState, data: formData, context: formContext, patch, t } = form;

  const id = Symbol("form-field");
  const submitError = ref<string>();
  const before = rendered?.state;
  const externalError = ref(before?.externalError);
  /** The value {@link externalError} was set for. */
  let erredValue: unknown;
  const touched = ref(before?.touched ?? false);
  const blur = ref(before?.blur ?? false);

  const model = computed<TValue>({
    get: opts.getValue,
    set: opts.setValue,
  });

  // Per-field dirty flag. `opts.path()` is the FULL dot-path in the same
  // path-space as `FormFieldChange.path` (the same path registered with
  // `formState` for error mapping), so it feeds the predicate directly.
  // `false` when tracking is off (no handle). Reading `patch.isDirtyPath`
  // touches the reactive change list, so this recomputes on every change.
  const isDirty = computed<boolean>(() => (patch ? patch.isDirtyPath(opts.path()) : false));

  const edits = createWatcher(model, () => {
    submitError.value = undefined;
    externalError.value = undefined;
    touched.value = true;
    // Editing a fresh field promotes it: it now participates in live
    // validation like any field that existed at submit time.
    formState?.freshFields.delete(id);
    rendered?.onEdit?.();
  });

  const isValidationActive = computed(() => {
    if (!formState?.firstValidation) return false;
    if (formState.freshFields.has(id)) return false;
    switch (formState.firstValidation) {
      case "on-change":
        return formState.firstSubmitHappened || touched.value;
      case "touched-on-blur":
        return formState.firstSubmitHappened || (blur.value && touched.value);
      case "on-blur":
        return formState.firstSubmitHappened || blur.value;
      case "on-submit":
        return formState.firstSubmitHappened;
      default:
        return false;
    }
  });

  function validate(): string | undefined {
    // The field of a removed row is there until the next render: it has no value to judge.
    if (opts.rules?.length && !unref(hidden) && !isInLeftRow(opts.path())) {
      for (const rule of opts.rules) {
        const result = rule(
          model.value as TValue,
          formData?.value as TFormData,
          formContext?.value as TContext,
        );
        if (result !== true) {
          return (result as string) || t("UI_FORM_WRONG_VALUE");
        }
      }
    }
    return undefined;
  }

  function judge(): string | undefined {
    if (externalError.value) return externalError.value;
    // Return submitError directly — validate() already ran during the submit callback,
    // calling it again here would double-validate every field on every submit.
    if (submitError.value) return submitError.value;
    if (isValidationActive.value) {
      return validate();
    }
    return undefined;
  }
  // What a rule throws is a value here: the form reads the errors of all its fields in one computed,
  // and one that throws among what it reads would keep that as it was, for all of them.
  const verdict = computed<string | undefined | Thrown>((before) => {
    try {
      return judge();
    } catch (cause) {
      return { cause, before: typeof before === "object" ? before.before : before };
    }
  });
  function verdictOrThrow(): string | undefined {
    const said = verdict.value;
    if (typeof said === "object") throw said.cause;
    return said;
  }
  // Throws once, for who shows the field, and says what it said before after that.
  const error = computed(verdictOrThrow);

  function onBlur() {
    // The error this may show would move the button the user is pressing.
    afterPress(() => {
      blur.value = true;
      // Tabbing past a fresh field counts as "considered" — promote it out of
      // freshness so its error surfaces. Without this, a user can tab through
      // an entire newly-added array item and never see its required-field
      // errors until they either type into one or submit again.
      formState?.freshFields.delete(id);
    });
  }

  const registration: TValidatedRegistration = {
    validated: !!rendered,
    path: opts.path,
    leftError: () =>
      isInLeftRow(opts.path()) || !Object.is(model.value, erredValue)
        ? undefined
        : externalError.value,
    callbacks: {
      validate: () => {
        submitError.value = validate();
        return submitError.value || true;
      },
      clearErrors: () => {
        touched.value = false;
        blur.value = false;
        submitError.value = undefined;
        externalError.value = undefined;
      },
      reset: () => {
        if ("resetValue" in opts) model.value = opts.resetValue as TValue;
      },
      setExternalError: (msg?: string) => {
        externalError.value = msg;
        erredValue = model.value;
      },
      // Live-error feed: reading the cached computed inside the
      // form's aggregation computed subscribes it to THIS field's displayed
      // error, so badges update the moment the display does.
      getError: verdictOrThrow,
    },
    errorBefore: () => {
      const said = verdict.value;
      return typeof said === "object" ? said.before : said;
    },
  };

  // Whether the field had been judged by a submit when it last stopped: to the
  // form, a field that registers after a submit is a new one.
  let judged = before?.judged ?? false;
  let started = false;
  function start() {
    const stopDeriving = rendered?.derive?.();
    // The derived value a new field gets is no edit of it.
    if (stopDeriving && !started) edits.settle();
    started = true;
    if (formState) checkFormStarted(formState, opts.path());
    formState?.register(id, registration);
    if (judged) formState?.freshFields.delete(id);
    // After registering: an edit made since the last stop makes the field no fresh one.
    const unwatch = edits.start();
    return () => {
      stopDeriving?.();
      unwatch();
      if (!formState) return;
      judged = isJudged(formState);
      formState.unregister(id);
    };
  }
  const isJudged = (state: TFormState) => state.firstSubmitHappened && !state.freshFields.has(id);
  const state = (): FieldState => ({
    touched: touched.value,
    blur: blur.value,
    judged: !!formState && isJudged(formState),
    externalError: externalError.value,
  });

  return { model, error, onBlur, isDirty, state, start };
}
