// Components
export { AsForm, type AsFormProps, type AsFormRenderState } from "./components/as-form";
export { AsFormRoot, type AsFormRootProps } from "./components/as-form-root";
export { AsField, type AsFieldProps } from "./components/as-field";
export { AsFieldScope, type AsFieldScopeProps } from "./components/as-field-scope";
export { AsIterator, type AsIteratorProps } from "./components/as-iterator";
export { AsCollapsible } from "./components/as-collapsible";

// The components of the field types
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
  type AsActionProps,
  type AsFieldShellProps,
  type AsFieldShellState,
  type AsMultiSelectProps,
  type AsRefProps,
} from "./components/defaults";
export { createDefaultTypes } from "./hooks/create-default-types";
export type {
  TAsBaseComponentProps,
  TAsChangeType,
  TAsCollapsibleProps,
  TAsComponentProps,
  TAsFieldComponent,
  TAsFieldComponents,
  TAsRefSlotProps,
  TAsTypeComponents,
} from "./components/types";

// The form
export {
  useAsForm,
  useAsFormContext,
  useAsFormDef,
  useAsFormState,
  type AsFormDefOf,
  type UseAsFormDefOptions,
  type UseAsFormOptions,
} from "./hooks/use-as-form";
export type { AsFormElementProps, AsFormHandle, AsFormState } from "./hooks/form-handle";
export { createAsFormDef } from "@atscript/ui-core/form";
export type {
  AsNestedSectionsStore,
  RebaseOntoResult,
  TAsFormError,
  TAsFormSubmitResult,
  TAsFormValue,
  TAsHiddenError,
  TFormRule,
} from "@atscript/ui-core/form";

// A field
export {
  useAsCustomField,
  useAsField,
  type UseAsCustomFieldOptions,
  type UseAsCustomFieldReturn,
  type UseAsFieldOptions,
  type UseAsFieldReturn,
} from "./hooks/use-as-field";
export type { AsFieldPosition, AsUnionVariant } from "./hooks/context";
export {
  useAsFieldShell,
  type UseAsFieldShellOptions,
  type UseAsFieldShellReturn,
} from "./hooks/use-as-field-shell";

// Fields that hold others
export {
  useAsArray,
  useAsTuple,
  useAsUnion,
  type AsArrayRow,
  type AsTuplePosition,
  type UseAsArrayOptions,
  type UseAsArrayReturn,
  type UseAsTupleReturn,
  type UseAsUnionOptions,
  type UseAsUnionReturn,
} from "./hooks/use-as-structures";
export {
  createAsNestedSectionsStore,
  useAsDescendantErrorCounts,
  useAsErrorDismiss,
  useAsFieldScope,
  useAsLevel,
  useAsNestedSections,
  useAsOptionalField,
  useAsPath,
  useAsSibling,
  useAsTypeMap,
  useAsUnionVariant,
  useAsValueAt,
  useAsVisibleFields,
  type UseAsFieldScopeReturn,
  type UseAsNestedSectionsReturn,
  type UseAsOptionalFieldReturn,
  type UseAsTypeMapReturn,
} from "./hooks/use-as-tree";
export {
  useAsSection,
  type UseAsSectionOptions,
  type UseAsSectionReturn,
} from "./hooks/use-as-section";
export type { TResolveFieldPropOptions } from "@atscript/ui-core/form";

// Inputs
export { useAsTextInput, type UseAsTextInputReturn } from "./hooks/use-as-text-input";
export {
  useAsDate,
  useAsDecimal,
  useAsNumberInput,
  type AsDateInputProps,
  type AsDecimalPartProps,
  type AsNumberInputProps,
  type UseAsDateOptions,
  type UseAsDecimalOptions,
  type UseAsDecimalReturn,
  type UseAsNumberOptions,
} from "./hooks/use-as-number";
export {
  useAsTriStateCheckbox,
  type UseAsTriStateCheckboxReturn,
} from "./hooks/use-as-tri-state-checkbox";
export type { ValueProps } from "./hooks/use-live-field";

// Pickers
export {
  useAsPicker,
  type AsPickerOptionProps,
  type UseAsPickerOptions,
  type UseAsPickerReturn,
} from "./hooks/use-as-picker";
export { useAsTags, type UseAsTagsOptions, type UseAsTagsReturn } from "./hooks/use-as-tags";
export {
  useAsRefPicker,
  useAsValueHelp,
  type AsRefPickerRow,
  type UseAsRefPickerOptions,
  type UseAsRefPickerReturn,
  type UseAsValueHelpOptions,
  type UseAsValueHelpReturn,
} from "./hooks/use-as-value-help";
export type { UseAsValueHelpStatus } from "@atscript/ui-core/form";

// Focus
export {
  useAsBusyFocus,
  useAsDropdown,
  useAsFocusFirstAfter,
  useAsOptionalAddFlow,
  type UseAsDropdownReturn,
  type UseAsFocusFirstAfterReturn,
} from "./hooks/use-as-focus";

// Texts, and what ties a component to the core
export * from "./locale";
export * from "./reactivity";

// From `@atscript/ui`, so that an app needs no dependency on it
export {
  emptiedValue,
  formatIndexedLabelParts,
  getDefaultClientFactory,
  getDefaultOptionalMode,
  hasFieldMeta,
  isFieldDisabled,
  isFieldHidden,
  isFieldReadonly,
  isFieldRequired,
  joinPath,
  resetDefaultClientFactory,
  resolveOptionalMode,
  setDefaultClientFactory,
  setDefaultOptionalMode,
  UI_FORM_OPTIONAL_MODE,
  variantLabel,
  type ClientFactory,
  type FormDiffOptions,
  type FormFieldChange,
  type FormRebaseOptions,
  type TOptionalMode,
  type TypedClientFactory,
} from "@atscript/ui";
