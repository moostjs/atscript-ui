import {
  buildDescendantErrorCounts,
  createFormData,
  createFormValueResolver,
  deepClone,
  deepEqual,
  deleteByPath,
  fieldsAlongPath,
  getByPath,
  getDeclaredFormAction,
  setByPath,
  getFormValidator,
  keptPaths,
  FORM_ERROR_KEY,
  hasFieldMeta,
  isFieldHidden,
  iteratePathAncestors,
  mergeErrorMaps,
  normalizeLoadedEmpty,
  formPayload,
  omitPaths,
  resolveFieldProp,
  resolveFormProp,
  META_DESCRIPTION,
  META_LABEL,
  UI_FORM_FN_DESCRIPTION,
  UI_FORM_FN_HIDDEN,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_SUBMIT_DISABLED,
  UI_FORM_FN_SUBMIT_HIDDEN,
  UI_FORM_FN_SUBMIT_TEXT,
  UI_FORM_FN_TITLE,
  UI_FORM_SUBMIT_HIDDEN,
  UI_FORM_SUBMIT_TEXT,
  type ClientFactory,
  type FormDef,
  type FormFieldDef,
  type FormFieldChange,
  type TOptionalMode,
  type UiTexts,
} from "@atscript/ui";
import { buildFieldEntry, type TFnScope } from "@atscript/ui-fns";
import { createAskApp, logFormError } from "../ask-app";
import {
  computed,
  nextTick,
  ref,
  toRaw,
  watch,
  type ComputedRef,
  type Ref,
  type Unit,
} from "../reactivity";
import { createWatcher } from "../units";
import { createFormAmounts, type RescaledAmount } from "./amounts";
import { emptyScope } from "./child-fields";
import type { FormHandle } from "./context";
import { defaultErrors, hasComputedFields, writeComputedValues } from "./derived-values";
import { createExternalErrors } from "./external-errors";
import { fieldDisplayText, type UseAsDataReturn } from "./field-data";
import { createAsFormPatch, type AsFormPatchHandle } from "./form-patch";
import { createFormState } from "./form-state";
import { isUnloadedRow } from "./optional-field";
import { isSameForm } from "./same-form";
import { followPresses } from "./press";
import { createNestedSectionsStore, type AsNestedSectionsStore } from "./sections-store";
import type { TAsChangeType, TAsFormError, TAsHiddenError, TFormState } from "./types";

/**
 * What the state of a form reads ({@link createForm}). Each reactive option is a
 * **getter**, so a change is followed without owning a `Ref`.
 *
 * Generic `TFormData` / `TFormContext` mirror the `<AsForm>` component
 * generics. They flow through to emitted callbacks; if you build a custom
 * form root with a known data shape, pin them at the call site.
 */
export interface FormOptions<TFormData = unknown, TFormContext = unknown> {
  /** Form definition produced by `createAsFormDef(type)`. Reactive. */
  def: () => FormDef;
  /**
   * Externally-managed form data container `{ value: domainData }`. When
   * unset, the composable creates an internal one initialized to `{}`.
   */
  formData?: () => TFormData | undefined;
  /** Reactive form context — exposed to validators, scope, slots, and emits. */
  formContext?: () => TFormContext | undefined;
  /** First-validation strategy. Defaults to `"on-change"`. */
  firstValidation?: () => TFormState["firstValidation"] | undefined;
  /** Server-supplied errors keyed by absolute dotted path (`__form` for form-level). */
  errors?: () => Record<string, string | undefined> | undefined;
  /** Per-form value-help client factory. Falls back to the app-wide default when unset. */
  clientFactory?: () => ClientFactory | undefined;
  /**
   * Whether the form's sections (collapsible objects and arrays) start open — also one that
   * appears later. Default: closed, array rows and required arrays aside. Ignored with a store
   * provided above the form (`provideAsNestedSectionsStore({ defaultOpen })` says it there).
   */
  defaultOpenSections?: () => boolean | undefined;
  /**
   * How the form offers its optional scalar fields (matches `Props.optionalMode`):
   * `"business"` (a plain input) or `"technical"` (the tri-state). Unset: the
   * app-wide default (`setDefaultOptionalMode`, else `"business"`). A field's
   * `@ui.form.optionalMode` wins. Read when the fields mount.
   */
  optionalMode?: () => TOptionalMode | undefined;
  /**
   * Busy-state flag. When `true`, the form is locked (inert + overlay), the
   * default submit button is disabled and a submit does nothing. `<AsWfForm>` wires this to its
   * server round-trip so consumers can drop their own submit overrides.
   */
  loading?: () => boolean | undefined;

  /**
   * Enable change tracking. When `true`, the composable captures a deep-clone
   * baseline of the form data (the moment it becomes available) and exposes a
   * {@link AsFormPatchHandle} via `slotProps`, the return value (`patch`), and
   * the form's context (read with `useAsFormPatch()`). When falsy
   * (default), there is ZERO overhead — no baseline, no deep watch, and
   * `useAsFormPatch()` throws. Reactive.
   */
  trackChanges?: () => boolean | undefined;

  /**
   * Outbound callbacks. Customer form roots typically wire these to
   * `defineEmits`; advanced uses can pass plain functions.
   */
  emits?: {
    submit?: (data: TAsFormValue<TFormData>) => void;
    error?: (errors: TAsFormError[]) => void;
    action?: (name: string, data: TAsFormValue<TFormData>) => void;
    unsupportedAction?: (name: string, data: TAsFormValue<TFormData>) => void;
    change?: (
      type: TAsChangeType,
      path: string,
      value: unknown,
      formData: TAsFormValue<TFormData>,
    ) => void;
  };
}

