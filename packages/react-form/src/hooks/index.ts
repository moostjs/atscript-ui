// The public hooks, all of them: `index.ts` exports this file, and our components import from
// nowhere else, so an app's own can do what they do.

// The form
export {
  createAsFormDef,
  useAsForm,
  useAsFormContext,
  useAsFormDef,
  useAsFormState,
  type AsFormDefOf,
  type UseAsFormDefOptions,
  type UseAsFormOptions,
} from "./use-as-form";
export type { AsFormElementProps, AsFormHandle, AsFormState } from "./form-handle";
export type {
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
} from "./use-as-field";
export type { AsFieldPosition, AsUnionVariant } from "./context";
export {
  useAsFieldShell,
  type UseAsFieldShellOptions,
  type UseAsFieldShellReturn,
} from "./use-as-field-shell";

// Fields that hold others
export {
  useAsArray,
  useAsTuple,
  useAsUnion,
  type AsArrayRow,
  type AsTuplePosition,
  type UseAsArrayOptions,
  type UseAsArrayReturn,
  type UseAsTupleOptions,
  type UseAsTupleReturn,
  type UseAsUnionOptions,
  type UseAsUnionReturn,
} from "./use-as-structures";
export { createAsNestedSectionsStore, type AsNestedSectionsStore } from "./sections-store";
export {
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
  type UseAsSiblingReturn,
  type UseAsTypeMapReturn,
  type UseAsValueAtReturn,
} from "./use-as-tree";
export { useAsSection, type UseAsSectionOptions, type UseAsSectionReturn } from "./use-as-section";
export type { TResolveFieldPropOptions } from "@atscript/ui-core/form";

// Inputs
export {
  useAsTextInput,
  type AsTextInputProps,
  type UseAsTextInputOptions,
  type UseAsTextInputReturn,
} from "./use-as-text-input";
export {
  useAsDate,
  useAsDecimal,
  useAsDecimalInput,
  useAsNumberInput,
  type AsDateInputProps,
  type AsDecimalPartProps,
  type AsNumberInputProps,
  type UseAsDateOptions,
  type UseAsDateReturn,
  type UseAsDecimalInputReturn,
  type FieldOfText,
  type UseAsDecimalOptions,
  type UseAsDecimalReturn,
  type UseAsNumberInputOptions,
  type UseAsNumberInputReturn,
} from "./use-as-number";
export {
  useAsTriStateCheckbox,
  type UseAsTriStateCheckboxOptions,
  type UseAsTriStateCheckboxReturn,
} from "./use-as-tri-state-checkbox";

// Pickers
export {
  useAsPicker,
  type AsPickerOptionProps,
  type UseAsPickerOptions,
  type UseAsPickerReturn,
} from "./use-as-picker";
export { useAsTags, type UseAsTagsOptions, type UseAsTagsReturn } from "./use-as-tags";
export {
  useAsRefPicker,
  useAsValueHelp,
  type AsRefPickerRow,
  type UseAsRefPickerOptions,
  type UseAsRefPickerReturn,
  type UseAsValueHelpOptions,
  type UseAsValueHelpReturn,
} from "./use-as-value-help";
export type { UseAsValueHelpStatus } from "@atscript/ui-core/form";

export { useAsControlUse, type UseAsControlUseReturn } from "./use-as-control-use";
export { useAsGroupUse, type AsGroupUseProps, type UseAsGroupUseReturn } from "./use-as-group-use";
export { useAsOutsidePress } from "./use-as-outside-press";
export { isComposing } from "./composing";

// Focus
export {
  useAsBusyFocus,
  useAsDropdown,
  useAsFocusFirstAfter,
  useAsFocusReturn,
  useAsOptionalAddFlow,
  type UseAsDropdownOptions,
  type UseAsDropdownReturn,
  type UseAsFocusFirstAfterReturn,
  type UseAsOptionalAddFlowOptions,
  type UseAsOptionalAddFlowReturn,
} from "./use-as-focus";
export {
  clearKeepingFocus,
  focusFirstField,
  focusNewFocusableAfter,
  focusQuietly,
  ignoreHeldEnter,
  isQuietFocus,
  pressKeepingFocus,
  rememberFocus,
  removeRowKeepingFocus,
  replacementOf,
  type RowFocusTargets,
  selectOnFocus,
} from "@atscript/ui-core/form";

// Texts, and what a function reads of the form's state
export * from "../locale";
export { useTracked } from "./use-tracked-read";
