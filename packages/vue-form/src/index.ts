// Public components
export { default as AsForm } from "./components/as-form.vue";
export { default as AsField } from "./components/as-field.vue";
export { default as AsFieldScope } from "./components/as-field-scope.vue";
export { default as AsIterator } from "./components/as-iterator.vue";
export { default as AsCollapsible } from "./components/as-collapsible.vue";

// Default type components
export {
  AsFieldShell,
  AsInput,
  AsSelect,
  AsMultiSelect,
  AsRadio,
  AsCheckbox,
  AsParagraph,
  AsAction,
  AsObject,
  AsArray,
  AsUnion,
  AsTuple,
  AsRef,
  AsDecimal,
  AsNumber,
  AsDate,
  AsDatetime,
  AsTime,
} from "./components/defaults";

// Types
export type {
  TAsBaseComponentProps,
  TAsComponentProps,
  TAsComponentEmits,
  TAsRefSlotProps,
  TAsTypeComponents,
  TAsUnionContext,
  TAsChangeType,
  TAsCollapsibleProps,
  TAsCollapsibleSlots,
  AsFormExposed,
} from "./components/types";

// Factories
export { createAsFormDef } from "@atscript/ui-core/form";
export { createDefaultTypes } from "./composables/create-default-types";

// Composables — field-level
export { useAsField } from "./composables/use-as-field";
export type {
  UseAsFieldOptions,
  UseAsFieldReturn,
  UseAsFormFieldOptions,
  UseAsFormFieldReturn,
} from "./composables/use-as-field";
export type { AsFieldPosition, AsFieldScopeProps } from "./composables/field-position";

// Composables — form/state-level
export { useAsState } from "./composables/use-as-state";
export type { UseAsStateReturn, TFormSubmitValidator } from "./composables/use-as-state";
export { useAsForm } from "./composables/use-as-form";
export type {
  TAsFormSubmitResult,
  TAsFormValue,
  UseAsFormOptions,
  UseAsFormReturn,
} from "./composables/use-as-form";
export { useAsFormPatch } from "./composables/use-as-form-patch";
export type { AsFormPatchHandle, RebaseOntoResult } from "./composables/use-as-form-patch";
export { useAsExternalErrors } from "./composables/use-as-external-errors";
export type {
  UseAsExternalErrorsOptions,
  UseAsExternalErrorsReturn,
} from "./composables/use-as-external-errors";

// Composables — structured fields
export { useAsArray } from "./composables/use-as-array";
export type { UseAsArrayOptions, UseAsArrayReturn } from "./composables/use-as-array";
export { useAsTuple } from "./composables/use-as-tuple";
export type { UseAsTupleOptions, UseAsTupleReturn } from "./composables/use-as-tuple";
export { useAsUnion } from "./composables/use-as-union";
export type { UseAsUnionOptions, UseAsUnionReturn } from "./composables/use-as-union";
export { useAsUnionVariant } from "./composables/use-form-context";

// Composables — value help / dropdown
export { useAsValueHelp } from "./composables/use-as-value-help";
export type { UseAsValueHelpOptions, UseAsValueHelpReturn } from "./composables/use-as-value-help";
export { useAsDropdown } from "./composables/use-as-dropdown";

// Composables — collapsible-section store
export {
  provideAsNestedSectionsStore,
  useAsNestedSectionsStore,
  useAsDescendantErrorCounts,
  type AsNestedSectionsStore,
} from "./composables/use-as-nested-sections-store";
export { useAsLevel, provideAsNestedLevel } from "./composables/use-as-level";

// Composables — custom container renderers (section/pane replacements)
export { useAsFieldScope } from "./composables/use-as-field-scope";
export type {
  UseAsFieldScopeReturn,
  TResolveFieldPropOptions,
} from "./composables/use-as-field-scope";
export { useAsOptionalField } from "./composables/use-as-optional-field";
export type { UseAsOptionalFieldReturn } from "./composables/use-as-optional-field";
export { useAsVisibleFields } from "./composables/use-as-visible-fields";

// Composables — focus utilities
export {
  useAsFocusFirstAfter,
  useAsBusyFocus,
  focusFirstAfter,
  focusNewFocusableAfter,
} from "./composables/focus-after-toggle";
export { useAsGroupUse } from "./composables/use-as-group-use";
export type { AsGroupUseProps, UseAsGroupUseReturn } from "./composables/use-as-group-use";
export {
  focusFirstField,
  rememberFocus,
  removeRowKeepingFocus,
  type RowFocusTargets,
  selectOnFocus,
} from "@atscript/ui-core/form";