/**
 * The value inside a `{ value }` form-data container (`value` may be
 * optional): what the `submit`, `action`, `unsupportedAction` and `change`
 * callbacks (and `<AsForm>`'s events) receive. `any` for an `any` container,
 * `unknown` when the container has no `value`.
 */
export type TAsFormValue<TFormData> = 0 extends 1 & TFormData
  ? any
  : TFormData extends { value?: infer V }
    ? V
    : unknown;

/**
 * What a submit from code returns (`useAsForm().onSubmit()`, `submit()` of an
 * `<AsForm>`), next to what the form reports itself: `{ ok: true, data }` with the
 * submitted data, or `{ ok: false, errors }` with the errors that stopped it (none while the form is `loading`). With `firstValidation: "none"` nothing is
 * validated, so a submit always returns `ok: true`.
 */
export type TAsFormSubmitResult<TFormData> =
  | { ok: true; data: TAsFormValue<TFormData> }
  | { ok: false; errors: TAsFormError[] };

export interface UseAsFormReturn<TFormData = unknown, TFormContext = unknown> {
  /** Reactive form-data container `{ value: domainData }`. */
  data: ComputedRef<TFormData>;
  /** Effective external errors (post-dismissal), excluding `__form`. */
  errors: ComputedRef<Record<string, string | undefined> | undefined>;
  /**
   * Form-level error message (post banner-dismissal): the root interface's
   * `@ui.form.validate` error (live after the first submit), else the
   * external `__form` error.
   */
  formError: ComputedRef<string | undefined>;
  /**
   * The errors no field on the page shows, each with a label (post banner-dismissal): what the
   * form's banner lists below {@link formError}. Those of fields hidden where they are — by their
   * own `@ui.form.hidden` / `@ui.form.fn.hidden` or an enclosing field's, rendered or not — and
   * those at a path where no field is. Every source counts — a submit, live validation, a server
   * error at the path or below the field, `setErrors`.
   */
  hiddenErrors: ComputedRef<TAsHiddenError[]>;
  /** The errors of the form's own validation that refused the last submit, while they hold. */
  internalErrors: Ref<Record<string, string>>;
  /**
   * Return the form's fields to what a newly created form holds
   * (`createFormData` — annotation defaults included, optional fields absent;
   * loaded values are not kept). Properties of the data that are not form
   * fields (an edit form's version column, navigation rows) are left as they
   * are. The field subtree remounts (`remountKey`); touched state, submit and
   * live errors are cleared; a server error (`errors`) is dismissed where the
   * reset changed the value — on other paths, and the external `__form`
   * banner, it stays. When `trackChanges` is enabled, the post-reset state
   * becomes the new clean baseline. Focus is left alone: `<AsForm>` moves it
   * to the first field control when the reset removed or disabled the
   * focused element.
   */
  reset: () => Promise<void>;
  /**
   * Discard unsaved edits: return the form's fields to the change-tracking
   * baseline — the loaded data, or what the last `reset()`, `patch.rebase()`,
   * `patch.rebaseOnto(upstream)` or clean swap of the data's `value` made the
   * baseline. Otherwise like {@link reset} (fields only, remount, error
   * clearing, focus), except that no `resetValue` is written and the baseline
   * stays, so the form is clean afterwards. Without `trackChanges`, or before
   * real data has arrived, it does nothing.
   */
  revert: () => Promise<void>;
  /**
   * Imperatively clear ALL error state: per-field (touched / blur / submit /
   * external via `useAsState().clearErrors`) plus the form-level submit-time
   * error map that feeds the descendant-count badges.
   */
  clearErrors: () => void;
  /**
   * Set errors by path, `__form` for the form's own; those set before go. One where no field is on
   * the page is listed in {@link hiddenErrors}, and moves to its field when that comes.
   */
  setErrors: (errors: Record<string, string>) => void;
  /**
   * Trigger submit. Applies the type's `@normalize.*` (trim, case) to the data,
   * validates the result and emits it with `submit` on success, `error` on
   * validation failure. While the form is `loading` it does nothing. The form
   * data itself is left as typed. Returns the outcome ({@link TAsFormSubmitResult}).
   *
   * As the handler of a `<form>` it takes the `submit` event. While the model hides the submit
   * button ({@link submitHidden}) an event without a button (`submitter: null`) does nothing: it
   * is an Enter in an input, with which a browser submits a form that has one text input, button
   * or not. A button that names the form (`<button form="id">`) and a call from code submit it.
   */
  onSubmit: (event?: Event) => TAsFormSubmitResult<TFormData>;
  /** Resolved submit-button text (`@ui.form.submit.text` / fn variant). */
  submitText: ComputedRef<string>;
  /** Resolved submit-button disabled state (`@ui.form.fn.submit.disabled`). */
  submitDisabled: ComputedRef<boolean>;
  /**
   * Whether the form's model says that it has no submit button (`@ui.form.submit.hidden`,
   * `@ui.form.fn.submit.hidden`). Not `hideSubmit` of the app, which has a button of its own.
   */
  submitHidden: ComputedRef<boolean>;
  /** Resolved form-level title (`@ui.form.fn.title` / `@meta.label`); may be `undefined`. */
  title: ComputedRef<string | undefined>;
  /** Resolved form-level description (`@ui.form.fn.description` / `@meta.description`). */
  description: ComputedRef<string | undefined>;
  /** Unified slot-props bag spread onto every `<AsForm>` slot. */
  slotProps: ComputedRef<{
    title: string | undefined;
    description: string | undefined;
    data: TFormData;
    errors: Record<string, string | undefined> | undefined;
    formError: string | undefined;
    /** The errors no field on the page shows, which the banner lists (`hiddenErrors`). */
    hiddenErrors: TAsHiddenError[];
    disabled: boolean;
    loading: boolean;
    submitText: string;
    /** The model says that the form has no submit button (`@ui.form.submit.hidden`). */
    submitHidden: boolean;
    submit: () => TAsFormSubmitResult<TFormData>;
    /**
     * Fire a declared form action as its button does: emits `action` (or
     * `unsupported-action`) with the data a submit would send — normalized, not
     * validated.
     */
    action: (name: string) => void;
    reset: () => Promise<void>;
    /** Fields back to the change-tracking baseline (a no-op when tracking is off). */
    revert: () => Promise<void>;
    clearErrors: () => void;
    setErrors: (errors: Record<string, string>) => void;
    dismissError: (path: string) => void;
    dismissFormError: () => void;
    formContext: TFormContext | undefined;
    /** True when `track-changes` is on AND data differs from baseline. */
    isDirty: boolean;
    /** Revert-aware per-field change list (empty when tracking is off). */
    changes: readonly FormFieldChange[];
    /** Build the `@atscript/db` patch on demand (`{}` when tracking is off). */
    getPatch: AsFormPatchHandle["getPatch"];
    /** Build the per-field change list on demand (`[]` when tracking is off). */
    getChanges: () => FormFieldChange[];
    /** Per-field dirty predicate (`false` for every path when tracking is off). */
    isDirtyPath: (path: string) => boolean;
    /**
     * The text a field's value shows as, its `@ui.valueLabel` sibling read
     * from the form's data — `useAsData().displayText`.
     */
    displayText: UseAsDataReturn["displayText"];
  }>;
  /**
   * Change-tracking handle — present ONLY when `trackChanges` is enabled.
   * `undefined` otherwise. Read it from descendants with `useAsFormPatch()`.
   */
  patch: AsFormPatchHandle | undefined;
  /**
   * Remount key for the field subtree. Bound as `:key` on the root `<AsField>`
   * (and on the pushed-down fields). Bumped by every `reset()` / `revert()`, by a `def` of another
   * form (not by the same form's type read again, whose fields go on), and — with
   * `trackChanges` — when `patch.rebaseOnto` lands a different union variant.
   */
  remountKey: Ref<number>;
  /** Dispatch an action — invoked by `<AsAction>`. */
  invokeAction: (name: string) => void;
  /** Dismiss a single external leaf error. */
  dismissError: (path: string) => void;
  /** Dismiss the form-level banner (its `formError` and `hiddenErrors`). */
  dismissFormError: () => void;
  /** Form-context getter (mirrors `options.formContext()`). */
  formContext: ComputedRef<TFormContext | undefined>;
  /** Internal change-dispatcher used by `<AsField>` and structured components. */
  handleChange: (type: TAsChangeType, path: string, value: unknown) => void;
}

