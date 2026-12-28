// ── Annotation key constants ────────────────────────────────
export {
  // Cross-surface root
  UI_TYPE,
  // Form static
  UI_FORM_PLACEHOLDER,
  UI_FORM_HINT,
  UI_FORM_CLASSES,
  UI_FORM_STYLES,
  UI_FORM_AUTOCOMPLETE,
  UI_FORM_DISABLED,
  UI_FORM_OPTIONS,
  UI_FORM_ORDER,
  UI_FORM_TYPE,
  UI_FORM_COMPONENT,
  UI_FORM_HIDDEN,
  UI_FORM_ATTR,
  UI_FORM_GRID_COL_SPAN,
  UI_FORM_GRID_ROW_SPAN,
  UI_FORM_SUBMIT_TEXT,
  UI_FORM_SUBMIT_HIDDEN,
  UI_FORM_LABEL_SINGULAR,
  UI_FORM_ACTION,
  UI_FORM_PREFIX,
  UI_FORM_PREFIX_REF,
  UI_FORM_PREFIX_ICON,
  UI_FORM_SUFFIX,
  UI_FORM_SUFFIX_REF,
  UI_FORM_SUFFIX_ICON,
  UI_FORM_OPTIONAL_MODE,
  UI_ARRAY_ADD_LABEL,
  UI_ARRAY_REMOVE_LABEL,
  // Table static
  UI_TABLE_WIDTH,
  UI_TABLE_FILL,
  UI_TABLE_COMPONENT,
  UI_TABLE_SELECT_WITH,
  UI_TABLE_EXCLUDE,
  UI_TABLE_ATTR,
  UI_TABLE_CLASSES,
  UI_TABLE_STYLES,
  UI_TABLE_TYPE,
  UI_TABLE_ORDER,
  UI_TABLE_TOTAL,
  UI_TABLE_PERIOD,
  // Dictionary
  UI_DICT_LABEL,
  UI_DICT_DESCR,
  UI_DICT_ATTR,
  UI_DICT_FILTERABLE,
  UI_DICT_SORTABLE,
  UI_DICT_SEARCHABLE,
  // A code shown with its text
  UI_VALUE_LABEL,
  // Navigation
  UI_NAV_GROUP,
  UI_NAV_ORDER,
  UI_NAV_HIDDEN,
  // DB
  DB_REL_FK,
  DB_WRITE_ONLY,
  DB_HTTP_PATH,
  DB_AMOUNT_CURRENCY,
  DB_AMOUNT_CURRENCY_REF,
  DB_UNIT,
  DB_UNIT_REF,
  DB_COLUMN_PRECISION,
  // Workflow
  WF_ACTION_WITH_DATA,
  // Meta
  META_LABEL,
  META_ID,
  META_DESCRIPTION,
  META_READONLY,
  META_REQUIRED,
  META_DEFAULT,
  META_SENSITIVE,
  EXPECT_MAX_LENGTH,
  EXPECT_ARRAY_UNIQUE_ITEMS,
  // Form dynamic
  UI_FORM_FN_PREFIX,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_PLACEHOLDER,
  UI_FORM_FN_DESCRIPTION,
  UI_FORM_FN_HINT,
  UI_FORM_FN_HIDDEN,
  UI_FORM_FN_DISABLED,
  UI_FORM_FN_READONLY,
  UI_FORM_FN_OPTIONS,
  UI_FORM_FN_ATTR,
  UI_FORM_FN_VALUE,
  UI_FORM_FN_CLASSES,
  UI_FORM_FN_STYLES,
  UI_FORM_FN_TITLE,
  UI_FORM_FN_SUBMIT_TEXT,
  UI_FORM_FN_SUBMIT_DISABLED,
  UI_FORM_FN_SUBMIT_HIDDEN,
  // Table dynamic
  UI_TABLE_FN_PREFIX,
  UI_TABLE_FN_ATTR,
  UI_TABLE_FN_CLASSES,
  UI_TABLE_FN_STYLES,
  // Validation
  UI_FORM_VALIDATE,
} from "./shared/annotation-keys";

// ── Form types ──────────────────────────────────────────────
export type {
  FormDef,
  FormFieldDef,
  FormArrayFieldDef,
  FormObjectFieldDef,
  FormUnionFieldDef,
  FormTupleFieldDef,
  FormUnionVariant,
  TFormEntryOptions,
  TFormAction,
} from "./form/types";
export { isArrayField, isObjectField, isUnionField, isTupleField } from "./form/types";
/** @internal Shared with `@atscript/ui-core`. */
export { childFields } from "./form/types";