// Composables — choreography
export { useAsOptionalAddFlow } from "./composables/use-as-optional-add-flow";
export type {
  UseAsOptionalAddFlowOptions,
  UseAsOptionalAddFlowReturn,
} from "./composables/use-as-optional-add-flow";
export { useAsTriStateCheckbox } from "./composables/use-as-tri-state-checkbox";
export type {
  UseAsTriStateCheckboxOptions,
  UseAsTriStateCheckboxReturn,
} from "./composables/use-as-tri-state-checkbox";

// Composables — locale (drives decimal/currency formatting and the built-in texts)
export {
  getAsServedTexts,
  provideAsLocale,
  provideAsServedTexts,
  useAsLocale,
} from "./composables/use-as-locale";
export type { AsServedTexts, UseAsLocaleReturn } from "./composables/use-as-locale";
export { useAsModelTexts } from "./composables/use-as-model-texts";
// Dictionary texts of codes — `TFormState.displayText` / `useAsData().displayText`
// read them for a form; a custom root wires its own.
export { useValueHelpTexts } from "./composables/use-value-help-texts";
export type { UseValueHelpTextsReturn } from "./composables/use-value-help-texts";

// Composables — measurement & date inputs (companions to defaults)
export { useAsDecimal, useAsDecimalInput } from "./composables/use-as-decimal";
export type {
  AsDecimalInputProps,
  UseAsDecimalInputOptions,
  UseAsDecimalInputReturn,
  UseAsDecimalOptions,
  UseAsDecimalReturn,
} from "./composables/use-as-decimal";
export { useAsNumber } from "./composables/use-as-number";
export type { UseAsNumberOptions, UseAsNumberReturn } from "./composables/use-as-number";
export { useAsDualInput } from "./composables/use-as-dual-input";
export type { UseAsDualInputOptions, UseAsDualInputReturn } from "./composables/use-as-dual-input";
export { createDateInput as useAsDate } from "@atscript/ui-core/form";
export type { UseAsDateOptions, UseAsDateReturn } from "@atscript/ui-core/form";

// Composables — read-only context wrappers
export { useAsPath } from "./composables/use-as-path";
export type { UseAsPathReturn } from "./composables/use-as-path";
export { useAsTypeMap } from "./composables/use-as-type-map";
export type { UseAsTypeMapReturn } from "./composables/use-as-type-map";
export { useAsData } from "./composables/use-as-data";
export type { UseAsDataReturn } from "./composables/use-as-data";
export { useAsErrorDismiss } from "./composables/use-as-error-dismiss";
export type { AsErrorDismiss } from "./composables/use-as-error-dismiss";

// Re-exports from @atscript/ui
export {
  setDefaultClientFactory,
  getDefaultClientFactory,
  resetDefaultClientFactory,
  type ClientFactory,
  type TypedClientFactory,
} from "@atscript/ui";
// Optional fields: business / technical — set the app-wide mode next to
// `createDefaultTypes()`.
export {
  setDefaultOptionalMode,
  getDefaultOptionalMode,
  resolveOptionalMode,
  emptiedValue,
  // The required marker's rule
  isFieldRequired,
  UI_FORM_OPTIONAL_MODE,
  type TOptionalMode,
} from "@atscript/ui";
// Framework-agnostic helpers used alongside the container-renderer
// composables — re-exported so consumers don't reach into the transitive
// `@atscript/ui` dep.
export {
  joinPath,
  hasFieldMeta,
  isFieldHidden,
  isFieldDisabled,
  isFieldReadonly,
  // Labels as the stock components word them
  formatIndexedLabelParts,
  variantLabel,
} from "@atscript/ui";
// Change-tracking value shapes — re-exported so a consumer of
// `useAsFormPatch()` can type holding variables (`FormFieldChange[]`) and the
// `getPatch` options (`FormDiffOptions`) without reaching into the transitive
// `@atscript/ui` dep. Mirrors the `ClientFactory` re-export above.
export type { FormFieldChange, FormDiffOptions, FormRebaseOptions } from "@atscript/ui";

// Composable types (for advanced use)
export type {
  TAsFormError,
  TAsHiddenError,
  TFormState,
  TFormDisplayTextOptions,
  TFormRule,
  TFormFieldCallbacks,
  TFormFieldRegistration,
} from "@atscript/ui-core/form";