// Stable no-op fallbacks for the change-tracking slot-props when tracking is
// OFF. Frozen / shared so `slotProps` keeps a constant identity for them.
const EMPTY_CHANGES: readonly FormFieldChange[] = Object.freeze([]);
const EMPTY_GET_PATCH = (() => ({})) as AsFormPatchHandle["getPatch"];
const EMPTY_GET_CHANGES = (): FormFieldChange[] => [];
const EMPTY_IS_DIRTY_PATH = (): boolean => false;

/** The state of a form, for the framework's context: what it renders with, and what its fields get. */
export interface Form<TFormData = unknown, TFormContext = unknown>
  extends UseAsFormReturn<TFormData, TFormContext>, Unit {
  /** What the units inside the form take. */
  handle: FormHandle;
  /**
   * The domain data with the type's `@normalize.*` applied — the view a submit
   * validates, for the `data` of the live `@ui.form.validate` rules.
   */
  normalizedData: ComputedRef<Record<string, unknown>>;
  /** The number of errors at or below each path that has one. */
  descendantErrorCounts: ComputedRef<Map<string, number>>;
  /** The open sections of the form. */
  sections: AsNestedSectionsStore;
}

/** What a form takes from around it. */
export interface FormEnvironment extends Pick<FormHandle, "onError"> {
  /**
   * Hears what a function of the app threw while the form collected its errors (a rule, a label,
   * `@ui.form.fn.hidden`), each message once. `name` says which, of which field. Default: the console.
   */
  onFunctionError?: (error: unknown, name: string) => void;
  /** The app's UI texts. */
  texts: UiTexts;
  /** A client factory provided above the form, for one without its own. */
  clientFactory?: ClientFactory;
  /** A sections store provided above the form; the form creates its own without one. */
  sections?: AsNestedSectionsStore;
}

/**
 * The state of a form: data container, validator, external-error dismissal, action routing,
 * change merging, descendant counts, auto-open.
 *
 * `trackChanges` and `clientFactory` are read once, when it is created; the rest is followed.
 *
 * Start it before its fields: what a field writes at its start is then an edit of the loaded
 * data. A container `value` replaced while the form is not started counts as loaded when it
 * starts, with the edits made in it until then.
 */