// ── Form definition builder ─────────────────────────────────
export { createFormDef, buildUnionVariants } from "./form/create-form-def";
export type { CreateFormDefOptions } from "./form/create-form-def";

// ── Optional fields: business / technical ───
export {
  setDefaultOptionalMode,
  getDefaultOptionalMode,
  resolveOptionalMode,
  emptiedValue,
} from "./form/optional-mode";
export type { TOptionalMode } from "./form/optional-mode";
export { normalizeLoadedEmpty } from "./form/loaded-empty";

// ── Declared form actions (host-fired action gating) ────────
export { getDeclaredFormActions, getDeclaredFormAction } from "./form/form-actions";
export type { FormActionInfo } from "./form/form-actions";

// ── Field resolver (extensible) ─────────────────────────────
export type { FieldResolver, TResolveOptions } from "./shared/field-resolver";
export {
  StaticFieldResolver,
  defaultResolver,
  setResolver,
  getResolver,
  resolveFieldProp,
  resolveFormProp,
  resolveStatic,
  hasComputedAnnotations,
  isFieldHidden,
  isFieldDisabled,
  isFieldReadonly,
  getFieldMeta,
  hasFieldMeta,
  asArray,
  parseStaticAttrs,
  resolveAttrs,
} from "./shared/field-resolver";
export {
  groupOptions,
  optDescription,
  optKey,
  optLabel,
  optionLabel,
  parseStaticOptions,
  resolveOptions,
  type OptionGroup,
} from "./value-help";
// `@ui.valueLabel` — a code shown with its text
export { arrangeText, codeOf, valueLabelOf } from "./shared/value-label";
export type { ValueLabel, ValueLabelArrangement, ValueText } from "./shared/value-label";

// ── Path utilities ──────────────────────────────────────────
export {
  joinPath,
  // Internal: shared with `@atscript/vue-form`.
  parentPrefix,
  getByPath,
  setByPath,
  deleteByPath,
  createFormValueResolver,
  createFormData,
  // Internal: shared with `@atscript/ui-core`.
  logValueError,
  withoutNaN,
  detectUnionVariant,
  // Internal: shared with `@atscript/vue-form`.
  markUnionVariant,
  fieldsAlongPath,
} from "./form/path-utils";
export type { TFormValueResolver } from "./form/path-utils";

// ── Structural deep clone (framework-agnostic) ──────────────
export { deepClone } from "./form/clone";
export type { CloneUnwrap } from "./form/clone";

// ── Validation ──────────────────────────────────────────────
export {
  getFormValidator,
  keptPaths,
  createFieldValidator,
  setDefaultValidatorPlugins,
  getDefaultValidatorPlugins,
  isContainerKind,
  UI_FORM_VALIDATE_ERROR_CODE,
  isFieldRequired,
} from "./form/validate";
export type {
  FormValidator,
  TFormValidatorCallOptions,
  TFieldValidatorOptions,
} from "./form/validate";

// ── Form diff engine (framework-agnostic) ───────────────────
export { deepEqual } from "./form/deep-equal";
export { buildFormDiff } from "./form/diff";
export { omitSkippedNavFields } from "./form/skipped-nav";
/** @internal Shared with `@atscript/ui-core`. */
export { isRelatedRow } from "./form/skipped-nav";
export { omitDerivedFields, formPayload } from "./form/omit-derived";
export type { FormDiffResult, FormDiffOptions, FormFieldChange } from "./form/diff";

// ── Per-field dirty predicate (framework-agnostic) ──────────
export { isPathDirty, collectDirtyPaths } from "./form/dirty";

// ── Form apply + 3-way rebase (framework-agnostic) ──────────
export { applyFormChanges } from "./form/apply";
export { buildFormRebase } from "./form/rebase";
export type { FormRebaseOptions, FormRebaseResult } from "./form/rebase";
export { unionVariantChanged } from "./form/union-detect";

// ── Error-map utilities (framework-agnostic) ────────────────
export {
  FORM_ERROR_KEY,
  validatorErrorsToMap,
  mergeErrorMaps,
  omitPaths,
  iteratePathAncestors,
  buildDescendantErrorCounts,
} from "./form/error-utils";

// ── Grid layout (framework-agnostic) ────────────────────────
export {
  DEFAULT_COL_SPAN,
  DEFAULT_ROW_SPAN,
  parseColSpan,
  parseRowSpan,
  resolveGridSpec,
  buildGridClasses,
} from "./form/grid";
export type { GridSpec, GridSpanArgs } from "./form/grid";

