import {
  computed,
  inject,
  nextTick,
  provide,
  ref,
  toRaw,
  watch,
  type Component,
  type ComputedRef,
  type Ref,
} from "vue";
import {
  buildDescendantErrorCounts,
  createFormData,
  createFormValueResolver,
  deepEqual,
  deleteByPath,
  fieldsAlongPath,
  getByPath,
  getDeclaredFormAction,
  setByPath,
  getFormValidator,
  keptPaths,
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
  UI_FORM_FN_SUBMIT_TEXT,
  UI_FORM_FN_TITLE,
  UI_FORM_SUBMIT_TEXT,
  type ClientFactory,
  type FormDef,
  type FormDiffOptions,
  type FormFieldDef,
  type FormFieldChange,
  type TOptionalMode,
} from "@atscript/ui";
import { buildFieldEntry, type TFnScope } from "@atscript/ui-fns";
import {
  ACTION_HANDLER_KEY,
  CHANGE_HANDLER_KEY,
  COMPONENTS_KEY,
  DISMISS_EXTERNAL_AT_KEY,
  ERRORS_KEY,
  FORM_NORMALIZED_DATA_KEY,
  FORM_OPTIONAL_KEY,
  FORM_PATCH_KEY,
  FORM_SECTIONS_KEY,
  HIDE_ROOT_TITLE_KEY,
  LEVEL_KEY,
  LOCK_KEY,
  MODEL_TEXTS_KEY,
  PATH_PREFIX_KEY,
  ROOT_DATA_KEY,
  TYPES_KEY,
} from "./internal-keys";
import { createAsFormPatch, type AsFormPatchHandle } from "@atscript/ui-core/form";
import {
  DESCENDANT_ERROR_COUNTS_KEY,
  provideAsNestedSectionsStore,
  useAsNestedSectionsStore,
} from "./use-as-nested-sections-store";
import { CLIENT_FACTORY_KEY } from "./use-as-value-help";
import { ROOT_LEVEL } from "./use-as-level";
import { useAsExternalErrors } from "./use-as-external-errors";
import { emptyScope } from "./use-as-field-scope";
import { useAsState } from "./use-as-state";
import { fieldDisplayText, type UseAsDataReturn } from "./use-as-data";
import { useAsTexts } from "./use-as-locale";
import type { TAsFormError, TAsHiddenError, TFormState } from "./types";
import type { TAsChangeType, TAsComponentProps, TAsTypeComponents } from "../components/types";

/**
 * Discriminated change type emitted by the form's `onChange` callback.
 * Re-exported for convenience; same shape as the `change` event from `<AsForm>`.
 */
export type { TAsChangeType };

/**
 * Options for {@link useAsForm}. Each reactive prop is supplied as a
 * **getter** so the composable can subscribe to its changes without owning
 * a `Ref`. Pass component-level `defineProps` accessors verbatim:
 *
 * ```ts
 * useAsForm({
 *   def: () => props.def,
 *   formData: () => props.formData,
 *   types: () => props.types,
 *   // ...
 *   emits: { submit: (data) => emit("submit", data), ... },
 * })
 * ```
 *
 * Generic `TFormData` / `TFormContext` mirror the `<AsForm>` component
 * generics. They flow through to emitted callbacks; if you build a custom
 * form root with a known data shape, pin them at the call site.
 */
export interface UseAsFormOptions<TFormData = unknown, TFormContext = unknown> {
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
  /** Custom field components keyed by field name (matches `Props.components`). */
  components?: () => Record<string, Component<TAsComponentProps>> | undefined;
  /**
   * Type-to-component map keyed by field type (matches `Props.types`).
   * Optional: a form root that renders its own inputs and no `<AsField>` can
   * leave it out (the map is then empty).
   */
  types?: () => TAsTypeComponents | undefined;
  /** Server-supplied errors keyed by absolute dotted path (`__form` for form-level). */
  errors?: () => Record<string, string | undefined> | undefined;
  /** Per-form value-help client factory. Falls back to the app-wide default when unset. */
  clientFactory?: () => ClientFactory | undefined;
  /** Suppress the root field's title (use when the chrome already shows the form's label). */
  hideRootTitle?: () => boolean | undefined;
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
   * Busy-state flag. When `true`, the form is locked (inert + overlay) and the
   * default submit button is disabled. `<AsWfForm>` wires this to its
   * server round-trip so consumers can drop their own submit overrides.
   */
  loading?: () => boolean | undefined;

