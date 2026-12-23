// Components
export { AsForm, type AsFormProps, type AsFormRenderState } from "./components/as-form";
export { AsFormRoot, type AsFormRootProps } from "./components/as-form-root";
export { AsField, type AsFieldProps } from "./components/as-field";
export { AsFieldScope, type AsFieldScopeProps } from "./components/as-field-scope";
export { AsIterator, type AsIteratorProps } from "./components/as-iterator";
export { AsCollapsible } from "./components/as-collapsible";
export { AsPickerPopup, type AsPickerPopupProps } from "./components/as-picker-popup";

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
  type DateFieldProps,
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

// The hooks
export * from "./hooks";

// `@ui.*.classes` and `@ui.*.styles` for `className` and `style`
export { classOf, cx, styleOf } from "./class-names";

// From `@atscript/ui`, so that an app needs no dependency on it
export {
  emptiedValue,
  fieldOf,
  formatIndexedLabelParts,
  getDefaultClientFactory,
  getDefaultOptionalMode,
  hasFieldMeta,
  isArrayField,
  isFieldDisabled,
  isFieldHidden,
  isFieldReadonly,
  isFieldRequired,
  isObjectField,
  isTupleField,
  isUnionField,
  joinPath,
  META_LABEL,
  optionValue,
  optKey,
  optLabel,
  resetDefaultClientFactory,
  resolveOptionalMode,
  setDefaultClientFactory,
  setDefaultOptionalMode,
  UI_FORM_FN_LABEL,
  UI_FORM_OPTIONAL_MODE,
  variantLabel,
  type ClientFactory,
  type FieldPathOf,
  type FieldValueAt,
  type FormDef,
  type FormFieldDef,
  type FormDiffOptions,
  type FormFieldChange,
  type FormRebaseOptions,
  type TOptionalMode,
  type TypedClientFactory,
} from "@atscript/ui";

// The types the props and the hooks use
export type { OrUndefined } from "./or-undefined";
export type {
  ClientFactoryOptions,
  CreateFormDefOptions,
  FormUnionVariant,
  ResolvedValueHelp,
  TFormAction,
  TFormEntryOptions,
  UiT,
  UiTextParams,
  UiTexts,
  UiTranslate,
  UserTextT,
  ValueHelpInfo,
  ValueHelpScope,
  ValueLabel,
  ValueLabelArrangement,
  ValueText,
} from "@atscript/ui";
export type { FieldScope, Flag } from "@atscript/ui-core/form";
export type { TFieldEvaluated, TFnScope } from "@atscript/ui-fns";
