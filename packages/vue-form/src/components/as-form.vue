<script setup lang="ts" generic="TFormData = any, TFormContext = any">
import { computed, ref, type Component } from "vue";
import { useAsBusyFocus } from "../composables/focus-after-toggle";
import { useAsForm, type TAsFormValue } from "../composables/use-as-form";
import { resetKeepingFocus, type TAsFormError, type TFormState } from "@atscript/ui-core/form";
import AsField from "./as-field.vue";
import AsIterator from "./as-iterator.vue";
import { useAsTexts } from "../composables/use-as-locale";
import type { ClientFactory, FormDef, FormFieldChange, TOptionalMode } from "@atscript/ui";
import type { AsFormExposed, TAsChangeType, TAsComponentProps, TAsTypeComponents } from "./types";

export interface Props<TF, TC> {
  def: FormDef;
  formData?: TF;
  formContext?: TC;
  firstValidation?: TFormState["firstValidation"];
  components?: Record<string, Component<TAsComponentProps>>;
  /**
   * Type-to-component map for field rendering. Maps field types to Vue components.
   * Use `createDefaultTypes()` for a pre-filled map, or supply your own — it
   * needs entries only for the types its forms use.
   */
  types: TAsTypeComponents;
  errors?: Record<string, string | undefined>;
  /**
   * Per-form client factory override. Creates `Client` instances from URL paths
   * for FK value-help pickers inside this form. Falls back to the app-wide
   * default (`setDefaultClientFactory`) and then to the built-in `new Client(url)`
   * factory when unset.
   */
  clientFactory?: ClientFactory;
  /**
   * Suppress the root field's title rendering. Use when the form is mounted
   * inside a chrome that already shows the form's `@meta.label` (e.g. a
   * dialog header). Nested fields keep their own headings.
   */
  hideRootTitle?: boolean;
  /**
   * Start the form's sections (collapsible objects and arrays) open — also one that appears
   * later. Default: closed, array rows and required arrays aside. With a sections store
   * provided above the form, that store's `defaultOpen` decides.
   */
  defaultOpenSections?: boolean;
  /**
   * How the form offers its optional scalar fields (`name?: T`): `"business"`
   * — a plain input, as for a required field (no unset ×, no "Not set"
   * placeholder); `"technical"` — the tri-state. Unset: the app-wide default
   * (`setDefaultOptionalMode`, else `"business"`). A field's
   * `@ui.form.optionalMode` wins; optional objects, arrays, tuples and unions
   * always keep their Add / remove controls. Read when the fields mount.
   */
  optionalMode?: TOptionalMode;
  /**
   * Suppress the default submit button. Use when the host chrome owns the
   * submit affordance (e.g. a dialog footer with its own submit button
   * wired via HTML5 `<button form="...">`). Vue 3 treats an empty
   * `<template #form.submit />` as "slot not provided" and falls back to
   * the default button — this prop is the explicit way to skip it.
   *
   * For a form that has nothing to submit, whatever app shows it, the model says so
   * (`@ui.form.submit.hidden`, `@ui.form.fn.submit.hidden`): it hides the button too, and Enter in
   * an input then does not submit the form.
   */
  hideSubmit?: boolean;
  /**
   * When true, freezes the form: the body becomes `inert` (blocks pointer
   * events + keyboard focus), a loading overlay paints over the entire form
   * area, and nothing submits it: no button outside the form, no `submit()`. Used by `<AsWfForm>` to lock interaction during a server
   * round-trip so the user can't edit a field whose response is racing in.
   * Focus that was in the form when it froze comes back when it thaws: to
   * the same element, else the first field control (an invalid one first).
   * Visual is shared with `<AsTable>`'s query overlay via vunor
   * `inner-loading`.
   */
  loading?: boolean;
  /**
   * Enable change tracking. When set, the form captures a deep-clone baseline
   * of its data and surfaces both a changed-fields list and an `@atscript/db`
   * patch object. The tracking surface (`isDirty` / `changes` / `getPatch` /
   * `getChanges`) is spread into every slot AND exposed on the component
   * instance (template ref → `asForm.value.getPatch()`); descendants read it
   * with `useAsFormPatch()`. Off by default — zero overhead when unset.
   */
  trackChanges?: boolean;
}

const props = defineProps<Props<TFormData, TFormContext>>();

// `formData` is the `{ value }` container; the events carry the value itself.
const emit = defineEmits<{
  (e: "submit", data: TAsFormValue<TFormData>): void;
  (e: "error", errors: TAsFormError[]): void;
  (e: "action", name: string, data: TAsFormValue<TFormData>): void;
  (e: "unsupported-action", name: string, data: TAsFormValue<TFormData>): void;
  (
    e: "change",
    type: TAsChangeType,
    path: string,
    value: unknown,
    formData: TAsFormValue<TFormData>,
  ): void;
}>();

const form = useAsForm<TFormData, TFormContext>({
  def: () => props.def,
  formData: () => props.formData,
  formContext: () => props.formContext,
  firstValidation: () => props.firstValidation,
  components: () => props.components,
  types: () => props.types,
  errors: () => props.errors,
  clientFactory: () => props.clientFactory,
  hideRootTitle: () => props.hideRootTitle,
  defaultOpenSections: () => props.defaultOpenSections,
  optionalMode: () => props.optionalMode,
  loading: () => props.loading,
  trackChanges: () => props.trackChanges,
  emits: {
    submit: (data) => emit("submit", data),
    error: (errors) => emit("error", errors),
    action: (name, data) => emit("action", name, data),
    unsupportedAction: (name, data) => emit("unsupported-action", name, data),
    change: (type, path, value, formData) => emit("change", type, path, value, formData),
  },
});