  /**
   * Enable change tracking. When `true`, the composable captures a deep-clone
   * baseline of the form data (the moment it becomes available) and exposes a
   * {@link AsFormPatchHandle} via `slotProps`, the return value (`patch`), and
   * `provide(FORM_PATCH_KEY)` (read with `useAsFormPatch()`). When falsy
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
 * What a submit returns (`useAsForm().onSubmit()`, `submit()` on an `<AsForm>`
 * template ref and in its slots), next to the `submit` / `error` it emits:
 * `{ ok: true, data }` with the data `submit` carries, or `{ ok: false, errors }`
 * with the errors `error` carries. With `firstValidation: "none"` nothing is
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
   * The errors of the fields hidden where they are — by their own
   * `@ui.form.hidden` / `@ui.form.fn.hidden` or an enclosing field's, rendered
   * or not — each with the field's label (post banner-dismissal): what the
   * form's banner lists below {@link formError}. Every source counts — a
   * submit, live validation, a server error at the path or below the field.
   */
  hiddenErrors: ComputedRef<TAsHiddenError[]>;
  /** Errors discovered by the local validator on the most-recent submit. */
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
  /** Imperatively set external-error messages by path. */
  setErrors: (errors: Record<string, string>) => void;
  /**
   * Trigger submit. Applies the type's `@normalize.*` (trim, case) to the data,
   * validates the result and emits it with `submit` on success, `error` on
   * validation failure. The form data itself is left as typed. Returns the
   * outcome ({@link TAsFormSubmitResult}).
   */
  onSubmit: () => TAsFormSubmitResult<TFormData>;
  /** Resolved submit-button text (`@ui.form.submit.text` / fn variant). */
  submitText: ComputedRef<string>;
  /** Resolved submit-button disabled state (`@ui.form.fn.submitDisabled`). */
  submitDisabled: ComputedRef<boolean>;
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
    /** The hidden fields' errors the banner lists (`hiddenErrors`). */
    hiddenErrors: TAsHiddenError[];
    disabled: boolean;
    loading: boolean;
    submitText: string;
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
    getPatch: (opts?: FormDiffOptions) => Record<string, unknown>;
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
   * (and on the pushed-down fields). Bumped by every `reset()` / `revert()`, and — with
   * `trackChanges` — when `patch.rebaseOnto` or a swap of the data's `value`
   * lands a different union variant, forcing the variant picker to re-detect.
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
const EMPTY_GET_PATCH = (): Record<string, unknown> => ({});
const EMPTY_GET_CHANGES = (): FormFieldChange[] => [];
const EMPTY_IS_DIRTY_PATH = (): boolean => false;

/**
 * Composable backing `<AsForm>`. Owns the entire form state machine —
 * data container, internal validator, external-error dismissal, action
 * routing, change merging, descendant counts, auto-open, and all
 * provide/inject wiring. Customers building a custom form root can
 * call this directly and render their own `<form>` template.
 *
 * MUST be called from a component's `<script setup>` (it issues
 * `provide()` calls that need an active component instance).
 */
export function useAsForm<TFormData = unknown, TFormContext = unknown>(
  options: UseAsFormOptions<TFormData, TFormContext>,
): UseAsFormReturn<TFormData, TFormContext> {
  const { t } = useAsTexts();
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
  // `@normalize.*` applied (set by `onSubmit`, the only caller of `submit()`).
  let submitting: Record<string, unknown> = {};
  // The same normalized view for live validation: `@ui.form.validate` rules
  // read their siblings in it, as on submit. One copy per data change, shared
  // by every field — and computed only while a rule reads it.
  const normalizedData = computed(
    () => (formValidator.value.normalize(getDomainData()) ?? {}) as Record<string, unknown>,
  );
  provide(FORM_NORMALIZED_DATA_KEY, normalizedData);
  // The model's own texts (labels, hints, …) are translated by the app's `t` unless the def's
  // schema was served translated. Read per use: the def and the locale are reactive.
  const modelT = () => (options.def().served ? undefined : t);
  provide(MODEL_TEXTS_KEY, modelT);

  // The form's own client factory, for its pickers and texts (else the one above the form).
  const cf = options.clientFactory?.();
  if (cf) provide(CLIENT_FACTORY_KEY, cf);

  // ── Form state composable (also publishes FORM_STATE_KEY etc.) ──
  const {
    formState,
    clearErrors: clearFieldErrors,
    reset: resetState,
    submit,
    setErrors,
    clearErrorsAt,
    liveErrors,
    registeredPaths,
  } = useAsState({
    formData: data,
    formContext,
    clientFactory: cf,
    firstValidation: computed(() => options.firstValidation?.()),
    // Runs from the submit handler (never inside an effect), so it walks the
    // RAW data — same values, without a proxy hop on every leaf read.
    submitValidator: () =>
      formValidator.value({
        data: submitting,
        context: (formContext.value ?? {}) as Record<string, unknown>,
        t,
      }),
  });

  // Remount key for the field subtree, bumped by every `reset()` / `revert()` and by a
  // `patch.rebaseOnto` or data swap (via the `onRebased` callback) that lands a
  // different union variant — `<AsUnion>` detects its index once at setup and won't
  // re-detect on a data swap, so the subtree must remount to re-pick.
  const remountKey = ref(0);

  // ── Loaded data ─────────────────────────────────────────────
  // A loaded `""` on an optional field whose type refuses it (an e-mail, a number, a key)
  // would fail validation on a field the user never touched: as the data arrives, it
  // becomes the field's emptied value, in place. Registered before the
  // change tracker, so its baseline is taken from the normalized data.
  watch(
    () => (data.value as { value?: unknown }).value,
    (value) => {
      const def = options.def();
      normalizeLoadedEmpty(def, value, { mode: options.optionalMode?.(), edit: def.edit === true });
    },
    { flush: "sync", immediate: true },
  );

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
      )
    : undefined;
  tracker?.start();
  const patch = tracker?.handle;
  // Also when off: a form inside another one must not read that one's tracker.
  provide(FORM_PATCH_KEY, patch);

