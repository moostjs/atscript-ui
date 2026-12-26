import { createForm, type FormOptions, type UseAsFormReturn } from "@atscript/ui-core/form";
import { computed, inject, provide, type Component } from "vue";
import {
  ACTION_HANDLER_KEY,
  CHANGE_HANDLER_KEY,
  COMPONENTS_KEY,
  DISMISS_EXTERNAL_AT_KEY,
  ERRORS_KEY,
  FORM_CONTEXT_KEY,
  FORM_DATA_KEY,
  FORM_NORMALIZED_DATA_KEY,
  FORM_OPTIONAL_KEY,
  FORM_PATCH_KEY,
  FORM_SECTIONS_KEY,
  FORM_STATE_KEY,
  GONE_KEY,
  HIDE_ROOT_TITLE_KEY,
  LEVEL_KEY,
  LOCK_KEY,
  MODEL_TEXTS_KEY,
  PATH_PREFIX_KEY,
  ROOT_DATA_KEY,
  TYPES_KEY,
} from "./internal-keys";
import type { TAsComponentProps, TAsTypeComponents } from "../components/types";
import { ROOT_LEVEL } from "./use-as-level";
import { useAsTexts } from "./use-as-locale";
import { useFunctionErrors } from "./use-form-context";
import {
  DESCENDANT_ERROR_COUNTS_KEY,
  SECTIONS_STORE_KEY,
  useAsNestedSectionsStore,
} from "./use-as-nested-sections-store";
import { CLIENT_FACTORY_KEY } from "./use-as-value-help";

export type {
  TAsChangeType,
  TAsFormSubmitResult,
  TAsFormValue,
  UseAsFormReturn,
} from "@atscript/ui-core/form";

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
export interface UseAsFormOptions<TFormData = unknown, TFormContext = unknown> extends FormOptions<
  TFormData,
  TFormContext
> {
  /** Custom field components keyed by field name (matches `Props.components`). */
  components?: () => Record<string, Component<TAsComponentProps>> | undefined;
  /**
   * Type-to-component map keyed by field type (matches `Props.types`).
   * Optional: a form root that renders its own inputs and no `<AsField>` can
   * leave it out (the map is then empty).
   */
  types?: () => TAsTypeComponents | undefined;
  /** Suppress the root field's title (use when the chrome already shows the form's label). */
  hideRootTitle?: () => boolean | undefined;
}

/**
 * Composable backing `<AsForm>`. The entire form state machine is
 * `createForm`'s — data container, internal validator, external-error dismissal, action
 * routing, change merging, descendant counts, auto-open; this starts it and does the
 * provide/inject wiring. Customers building a custom form root can
 * call this directly and render their own `<form>` template.
 *
 * MUST be called from a component's `<script setup>` (it issues
 * `provide()` calls that need an active component instance).
 */
export function useAsForm<TFormData = unknown, TFormContext = unknown>(
  options: UseAsFormOptions<TFormData, TFormContext>,
): UseAsFormReturn<TFormData, TFormContext> {
  // The collapsible-section store: one a parent has supplied — a page that
  // wants to drive Expand-all / Collapse-all UI calls
  // `provideAsNestedSectionsStore()` *above* `<AsForm>` — else the form's own.
  // Never the enclosing form's: a form inside another one (a dialog of a custom
  // field) has its own paths, and starts at the root level.
  const enclosing = inject(FORM_SECTIONS_KEY, undefined);
  const inherited = useAsNestedSectionsStore();

  const form = createForm<TFormData, TFormContext>(options, {
    texts: useAsTexts(),
    clientFactory: inject(CLIENT_FACTORY_KEY, null) ?? undefined,
    sections: inherited === enclosing ? undefined : inherited,
    ...useFunctionErrors(),
  });
  form.start();
  const { handle, sections, data } = form;

  // The form's own client factory, for its pickers (else the one above the form).
  const cf = options.clientFactory?.();
  if (cf) provide(CLIENT_FACTORY_KEY, cf);

  provide(FORM_STATE_KEY, handle.state);
  provide(FORM_DATA_KEY, data);
  provide(ROOT_DATA_KEY, data);
  provide(FORM_CONTEXT_KEY, handle.context);
  provide(CHANGE_HANDLER_KEY, handle.change);
  provide(FORM_OPTIONAL_KEY, handle.optional);
  // Also when off: a form inside another one must not read that one's tracker.
  provide(FORM_PATCH_KEY, handle.patch);
  provide(MODEL_TEXTS_KEY, handle.modelT);

  provide(FORM_NORMALIZED_DATA_KEY, form.normalizedData);
  provide(ERRORS_KEY, form.errors);
  provide(DESCENDANT_ERROR_COUNTS_KEY, form.descendantErrorCounts);
  provide(DISMISS_EXTERNAL_AT_KEY, form.dismissError);
  provide(ACTION_HANDLER_KEY, form.invokeAction);
  provide(SECTIONS_STORE_KEY, sections);
  provide(FORM_SECTIONS_KEY, sections);

  provide(
    PATH_PREFIX_KEY,
    computed(() => ""),
  );
  if (enclosing) provide(LEVEL_KEY, ROOT_LEVEL);
  // A form nested in a locked field's custom component starts unlocked.
  provide(LOCK_KEY, { disabled: false, readonly: false });
  provide(GONE_KEY, undefined);
  provide(
    TYPES_KEY,
    computed(() => options.types?.() ?? {}),
  );
  provide(
    COMPONENTS_KEY,
    computed(() => options.components?.()),
  );
  provide(HIDE_ROOT_TITLE_KEY, options.hideRootTitle?.() === true);

  return form;
}