// A reset or revert that removes the focused element moves focus to the first
// field control instead of `<body>`; the template ref and every slot get these.
const formEl = ref<HTMLFormElement>();
const reset = () => resetKeepingFocus(form.reset, formEl.value);
const revert = () => resetKeepingFocus(form.revert, formEl.value);
const slotProps = computed(() => ({ ...form.slotProps.value, reset, revert }));
// `inert` while loading drops focus to `<body>`: hand it back when loading ends.
useAsBusyFocus(
  () => formEl.value,
  () => props.loading,
);

// Imperative surface for a parent template ref (`asForm.value.*`), typed by the
// exported `AsFormExposed`. The change tracker is `undefined` when
// `track-changes` is off; the getters return empty so a parent can call them
// unconditionally. `isDirty` / `changes` proxy the reactive tracker (false / []
// when off).
defineExpose<AsFormExposed<TFormData>>({
  submit: form.onSubmit,
  /**
   * Fire a form action as its button would: emits `action` (or
   * `unsupported-action`) with the data a submit would send — normalized,
   * not validated.
   */
  action: form.invokeAction,
  reset,
  /** Fields back to the change-tracking baseline — discards unsaved edits (no-op when off). */
  revert,
  /** Clear all error state (per-field + the submit-time map behind badges). */
  clearErrors: form.clearErrors,
  /** Set external-error messages by path (e.g. mapping a server 400). */
  setErrors: form.setErrors,
  /** True when `track-changes` is on AND data differs from baseline. */
  get isDirty() {
    return form.patch?.isDirty.value ?? false;
  },
  /** Revert-aware per-field change list (empty when tracking is off). */
  get changes() {
    return form.patch?.changes.value ?? [];
  },
  /** Build the `@atscript/db` patch object on demand (`{}` when off). */
  getPatch: form.patch ? form.patch.getPatch : ((() => ({})) as AsFormExposed["getPatch"]),
  /** Build the per-field change list on demand (`[]` when off). */
  getChanges: form.patch ? form.patch.getChanges : () => [],
  /**
   * Per-field dirty predicate — `true` when the field at `path` differs from
   * the baseline (`false` for every path when tracking is off).
   */
  isDirtyPath: form.patch ? form.patch.isDirtyPath : () => false,
  /** Re-baseline to current data after a successful save (no-op when off). */
  rebase: form.patch ? form.patch.rebase : () => {},
  /**
   * 3-way rebase onto a fresh upstream snapshot (sets baseline := upstream,
   * reapplies the local diff). Pure no-op returning empty when tracking is off
   * — NO side effects, mirroring `rebase`/`getPatch`.
   */
  rebaseOnto: form.patch
    ? form.patch.rebaseOnto
    : () => ({ conflicts: [] as string[], reapplied: [] as FormFieldChange[] }),
});
const { t } = useAsTexts();
// `method="post"`: a page sent by a server may be submitted before its script runs, and a GET
// would write the fields, a password too, into the address.
</script>

<template>
  <form ref="formEl" method="post" class="as-form" :inert="loading" @submit.prevent="form.onSubmit">
    <slot name="form.header" v-bind="slotProps"></slot>
    <slot name="form.before" v-bind="slotProps"></slot>

    <AsField :key="form.remountKey.value" :field="def.rootField" />

    <slot name="form.after" v-bind="slotProps"></slot>

    <slot
      v-if="form.formError.value || form.hiddenErrors.value.length"
      name="form.error"
      v-bind="slotProps"
      :message="form.formError.value"
      :dismiss="form.dismissFormError"
    >
      <div role="alert" class="as-form-error">
        <div class="as-form-error-message">
          {{ form.formError.value }}
          <ul v-if="form.hiddenErrors.value.length" class="as-form-error-list">
            <li v-for="e of form.hiddenErrors.value" :key="e.path">
              {{ e.label }}: {{ e.message }}
            </li>
          </ul>
        </div>
        <button type="button" class="as-form-error-dismiss" @click="form.dismissFormError">
          {{ t("UI_FORM_DISMISS") }}
        </button>
      </div>
    </slot>

    <slot
      v-if="!hideSubmit && !form.submitHidden.value"
      name="form.submit"
      v-bind="slotProps"
      :text="form.submitText.value"
    >
      <button type="submit" class="as-submit-btn" :disabled="form.submitDisabled.value">
        {{ form.submitText.value }}
      </button>
    </slot>
    <!-- `@ui.form.pushDown` fields render in their own grid below submit. -->
    <div v-if="def.pushDownFields.length" :key="form.remountKey.value" class="as-form-grid">
      <AsIterator :def="def" :fields="def.pushDownFields" />
    </div>
    <slot name="form.footer" v-bind="slotProps"></slot>
    <div v-if="loading" class="as-form-overlay">
      <slot name="form.loading" v-bind="slotProps">
        <span class="as-form-overlay-icon" aria-hidden="true" />
      </slot>
    </div>
  </form>
</template>