  // ── Provides — root data, prefix, type/component maps ───────
  provide(ROOT_DATA_KEY, data);
  provide(
    PATH_PREFIX_KEY,
    computed(() => ""),
  );
  // A form nested in a locked field's custom component starts unlocked.
  provide(LOCK_KEY, { disabled: false, readonly: false });
  provide(
    TYPES_KEY,
    computed(() => options.types?.() ?? {}),
  );
  provide(
    COMPONENTS_KEY,
    computed(() => options.components?.()),
  );
  provide(HIDE_ROOT_TITLE_KEY, options.hideRootTitle?.() === true);
  provide(FORM_OPTIONAL_KEY, {
    mode: computed(() => options.optionalMode?.()),
    edit: computed(() => options.def().edit === true),
    kept: computed(() => keptPaths(options.def())),
  });

  // ── External errors with dismissal state ────────────────────
  const ext = useAsExternalErrors({ source: () => options.errors?.() });
  provide(ERRORS_KEY, ext.effective);
  provide(DISMISS_EXTERNAL_AT_KEY, ext.dismissAt);

  // Provide the collapsible-section store only if a parent hasn't already
  // supplied one — a page that wants to drive Expand-all / Collapse-all UI
  // calls `provideAsNestedSectionsStore()` *above* `<AsForm>`, and the form
  // inherits that shared store instead of creating its own.
  // Never the enclosing form's: a form inside another one (a dialog of a custom
  // field) has its own paths, and starts at the root level.
  const enclosing = inject(FORM_SECTIONS_KEY, undefined);
  const inherited = useAsNestedSectionsStore();
  const sectionsStore =
    inherited && inherited !== enclosing
      ? inherited
      : provideAsNestedSectionsStore({ defaultOpen: options.defaultOpenSections });
  provide(FORM_SECTIONS_KEY, sectionsStore);
  if (enclosing) provide(LEVEL_KEY, ROOT_LEVEL);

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
    mergeErrorMaps(orphanInternalErrors.value, liveErrors.value, ext.effective.value),
  );

  // Full clear = per-field state (touched/blur/submit/external) AND the
  // form-level submit map — without the latter, badges built on `allErrors`
  // would keep counting errors no field displays anymore.
  function clearErrors() {
    internalErrors.value = {};
    bannerDismissed.value = false;
    clearFieldErrors();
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
  // `internalErrors.__form` is intentionally not read here (the banner shows
  // the root field's live error); `__form` is kept for the emitted `error`.
  // Dismissed while both hold: `bannerDismissed` (the next submit / reset /
  // revert / clearErrors clears it) and `ext`'s dismissal (a fresh `errors` clears it).
  const bannerDismissed = ref(false);
  const bannerHidden = () => bannerDismissed.value && ext.isFormDismissed.value;
  const formError = computed<string | undefined>(
    () => (bannerHidden() ? undefined : liveErrors.value[""]) ?? ext.formError.value,
  );
  function dismissFormError() {
    bannerDismissed.value = true;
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
        createFormValueResolver({}, (formContext.value ?? {}) as Record<string, unknown>),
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
  provide(DESCENDANT_ERROR_COUNTS_KEY, descendantErrorCounts);

  // Auto-open every ancestor of an error path so the user sees the invalid
  // field immediately, instead of a collapsed section with a count badge.
  watch(
    allErrors,
    (errors) => {
      for (const errPath of Object.keys(errors)) {
        for (const ancestor of iteratePathAncestors(errPath)) {
          sectionsStore.setOpen(ancestor, true);
        }
      }
    },
    { immediate: true, flush: "post" },
  );

  // ── Form-level resolved props ──────────────────────────────
  // Form-level `@ui.form.fn.*` strings (title / description / submit.text /
  // submit.disabled) compile via ui-fns' `compileTopFn` and are invoked as
  // `(data, context)`. `v` / `entry` are field-scope concepts and stay
  // `undefined` here — field fns build their own scope in as-field.vue.
  const ctx = computed<TFnScope>(() => ({
    v: undefined,
    data: getDomainData(),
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

  // ── Errors of hidden fields (banner) ────────
  // The server raises them too, so a hidden field's errors are not dropped:
  // each error at a field hidden there — by its own `@ui.form.hidden` /
  // `@ui.form.fn.hidden` or an enclosing field's, judged as `<AsField>` judges
  // it — shows in the banner with the field's label. Read off the def, so a
  // renderer that leaves a hidden field out (`useAsVisibleFields`) loses none.
  // An unchanged list keeps its identity, so the slot props stay put.
  const hiddenErrors = computed<TAsHiddenError[]>((prev) => {
    const list: TAsHiddenError[] = [];
    if (!bannerHidden()) {
      for (const [path, message] of Object.entries(allErrors.value)) {
        const along = fieldsAlongPath(options.def(), path, data.value as Record<string, unknown>);
        if (along.some((at) => isFieldHidden(at.field.prop, scopeIf(UI_FORM_FN_HIDDEN, at)))) {
          list.push({ path, label: labelAlong(along, along.length - 1), message });
        }
      }
    }
    return prev && deepEqual(prev, list) ? prev : list;
  });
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
    const base = { ...ctx.value, v: getByPath(data.value as Record<string, unknown>, at.path) };
    if (!withEntry) return base;
    return buildFieldEntry(at.field, base, at.path, { modelT: modelT() });
  }
  // The label `along[i]`'s field shows (`@ui.form.fn.label` / `@meta.label`, else
  // its name); an array item or a tuple position without one: its array's, numbered.
  function labelAlong(along: { field: FormFieldDef; path: string }[], i: number): string {
    const at = along[i]!;
    const scope = scopeIf(UI_FORM_FN_LABEL, at, true);
    const label =
      resolveFieldProp<string>(at.field.prop, UI_FORM_FN_LABEL, META_LABEL, scope, {
        t: modelT(),
      }) || at.field.name;
    if (label || i === 0) return label;
    return `${labelAlong(along, i - 1)} #${Number(at.path.slice(at.path.lastIndexOf(".") + 1)) + 1}`;
  }

  // The text a field's value shows as — `useAsData().displayText`, siblings read from the data.
  const displayText = fieldDisplayText(formState, (path) =>
    getByPath(data.value as Record<string, unknown>, path),
  );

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
    submit: onSubmit,
    action: invokeAction,
    reset,
    revert,
    clearErrors,
    setErrors,
    dismissError: ext.dismissAt,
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

  // ── Action handler (provided to AsField tree) ──────────────
  function invokeAction(name: string) {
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
  provide(ACTION_HANDLER_KEY, invokeAction);

  // ── Change handler — propagates dismissal + drops stale internal errors ──
  function handleChange(type: TAsChangeType, path: string, value: unknown) {
    // Covers programmatic value commits (union-switch, array-add) that
    // bypass the leaf model watcher's per-keystroke dismissal.
    ext.dismissAt(path);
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
    if (type === "array-remove") {
      ext.dismissBelow(path);
      const below = Object.keys(internalErrors.value).filter((p) => p.startsWith(`${path}.`));
      if (below.length > 0) internalErrors.value = omitPaths(internalErrors.value, new Set(below));
    }
    options.emits?.change?.(type, path, value, domainData());
  }
  provide(CHANGE_HANDLER_KEY, handleChange);

  // ── Submit ────────────────────────────────────────────────
  function onSubmit(): TAsFormSubmitResult<TFormData> {
    bannerDismissed.value = false;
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

  return {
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
    title,
    description,
    slotProps,
    invokeAction,
    dismissError: ext.dismissAt,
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