export function createForm<TFormData = unknown, TFormContext = unknown>(
  options: FormOptions<TFormData, TFormContext>,
  env: FormEnvironment,
): Form<TFormData, TFormContext> {
  const { t } = env.texts;
  const ask = createAskApp(env.onFunctionError ?? logFormError);
  // ── Data container ───────────────────────────────────────────
  const _data = ref<TFormData>({} as TFormData);
  const data = computed<TFormData>(() => {
    const ext = options.formData?.();
    return (ext ?? (_data.value as TFormData)) as TFormData;
  });

  /**
   * Unwraps domain data from the form data container. Form data is
   * `{ value: domainData }` — getByPath/setByPath handle this wrapper
   * automatically, but scope/validator callers need the inner value.
   */
  function getDomainData(): Record<string, unknown> {
    return (data.value as Record<string, unknown>).value as Record<string, unknown>;
  }
  const domainData = () => toRaw(getDomainData()) as TAsFormValue<TFormData>;

  const formContext = computed<TFormContext | undefined>(() => options.formContext?.());

  // ── Full-type validator (created once per def, called per-submit) ──
  // Override the default `errorLimit: 10` from `@atscript/typescript` so
  // AsObject's count badges reflect every nested error on a large form.
  const formValidator = computed(() =>
    getFormValidator(options.def(), { errorLimit: Number.MAX_SAFE_INTEGER }),
  );
  // The data a submit validates and emits: the domain data with the type's
  // `@normalize.*` applied. Set before each call of `submit()` and `restate()`.
  let submitting: Record<string, unknown> = {};
  // The same normalized view for live validation: `@ui.form.validate` rules
  // read their siblings in it, as on submit. One copy per data change, shared
  // by every field — and computed only while a rule reads it.
  const normalizedData = computed(
    () => (formValidator.value.normalize(getDomainData()) ?? {}) as Record<string, unknown>,
  );
  // The model's own texts (labels, hints, …) are translated by the app's `t` unless the def's
  // schema was served translated. Read per use: the def and the locale are reactive. A computed:
  // another def alone renews no field.
  const served = computed(() => options.def().served === true);
  const modelT = () => (served.value ? undefined : t);

  // ── State of the fields ─────────────────────────────────────
  const state = createFormState({
    texts: env.texts,
    ask,
    // The form's own client factory, else the one above the form.
    clientFactory: options.clientFactory?.() ?? env.clientFactory,
    firstValidation: computed(() => options.firstValidation?.()),
    // Runs from the submit handler (never inside an effect), so it walks the
    // RAW data — same values, without a proxy hop on every leaf read.
    submitValidator: () =>
      formValidator.value({
        data: submitting,
        context: (formContext.value ?? {}) as Record<string, unknown>,
        t,
        locale: env.texts.locale(),
      }),
    hasFieldAt: (path) => {
      const container = data.value as Record<string, unknown>;
      const above = getByPath(container, path.slice(0, Math.max(0, path.lastIndexOf("."))));
      return above != null && fieldsAlongPath(options.def(), path, container).at(-1)?.path === path;
    },
  });
  const {
    formState,
    clearErrors: clearFieldErrors,
    reset: resetState,
    submit,
    clearErrorsAt,
    restate,
    liveErrors,
    registeredPaths,
  } = state;

  // Remount key for the field subtree, bumped by every `reset()` / `revert()` and by a
  // `patch.rebaseOnto` (via the `onRebased` callback) that lands a different union variant.
  const remountKey = ref(0);

  // ── Loaded data ─────────────────────────────────────────────
  // A loaded `""` on an optional field whose type refuses it (an e-mail, a number, a key)
  // would fail validation on a field the user never touched: as the data arrives, it
  // becomes the field's emptied value, in place. Started before the
  // change tracker, so its baseline is taken from the normalized data.
  function normalizeEmpty(value: unknown) {
    const def = options.def();
    normalizeLoadedEmpty(def, value, { mode: options.optionalMode?.(), edit: def.edit === true });
  }

  // Before the first start, a copy with what the computed fields will write: a render before that,
  // on a server the only one, shows it. They write it into the data themselves as they start, so it
  // is an edit of what was loaded. Without such fields it is the data itself.
  const started = ref(false);
  const shownData = computed(() => {
    const own = data.value as Record<string, unknown>;
    const def = options.def();
    if (started.value || !hasComputedFields(def)) return own;
    const copy = deepClone(own);
    normalizeEmpty(copy.value);
    compute(copy, own);
    return copy;
  });
  function compute(copy: Record<string, unknown>, source: Record<string, unknown>) {
    const context = (formContext.value ?? {}) as Record<string, unknown>;
    writeComputedValues(options.def(), copy, source, { context, t }, modelT());
  }

  const loadedValue = () => (data.value as { value?: unknown }).value;
  let normalized: unknown;
  function followLoaded(value: unknown) {
    if (value === normalized) return;
    normalized = value;
    normalizeEmpty(value);
  }

  // ── Change tracking (opt-in) ────────────────────────────────
  // Read the flag once at setup (matches `hideRootTitle` handling). OFF means
  // zero overhead: no baseline snapshot, no deep watch, and `useAsFormPatch()`
  // throws.
  const tracker = options.trackChanges?.()
    ? createAsFormPatch(
        () => options.def(),
        // The WRAPPED container `{ value: domainData }`. Before real data
        // arrives this is the empty internal fallback `{}` (no `value` key);
        // the tracker treats that as "no data yet" and defers the baseline.
        // `buildFormDiff`'s getByPath derefs `.value`.
        () => data.value as Record<string, unknown>,
        () => {
          remountKey.value++;
        },
        normalizeEmpty,
        compute,
      )
    : undefined;
  const patch = tracker?.handle;
  // ── External errors with dismissal state ────────────────────
  const ext = createExternalErrors({ source: () => options.errors?.() });

  // A store above the form is shared: a page drives Expand-all / Collapse-all with it.
  const sections =
    env.sections ?? createNestedSectionsStore({ defaultOpen: options.defaultOpenSections });

  // External (post-dismissal) + submit-time + LIVE field errors merged into a
  // single map. Drives the descendant-count badges, the auto-open watcher and
  // the hidden fields' errors of the banner. For a path with a MOUNTED field,
  // the field's own displayed error (`liveErrors`) is the truth — the
  // submit-time entry is dropped, so fixing the value (typed OR programmatic,
  // e.g. a swap of the loaded row) clears the badge without waiting for
  // another submit. Submit-time entries survive only for paths no mounted
  // field owns (a not-selected union variant, an optional-disabled subtree, a
  // hidden field a renderer leaves out). A path's message is the one its field
  // shows: a server error over its own.
  const internalErrors = ref<Record<string, string>>({});
  const orphanInternalErrors = computed(() =>
    omitPaths(internalErrors.value, registeredPaths.value),
  );
  const allErrors = computed(() =>
    mergeErrorMaps(
      orphanInternalErrors.value,
      state.unplaced.value,
      liveErrors.value,
      ext.effective.value,
    ),
  );

  // Full clear = per-field state (touched/blur/submit/external) AND the
  // form-level submit map — without the latter, badges built on `allErrors`
  // would keep counting errors no field displays anymore.
  function clearErrors() {
    internalErrors.value = {};
    bannerDismissed.value = false;
    setFormError.value = undefined;
    clearFieldErrors();
  }

  function setErrors(errors: Record<string, string>) {
    bannerDismissed.value = false;
    // `""` is the path of the form's own data, whose field may not be there to show it.
    setFormError.value =
      errors[FORM_ERROR_KEY] ?? (registeredPaths.value.has("") ? undefined : errors[""]);
    state.setErrors(errors);
  }

  // A field drops the error `setErrors` gave it by itself.
  function dismissError(path: string) {
    ext.dismissAt(path);
    state.dropUnplaced(path);
  }

  // ── Form-level error (banner) ──────────────────────────────
  // A failing `@ui.form.validate` on the root interface reports at the root
  // field's path `""`. The root field validates live once the form has been
  // submitted, so its displayed error is the up-to-date form-level rule
  // verdict; it wins over a (possibly stale) external `__form` error. The
  // banner's dismiss hides both, and the hidden fields' errors, until the next
  // submit — or until `reset` / `revert` / `clearErrors` or a fresh `errors`
  // object re-arm it: a later whole-value replacement re-touches the root
  // field, so its error can go live without a submit.
  // `internalErrors.__form`, the same verdict at the last submit, is read only where no
  // root field is on the page (a form root that renders its own inputs).
  // Dismissed while both hold: `bannerDismissed` (the next submit / reset /
  // revert / clearErrors clears it) and `ext`'s dismissal (a fresh `errors` clears it).
  const bannerDismissed = ref(false);
  const bannerHidden = () => bannerDismissed.value && ext.isFormDismissed.value;
  /** `__form` of `setErrors`: until it is dismissed, or the next submit. */
  const setFormError = ref<string>();
  const formError = computed<string | undefined>(() => {
    const own = registeredPaths.value.has("")
      ? liveErrors.value[""]
      : internalErrors.value[FORM_ERROR_KEY];
    return (bannerHidden() ? undefined : own) ?? setFormError.value ?? ext.formError.value;
  });
  function dismissFormError() {
    bannerDismissed.value = true;
    setFormError.value = undefined;
    ext.dismissForm();
  }

  // Shared by `reset` and `revert`: the form's fields get the values of
  // `source` (a wrapped `{ value }` container; its values are taken over by
  // reference, so pass a fresh one) under a fresh field subtree, so no
  // component keeps state from before (a union's stashed variants, an array's
  // row keys, a picker's search) and mount-time writes (derived values) run
  // again. The submit-time error map goes too — the form then displays no
  // errors, so the badges must count none. Resolves once the new subtree has
  // mounted; the caller then clears the fields' state.
  async function writeFields(source: Record<string, unknown>) {
    internalErrors.value = {};
    bannerDismissed.value = false;
    setFormError.value = undefined;
    const container = data.value as Record<string, unknown>;
    const errorPaths = Object.keys(ext.effective.value ?? {});
    const before = errorPaths.map((path) => getByPath(container, path));
    if (typeof container.value === "object" && container.value !== null) {
      // Into the bound data object (an inline `{ value: row }` container is
      // not reactive) and only at the form's own fields: what the form does
      // not render — an edit form's version column, navigation rows — stays.
      const { fields } = options.def();
      for (const { path } of fields) {
        const value = getByPath(source, path);
        if (value === undefined) deleteByPath(container, path);
        else setByPath(container, path, value);
      }
      // A flattened inline object (`shipping.city`, …) that `source` lacks
      // keeps an empty `{}` once its leaves are deleted: drop it — only when
      // empty, so what the form does not render inside it stays.
      for (const { path } of fields) {
        for (let dot = path.lastIndexOf("."); dot > 0; dot = path.lastIndexOf(".", dot - 1)) {
          const parent = path.slice(0, dot);
          const held = getByPath(container, parent);
          if (getByPath(source, parent) !== undefined || !isEmptyObject(held)) break;
          deleteByPath(container, parent);
        }
      }
    } else {
      container.value = source.value;
    }
    // The replaced fields never see their edit, so dismiss here what the edit
    // would: the server error of every value that changed.
    errorPaths.forEach((path, i) => {
      if (!deepEqual(getByPath(container, path), before[i])) ext.dismissAt(path);
    });
    remountKey.value++;
    await nextTick();
  }

  // A new form's values; `resetState` then applies explicit `resetValue`s on
  // top — after the remount, so only fields of the reset form write one (a
  // removed row's field would re-create the row).
  const reset = async () => {
    await writeFields(
      createFormData(
        options.def().type,
        createFormValueResolver(undefined, (formContext.value ?? {}) as Record<string, unknown>),
        { onError: defaultErrors(env.onError) },
      ),
    );
    await resetState();
    patch?.rebase();
  };

  // The baseline exactly: the fields' state is cleared without their
  // `resetValue`s, and the baseline stays (the data equals it again).
  const revert = async () => {
    const baseline = tracker?.cloneBaseline();
    if (!baseline) return;
    await writeFields(baseline);
    clearFieldErrors();
  };

  const descendantErrorCounts = computed(() => buildDescendantErrorCounts(allErrors.value));

  // Auto-open every ancestor of an error path so the user sees the invalid
  // field immediately, instead of a collapsed section with a count badge.
  let shownErrors: Record<string, string | undefined> = {};
  function openSections(errors: Record<string, string | undefined>) {
    shownErrors = errors;
    for (const errPath of Object.keys(errors)) {
      for (const ancestor of iteratePathAncestors(errPath)) {
        sections.setOpen(ancestor, true);
      }
    }
  }

  // ── Form-level resolved props ──────────────────────────────
  // Form-level `@ui.form.fn.*` strings (title / description / submit.text /
  // submit.disabled) compile via ui-fns' `compileTopFn` and are invoked as
  // `(data, context)`. `v` / `entry` are field-scope concepts and stay
  // `undefined` here — field fns build their own scope in as-field.vue.
  const ctx = computed<TFnScope>(() => ({
    v: undefined,
    data: shownData.value.value as Record<string, unknown>,
    context: (formContext.value ?? {}) as Record<string, unknown>,
    entry: undefined,
    t,
  }));

  const submitText = computed(
    () =>
      resolveFormProp<string>(
        options.def().type,
        UI_FORM_FN_SUBMIT_TEXT,
        UI_FORM_SUBMIT_TEXT,
        ctx.value,
        { t: modelT() },
      ) ?? t("UI_FORM_SUBMIT"),
  );
  const submitDisabled = computed(
    () =>
      options.loading?.() === true ||
      (resolveFormProp<boolean>(
        options.def().type,
        UI_FORM_FN_SUBMIT_DISABLED,
        undefined,
        ctx.value,
      ) ??
        false),
  );

  const submitHidden = computed(
    () =>
      resolveFormProp<boolean>(
        options.def().type,
        UI_FORM_FN_SUBMIT_HIDDEN,
        UI_FORM_SUBMIT_HIDDEN,
        ctx.value,
        { staticAsBoolean: true },
      ) ?? false,
  );

  // ── Form-level title / description (root interface, fn-aware) ──
  // Root `@ui.form.fn.title` / `@ui.form.fn.description` are FORM-level fns
  // `(data, context)` — resolved via `resolveFormProp` like submit.*, NOT
  // field-style. Static `@meta.label` / `@meta.description` fall back
  // identically (the root field's prop IS the form's annotated type). No
  // field-name fallback: a form header title may legitimately be undefined.
  const resolveRootProp = (fnKey: string, staticKey: string): string | undefined =>
    resolveFormProp<string>(options.def().type, fnKey, staticKey, ctx.value, { t: modelT() });
  const title = computed(() => resolveRootProp(UI_FORM_FN_TITLE, META_LABEL));
  const description = computed(() => resolveRootProp(UI_FORM_FN_DESCRIPTION, META_DESCRIPTION));

  // ── Errors no field shows (banner) ────────
  // At a path without a field on the page: the app does not render it, the data holds another
  // variant or has no such row, or the form has no such field. Told apart only once the fields
  // are there: before, and in a server render, no path has one.
  const mounted = ref(false);
  const isUnplaced = (path: string) =>
    mounted.value && path !== "" && path !== FORM_ERROR_KEY && !registeredPaths.value.has(path);

  // The server raises them too, so a hidden field's errors are not dropped:
  // each error at a field hidden there — by its own `@ui.form.hidden` /
  // `@ui.form.fn.hidden`, as a related row that was not loaded, or by an
  // enclosing field, judged as `<AsField>` judges it — shows in the banner with
  // the field's label. Read off the def, so a renderer that leaves a hidden
  // field out (`useAsVisibleFields`) loses none.
  // An unchanged list keeps its identity, so the slot props stay put.
  // A function that throws is asked for its field alone. One that does not say whether the field is
  // hidden counts as hidden: better an error shown twice than one that nobody sees.
  const hiddenErrors = computed<TAsHiddenError[]>((prev) => {
    const list: TAsHiddenError[] = [];
    if (!bannerHidden()) {
      for (const [path, message] of Object.entries(allErrors.value)) {
        const along = fieldsAlongPath(options.def(), path, data.value as Record<string, unknown>);
        if (
          isUnplaced(path) ||
          along.some(isUnloadedAt) ||
          along.some((at) =>
            askField(
              UI_FORM_FN_HIDDEN,
              at,
              () => isFieldHidden(at.field.prop, scopeIf(UI_FORM_FN_HIDDEN, at)),
              true,
            ),
          )
        ) {
          const label = along.length > 0 ? labelAlong(along, along.length - 1) : path;
          list.push({ path, label, message });
        }
      }
    }
    return prev && deepEqual(prev, list) ? prev : list;
  });
  function isUnloadedAt({ field, path }: { field: FormFieldDef; path: string }): boolean {
    if (!options.def().edit) return false;
    const around = path.slice(0, path.length - field.path.length);
    const container = data.value as Record<string, unknown>;
    return isUnloadedRow(field, (beside) => getByPath(container, around + beside));
  }
  const askField = <T>(fnKey: string, at: { path: string }, read: () => T, otherwise: T): T =>
    ask(`@${fnKey} of the field "${at.path}"`, read, otherwise);
  // The fn scope of the field at `at.path`, built only when the field has
  // `fnKey` (presence-gated, as `useAsFieldScope().resolveProp`): a static read
  // takes the inert `emptyScope` and reads no value, so typing in a field with
  // an error recomputes nothing here. `withEntry`: with the field's `entry`.
  function scopeIf(
    fnKey: string,
    at: { field: FormFieldDef; path: string },
    withEntry = false,
  ): TFnScope {
    if (!hasFieldMeta(at.field.prop, fnKey)) return emptyScope;
    const base = { ...ctx.value, v: getByPath(shownData.value, at.path) };
    if (!withEntry) return base;
    return buildFieldEntry(at.field, base, at.path, { modelT: modelT() });
  }
  // The label `along[i]`'s field shows (`@ui.form.fn.label` / `@meta.label`, else
  // its name, also when the function throws); an array item or a tuple position without one: its array's, numbered.
  function labelAlong(along: { field: FormFieldDef; path: string }[], i: number): string {
    const at = along[i]!;
    const read = () =>
      resolveFieldProp<string>(
        at.field.prop,
        UI_FORM_FN_LABEL,
        META_LABEL,
        scopeIf(UI_FORM_FN_LABEL, at, true),
        { t: modelT() },
      );
    const label = askField(UI_FORM_FN_LABEL, at, read, undefined) || at.field.name;
    if (label || i === 0) return label;
    return `${labelAlong(along, i - 1)} #${Number(at.path.slice(at.path.lastIndexOf(".") + 1)) + 1}`;
  }

  // The text a field's value shows as — `useAsData().displayText`, siblings read from the data.
  const displayText = fieldDisplayText(formState, (path) => getByPath(shownData.value, path));

  // ── Unified slot-props bag ─────────────────────────────────
  // The single bag every `<AsForm>` slot receives (spread via `v-bind`).
  // Reactive computeds are unwrapped to plain values; function references
  // pass through as-is.
  const slotProps = computed(() => ({
    title: title.value,
    description: description.value,
    data: data.value,
    errors: ext.effective.value,
    formError: formError.value,
    hiddenErrors: hiddenErrors.value,
    disabled: submitDisabled.value,
    loading: options.loading?.() === true,
    submitText: submitText.value,
    submitHidden: submitHidden.value,
    submit: onSubmit,
    action: invokeAction,
    reset,
    revert,
    clearErrors,
    setErrors,
    dismissError,
    dismissFormError,
    formContext: formContext.value,
    // Change-tracking surface. When tracking is OFF the form is never dirty,
    // there are no changes, and the patch builders return empty — so a Save
    // button gated on `isDirty` simply stays disabled (no crash, no throw).
    isDirty: patch?.isDirty.value ?? false,
    changes: patch ? patch.changes.value : EMPTY_CHANGES,
    getPatch: patch ? patch.getPatch : EMPTY_GET_PATCH,
    getChanges: patch ? patch.getChanges : EMPTY_GET_CHANGES,
    isDirtyPath: patch ? patch.isDirtyPath : EMPTY_IS_DIRTY_PATH,
    displayText,
  }));

  // ── Action handler (for the fields) ──────────────
  function invokeAction(name: string) {
    reportRescaled(amounts.settle());
    // The data an action carries is what a submit would send, normalized (`@normalize.*`).
    // Not validated — an action is not a submit (a workflow validates a
    // `withData` action's data deep-partial on the server).
    const def = options.def();
    const data = formPayload(def, formValidator.value.normalize(domainData()));
    if (getDeclaredFormAction(def, name)) {
      options.emits?.action?.(name, data);
    } else {
      options.emits?.unsupportedAction?.(name, data);
    }
  }

  // ── Amounts in the smallest unit of a currency beside them ──
  const amounts = createFormAmounts({
    def: () => options.def(),
    data: () => data.value as Record<string, unknown>,
    scopeOf: (v) => ({ ...ctx.value, v }),
    onRescaled: reportRescaled,
  });
  function reportRescaled(written: RescaledAmount[]) {
    for (const { path, value } of written) handleChange("update", path, value);
  }

  // ── Change handler — propagates dismissal + drops stale internal errors ──
  function handleChange(type: TAsChangeType, path: string, value: unknown) {
    // Before the app hears of a new currency: it may save the data at once.
    const rescaled = amounts.settle();
    // Covers programmatic value commits (union-switch, array-add) that
    // bypass the leaf model watcher's per-keystroke dismissal.
    dismissError(path);
    if (type !== "array-add") state.replaced(path);
    // Field-local watches clear scalar errors on direct edits, but a parent
    // struct/array error never sees a model identity change when a child
    // mutates — so drop the submit's errors at the changed path + ancestors
    // here (never the ones the app set on other fields). Next submit
    // re-validates.
    const errors = internalErrors.value;
    const stale = new Set([...iteratePathAncestors(path)].filter((p) => p in errors));
    if (stale.size > 0) {
      internalErrors.value = omitPaths(errors, stale);
      clearErrorsAt(stale);
    }
    // The rows moved up: an error kept by its index would show on another row, or count for
    // none. A field keeps the error it shows — it moves with its row.
    if (type === "array-remove") ext.dismissBelow(path);
    // An update of a structured value replaced it as a whole.
    if (type === "array-remove" || type === "update") {
      const below = Object.keys(internalErrors.value).filter((p) => p.startsWith(`${path}.`));
      if (below.length > 0) internalErrors.value = omitPaths(internalErrors.value, new Set(below));
    }
    options.emits?.change?.(type, path, value, domainData());
    reportRescaled(rescaled);
  }

  // ── Submit ────────────────────────────────────────────────
  function onSubmit(event?: Event): TAsFormSubmitResult<TFormData> {
    // A disabled button stops itself alone, not one outside the form, an Enter or a call.
    if (options.loading?.() === true) return { ok: false, errors: [] };
    // `null` alone: a browser from before `submitter` does not tell.
    if ((event as SubmitEvent | undefined)?.submitter === null && submitHidden.value) {
      return { ok: false, errors: [] };
    }
    reportRescaled(amounts.settle());
    bannerDismissed.value = false;
    setFormError.value = undefined;
    // `@normalize.*` (trim, case) applies to what is validated and submitted,
    // as on the server; the form keeps showing what the user typed.
    const data = formValidator.value.normalize(domainData());
    submitting = data as Record<string, unknown>;
    const result = submit();
    if (result === true) {
      internalErrors.value = {};
      const payload = formPayload(options.def(), data);
      options.emits?.submit?.(payload);
      return { ok: true, data: payload };
    }
    const errs: Record<string, string> = {};
    for (const e of result) errs[e.path] = e.message;
    internalErrors.value = errs;
    options.emits?.error?.(result);
    return { ok: false, errors: result };
  }

  // Another form gets fields of its own. The same one read again, in another language say, keeps
  // its fields, and what the last submit said is worded from the new texts. `sync`: the fields
  // render with the new def and its key at once.
  const defs = createWatcher(
    () => options.def(),
    (def, last) => {
      if (!isSameForm(last, def)) {
        clearErrors();
        remountKey.value++;
      } else if (last.type !== def.type) judgeAgain();
    },
    { flush: "sync" },
  );
  // A type read again that comes with other data is a form of another record: its fields are new
  // ones.
  const records = createWatcher(
    [() => options.def().type, loadedValue],
    ([type, value], [lastType, lastValue]) => {
      if (type === lastType || value === lastValue) return;
      clearErrors();
      remountKey.value++;
    },
  );

  // What the last submit said follows the data, as a rule may compare fields, and the app's texts:
  // another locale, or those the server served for it. The live errors do by themselves.
  const wording = computed(() => ({ any: t("REQUIRED") }));
  const isRefused = computed(() => Object.keys(internalErrors.value).length > 0);
  function judgeAgain() {
    if (!isRefused.value) return;
    submitting = normalizedData.value;
    internalErrors.value = restate(internalErrors.value);
  }

  function start(): () => void {
    started.value = true;
    const stops = [state.start(), defs.start(), records.start()];
    followLoaded(loadedValue());
    stops.push(watch(loadedValue, followLoaded, { flush: "sync" }));
    stops.push(
      watch(() => isRefused.value && normalizedData.value, judgeAgain, { deep: true }),
      watch([formContext, wording], judgeAgain),
    );
    stops.push(amounts.start());
    if (tracker) stops.push(tracker.start());
    stops.push(ext.start(), followPresses());
    // A section the user closed over the same errors stays closed at a restart.
    if (!deepEqual(allErrors.value, shownErrors)) openSections(allErrors.value);
    stops.push(watch(allErrors, openSections, { flush: "post" }));
    let running = true;
    if (typeof window !== "undefined") {
      void nextTick(() => {
        mounted.value = running;
      });
    }
    return () => {
      running = false;
      mounted.value = false;
      for (const stop of stops) stop();
    };
  }

  return {
    handle: {
      state: formState,
      data,
      shownData,
      context: formContext,
      change: handleChange,
      optional: {
        mode: computed(() => options.optionalMode?.()),
        edit: computed(() => options.def().edit === true),
        kept: computed(() => keptPaths(options.def())),
      },
      patch,
      normalizedData,
      errors: ext.effective,
      dismissError,
      onError: env.onError,
      t,
      modelT,
    },
    normalizedData,
    descendantErrorCounts,
    sections,
    start,
    data,
    errors: ext.effective,
    formError,
    hiddenErrors,
    internalErrors,
    reset,
    revert,
    clearErrors,
    setErrors,
    onSubmit,
    submitText,
    submitDisabled,
    submitHidden,
    title,
    description,
    slotProps,
    invokeAction,
    dismissError,
    dismissFormError,
    formContext,
    handleChange,
    patch,
    remountKey,
  };
}

/** A plain object without own keys — what deleting every leaf of an inline object leaves. */
function isEmptyObject(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0
  );
}
