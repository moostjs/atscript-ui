import type { TOptionalMode, UserTextT } from "@atscript/ui";
import type { Component, ComputedRef, InjectionKey } from "vue";
import type { TAsChangeType, TAsUnionContext } from "../components/types";
import type { AsFormPatchHandle, TFormState } from "@atscript/ui-core/form";
import type { AsNestedSectionsStore } from "./use-as-nested-sections-store";

/**
 * Typed Vue provide/inject keys used across the form tree.
 *
 * Keys with generic value types (form data, form context) are intentionally
 * widened to `unknown` here — call sites cast to their concrete generic.
 * This is the standard Vue tradeoff for `InjectionKey<T>`: a key has one
 * concrete type, so the generic flexibility lives at the consumer.
 */

// Private injection symbols. Do NOT export from src/index.ts.
//
// Convention: every key in this file ships with a public useAs* reader.
// Customer code never imports these symbols. The wrappers are:
//   PATH_PREFIX_KEY         -> useAsPath
//   TYPES_KEY               -> useAsTypeMap
//   ROOT_DATA_KEY           -> useAsData
//   DISMISS_EXTERNAL_AT_KEY -> useAsErrorDismiss
//   FORM_PATCH_KEY          -> useAsFormPatch
//   LEVEL_KEY               -> useAsLevel
//   MODEL_TEXTS_KEY         -> useAsModelTexts
//   FORM_STATE_KEY, FORM_DATA_KEY, FORM_CONTEXT_KEY, ERRORS_KEY,
//     COMPONENTS_KEY, ACTION_HANDLER_KEY, CHANGE_HANDLER_KEY,
//     UNION_CONTEXT_KEY, HIDE_ROOT_TITLE_KEY -> consumed via
//     useAsField / useAsState / useAsUnionVariant (and via the
//     internal-only useFormContext); no standalone reader yet.
//   LOCK_KEY -> consumed by AsField (it reaches components as their
//     `disabled` / `readonly` props) and, through isLocked, by
//     useAsArray (its default lock), useAsTuple, useAsUnion and
//     useAsOptionalField.
//   HIDDEN_KEY -> provided by AsField and AsFieldScope, consumed by useAsField: the rules a
//     control registers under a hidden field never run (AsField's own rule,
//     the form validator's verdict, still does: its error goes to the banner).
//   FORM_OPTIONAL_KEY -> useAsData (`optionalMode`, `edit`; useAsValueHelp
//     reads `edit` there); also read by AsField (it reaches components as
//     their `optionalMode` / `emptiedValue` props).
//
// The form as `@atscript/ui-core` takes it (`FormHandle`, `FieldScope`) is put
// together from these keys by useFormHandle / useFieldScope.
//
// When adding a new key here, also add the matching public reader.

export const FORM_STATE_KEY: InjectionKey<TFormState> = Symbol("atui.form-state");
export const FORM_DATA_KEY: InjectionKey<ComputedRef<unknown>> = Symbol("atui.form-data");
export const FORM_CONTEXT_KEY: InjectionKey<ComputedRef<unknown>> = Symbol("atui.form-context");
export const ROOT_DATA_KEY: InjectionKey<ComputedRef<unknown>> = Symbol("atui.root-data");

export const PATH_PREFIX_KEY: InjectionKey<ComputedRef<string>> = Symbol("atui.path-prefix");
export const LEVEL_KEY: InjectionKey<ComputedRef<number>> = Symbol("atui.level");
export const HIDE_ROOT_TITLE_KEY: InjectionKey<boolean> = Symbol("atui.hide-root-title");
// The disabled / read-only state a structured field (object, array, tuple,
// union) hands to the fields inside it — static when it cannot change.
export const LOCK_KEY: InjectionKey<{
  disabled: boolean | ComputedRef<boolean>;
  readonly: boolean | ComputedRef<boolean>;
}> = Symbol("atui.lock");
// Whether a field is hidden — its own `@ui.form.hidden` / `@ui.form.fn.hidden`
// or an enclosing field's — for what AsField renders.
export const HIDDEN_KEY: InjectionKey<boolean | ComputedRef<boolean>> = Symbol("atui.hidden");

// Whether the data has nothing here any more, an optional object switched off: what the fields
// below compute is not written then. Provided by AsFieldScope, below which an app may keep them.
export const GONE_KEY: InjectionKey<boolean | ComputedRef<boolean> | undefined> =
  Symbol("atui.gone");

// The form's optional mode (`<AsForm optional-mode>`; unset: the app-wide default) and
// whether it edits a stored record (`FormDef.edit`).
export const FORM_OPTIONAL_KEY: InjectionKey<{
  mode: ComputedRef<TOptionalMode | undefined>;
  edit: ComputedRef<boolean>;
  /** The paths it may leave empty (`keptPaths`). */
  kept: ComputedRef<ReadonlySet<string>>;
}> = Symbol("atui.form-optional");

export const TYPES_KEY: InjectionKey<ComputedRef<Record<string, Component>>> = Symbol("atui.types");
export const COMPONENTS_KEY: InjectionKey<ComputedRef<Record<string, Component> | undefined>> =
  Symbol("atui.components");
export const ERRORS_KEY: InjectionKey<ComputedRef<Record<string, string | undefined> | undefined>> =
  Symbol("atui.errors");

export const ACTION_HANDLER_KEY: InjectionKey<(name: string) => void> =
  Symbol("atui.action-handler");
export const CHANGE_HANDLER_KEY: InjectionKey<
  (type: TAsChangeType, path: string, value: unknown) => void
> = Symbol("atui.change-handler");
// Per-keystroke external-error dismissal hook. Separate from
// CHANGE_HANDLER_KEY so the public `change` event stays a blur-committed
// signal while dismissal fires on every input/paste.
export const DISMISS_EXTERNAL_AT_KEY: InjectionKey<(path: string) => void> = Symbol(
  "atui.dismiss-external-at",
);

export const UNION_CONTEXT_KEY: InjectionKey<TAsUnionContext | undefined> =
  Symbol("atui.union-context");

// Change-tracking handle. Present ONLY when `track-changes` is enabled on
// `<AsForm>` (or `trackChanges` on `useAsForm`). Public reader:
// `useAsFormPatch()` (throws a clear error when absent).
export const FORM_PATCH_KEY: InjectionKey<AsFormPatchHandle | undefined> =
  Symbol("atui.form-patch");

// The sections store the enclosing form uses, so a form inside it can tell that store from
// one provided between the two. Internal to `useAsForm`.
export const FORM_SECTIONS_KEY: InjectionKey<AsNestedSectionsStore> = Symbol("atui.form-sections");

// The domain data with the type's `@normalize.*` applied — the view a submit
// validates. Provided by `useAsForm` (computed once per data change); field
// live validation hands it to `@ui.form.validate` rules as `data`.
export const FORM_NORMALIZED_DATA_KEY: InjectionKey<ComputedRef<Record<string, unknown>>> = Symbol(
  "atui.form-normalized-data",
);

// The translator of the model's own texts for the rendered form: the app's `t`,
// or none when the def's schema was served translated (`FormDef.served`).
// A getter, so the def (reactive) is read where the text is.
export const MODEL_TEXTS_KEY: InjectionKey<() => UserTextT | undefined> =
  Symbol("atui.model-texts");