// ── Form label helpers (framework-agnostic) ─────────────────
export {
  resolveSingularLabel,
  // Internal: shared with `@atscript/vue-form`, which exports it.
  formatIndexedLabelParts,
} from "./form/labels";
// Internal: shared with `@atscript/vue-form`, which exports it.
export { variantLabel } from "./form/variant-label";
// Internal: shared with `@atscript/vue-form`.
export { heldOptions, isTriState, preserveShape, soleRow, tagItem, tagItems } from "./form/shape";
// The logic of the lists and tags inputs a framework package draws itself
export { fieldOf, type FieldPathOf, type FieldValueAt } from "./form/field-of";
export { addTag, keyInTags, matchingOptions, moveInList, type TagsKey } from "./form/pickers";

// ── Measurement annotations (framework-agnostic) ────────────
export {
  extractMeasurement,
  resolveMeasurement,
  // Internal: shared with `@atscript/vue-form`.
  refText,
} from "./form/measurement";
// Internal: shared with `@atscript/vue-form` and `@atscript/react-form`.
export { dateTypeOfTags, numberAdornment, numberStep } from "./form/field-type";
export { soleValueMember } from "./form/db-column";
export { isExactNumberText } from "./shared/exact-number";
export type { Measurement, MeasurementInfo } from "./form/measurement";

// ── Amounts stored in the smallest unit (`@db.amount.minor`) ─
export { amountErrors, toMainUnit, toSmallestUnit } from "./form/amount";
export type { TErrorsOf } from "./form/amount";
export { serverErrors } from "./form/server-errors";
// Internal: shared with `@atscript/ui-table` and `@atscript/ui-core`.
export {
  amountError,
  amountErrorIn,
  amountPath,
  fieldAmount,
  isTypedAmount,
  storedWhole,
  typedAmount,
  visitRefAmounts,
  withDigits,
} from "./form/amount";
export type { RefAmount } from "./form/amount";

// ── Decimal formatting + parsing (framework-agnostic) ───────
// Shared by `@atscript/vue-table` cells and `@atscript/vue-form` composables;
// the storage value path is string-only so DB-precision decimals don't bounce
// through floats.
export {
  enforceScale,
  formatDecimalForDisplay,
  getCurrencyDecimals,
  getCurrencyDisplayParts,
  getDecimalSeparator,
  getThousandsSeparator,
  groupInteger,
  joinDecimalString,
  parseDecimalInput,
  splitDecimalString,
} from "./form/decimal-format";
export type { CurrencyDisplay, DecimalParts, FormatDecimalOptions } from "./form/decimal-format";
/** @internal Shared with `@atscript/ui-table` and `@atscript/ui-core`. */
export { getNumberFormat, groupSignsOf } from "./form/decimal-format";

// ── Table types ─────────────────────────────────────────────
export type {
  TableDef,
  TableActionsModel,
  ColumnDef,
  ColumnValueKind,
  MetaResponse,
  FieldMeta,
  SearchIndexInfo,
  RelationInfo,
  SortControl,
  PaginationControl,
  TableQueryState,
} from "./table/types";
export type { PeriodUnit, TableTotalsSupport, TotalFn } from "./table/totals-types";
/** @internal Shared with `@atscript/ui-table`. */
export { PERIOD_UNITS, TOTAL_FNS } from "./table/totals";

// ── Re-exports from @atscript/db-client (used in TableDef + MetaResponse) ──
export type {
  TCrudOp,
  TCrudPermissions,
  TDbActionInfo,
  TDbActionIntent,
  TDbActionLevel,
  TDbActionProcessor,
} from "@atscript/db-client";

// ── Table definition builder ────────────────────────────────
export { createTableDef } from "./table/create-table-def";
/** @internal Shared with `@atscript/ui-table`. */
export { fieldColumn } from "./table/field-column";
export {
  NUMERIC_VALUE_KINDS,
  coerceNumericText,
  isNumericText,
  optionValue,
} from "./table/value-kind";
// Orders two `decimal` / `long` values exactly; the digits of a currency by ISO 4217, the same
// in every browser.
export { compareExact, currencyDigits } from "@atscript/db/meta";

// ── Value-help (unified options resolution) ─────────────────
export {
  DEFAULT_BOOLEAN_LABELS,
  extractFieldLiteralOptions,
  extractLiteralOptions,
  isPureLiteralUnion,
  extractValueHelp,
  valueHelpKey,
  valueHelpDictPaths,
  ValueHelpClient,
  invalidateValueHelpCache,
  setValueHelpCacheTtl,
  valueHelpSelect,
  valueHelpScope,
  valueHelpFills,
  valueHelpOptions,
  VALUE_HELP_OPTIONS_CAP,
  // One read of a binding's dictionary, the dropdowns over it and its rows' text
  valueHelpSource,
  valueHelpColumns,
  valueHelpRowText,
  valueHelpDropdown,
  listsDictionary,
  // The picker a column's value filter offers, and the distinct values' pager
  valuePickerMode,
  createDistinctPager,
  isPickerDeclined,
  resolveValueHelp,
  resetValueHelpCache,
  /** @internal Shared with `@atscript/ui-core`. */
  readsField,
  // Texts of codes bound to a dictionary and the words a value shows as
  valueHelpText,
  loadValueHelpTexts,
  readValueHelpTexts,
  onValueHelpTexts,
  displayValue,
} from "./value-help";
/** @internal Shared with `@atscript/ui-core`. */
export { knownValueHelpCodes, retryValueHelpTexts } from "./value-help";
export type {
  ValueHelpSource,
  ValueHelpSourceOptions,
  ValueHelpTextOptions,
  DisplayValueOptions,
  ValueHelpInfo,
  ValueHelpSearchOptions,
  ValueHelpResult,
  ResolvedValueHelp,
  ValueHelpScope,
  ValueHelpFillWrite,
  ValuePickerMode,
  DistinctPager,
  DistinctPagerOptions,
} from "./value-help";

// ── Client factory (shared by tables + value-help) ──────────
export {
  setDefaultClientFactory,
  getDefaultClientFactory,
  resetDefaultClientFactory,
  type ClientFactory,
  type TypedClientFactory,
  type ClientFactoryOptions,
} from "./client-factory";
// What every client output is typed as: the public members of `Client`.
export type { ClientLike } from "@atscript/db-client";

// ── Shared meta cache (single /meta fetch per URL across tables + value-help)
export {
  getMetaEntry,
  getMetaTableDef,
  retainMetaEntry,
  setMetaCacheMaxEntries,
  resetMetaCache,
  setMetaCacheIdentity,
  getMetaCacheIdentity,
  onMetaCacheReset,
} from "./shared/meta-cache";
export type { MetaCacheEntry, MetaEntryOptions } from "./shared/meta-cache";
/** @internal Shared with `@atscript/vue-table`. */
export { createMetaClient, forgetOfflineMeta } from "./shared/meta-cache";

// ── Shared utilities ────────────────────────────────────────
export { str, escapeRegex, quoted } from "./shared/str";
// The dev-build gate for warnings (`@atscript/ui-table` re-exports it)
export { DEV } from "./shared/dev";
// AND-merges filters: the one AND of every filter the UI sends
export { mergeFilters } from "./shared/merge-filters";
/** @internal Shared with `@atscript/ui-table` and `@atscript/vue-table`. */
export { stableValueKey } from "./shared/stable-key";
// Which component renders a field, a variant or a cell
export { resolveComponent } from "./shared/resolve-component";
/** @internal Shared with `@atscript/react-form`. */
export { findComponent } from "./shared/resolve-component";
export {
  toDate,
  // Internal: shared with `@atscript/ui-table`.
  utcDay,
} from "./shared/to-date";
export type { DateValue } from "./shared/to-date";

// ── Table column helpers ────────────────────────────────────
export { getSortableColumns, getFilterableColumns, getColumn } from "./table/column-resolver";

// ── Navigate-action href (render-time `$1` interpolation) ───
export { fillHref, navigateHrefFor } from "./table/navigate-href";

// ── Model nav routes (metadata-driven app navigation) ───────
export { buildModelRoutes } from "./nav/model-routes";
export type { TModelRoute } from "./nav/model-routes";

// ── UI texts (i18n) ─────────────────────────────────────────
// The catalog itself is `AS_UI_MESSAGES` from `@atscript/ui/messages`.
export { formatLocaleOf } from "./i18n/format-locale";
/** @internal Shared with the framework packages. */
export { NO_LANGUAGES } from "./i18n/format-locale";
export { setUiLocale } from "./i18n/ui-texts";
export type { UiTranslate, UiT, UiTextParams } from "./i18n/ui-texts";
/** @internal Shared with `@atscript/ui-table` and the `@atscript/vue-*` packages. */
export {
  createUiTexts,
  getUiTexts,
  activateUiTexts,
  olderCodeOf,
  onUiLocaleChange,
} from "./i18n/ui-texts";
/** @internal */
export type { UiTexts } from "./i18n/ui-texts";

// The model's own texts (labels, hints, option labels, …), translated at render time with the
// app's `t` by the rules and keys the server translates a served type by.
export type { UserTextT } from "./i18n/model-texts";
export { userText, fieldText, deserializeServedType, markServedType } from "./i18n/model-texts";
/** @internal */
export { isServedType } from "./i18n/model-texts";
