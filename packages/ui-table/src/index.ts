// ── Filter types ────────────────────────────────────────────
export type { FilterConditionType, FilterCondition, FieldFilters } from "./filters/filter-types";

// ── Filter condition helpers ────────────────────────────────
export {
  isFilled,
  hasSecondValue,
  isSimpleEq,
  pickedValues,
  pickedConditions,
  conditionLabel,
  filledFilterCount,
  compactFieldFilters,
  filterTokenLabel,
  NULL_OPS,
} from "./filters/filter-conditions";

// ── Filter conditions map ───────────────────────────────────
export type { ColumnFilterType, FilterableColumn } from "./filters/filter-conditions-map";
export { conditionsForType, columnFilterType } from "./filters/filter-conditions-map";
export {
  columnFilterKind,
  columnFilterConditions,
  columnDefaultCondition,
  isColumnFilterable,
} from "./filters/column-filter";
// Internal: the per-column resolver the filter UIs of `@atscript/vue-table` read.
export { columnFilter } from "./filters/column-filter";
// Internal: shared with `@atscript/ui-core`.
export { amountFilterDigits, amountText } from "./filters/amount-filter";
export type { ColumnFilter, ValueEncoding } from "./filters/column-filter";
export { isTemporalKind } from "./filters/filter-conditions-map";

// ── Escape regex ────────────────────────────────────────────
export { escapeRegex, unescapeRegex } from "./filters/escape-regex";

// ── Filter input format ─────────────────────────────────────
export {
  parseFilterInput,
  parseColumnFilterInput,
  formatFilterCondition,
  defaultCondition,
} from "./filters/filter-input-format";

// ── Pasted values ───────────────────────────────────────────
export type { SplitFilterValues } from "./filters/split-values";
export { splitFilterValues } from "./filters/split-values";
// Internal: shared with `@atscript/ui-core`.
export { isTypedForm, readFilterValue } from "./filters/split-values";

// ── Filters to Uniquery ─────────────────────────────────────
export type { FiltersToUniqueryOptions } from "./filters/filters-to-uniquery";
export { filtersToUniqueryFilter } from "./filters/filters-to-uniquery";
export type {
  DecomposedUniqueryFilter,
  DecomposeUniqueryFilterOptions,
  UnknownFilter,
  UnsupportedFilter,
  UnsupportedFilterReason,
} from "./filters/uniquery-to-filters";
export {
  decomposeUniqueryFilter,
  filterExprFields,
  filterExprKey,
  normalizeResidualFilters,
  uniqueryFilterToFieldFilters,
} from "./filters/uniquery-to-filters";
export { formatFilterExpr } from "./filters/format-filter-expr";

// ── Temporal filters (date / date-time) ─────────────────────
export type { TemporalOptions, TemporalShortcut } from "./filters/temporal";
export { isTemporalValue, temporalShortcuts } from "./filters/temporal";
// Internal: shared with `@atscript/vue-table`.
export { temporalInputValue, temporalKind } from "./filters/temporal";
export { columnTemporalShortcuts } from "./filters/column-filter";
export type { ConditionEncoder } from "./filters/value-encoder";
export { createColumnValueEncoder } from "./filters/value-encoder";
// Internal: shared with `@atscript/vue-table`.
export type { FormatColumnConditionOptions } from "./filters/temporal-format";
export { formatColumnCondition, formatColumnValue } from "./filters/temporal-format";

// ── Date shortcuts ──────────────────────────────────────────
export type { DateShortcut } from "./filters/date-shortcuts";
export { dateShortcuts } from "./filters/date-shortcuts";

// ── Preset types ────────────────────────────────────────────
export type { PresetSnapshot } from "./presets/preset-types";
export type {
  PresetSnapshotWire,
  PresetColumnWidthEntry,
  PresetFilterOpEntry,
  PresetChartEntry,
  PresetGrouping,
  PresetSorterEntry,
} from "./presets/preset-wire-types";
export type { PresetAspect, AspectMask } from "./presets/preset-aspects";
export { PRESET_ASPECTS, derivePresetAspects } from "./presets/preset-aspects";

// Internal: shared with `@atscript/vue-table`.
export {
  ASPECT_LABELS,
  aspectsOf,
  ownerNameOf,
  readPresetLabel,
} from "./presets/preset-aspect-display";

// ── Preset wire converter ───────────────────────────────────
export { toWireSnapshot, fromWireSnapshot } from "./presets/preset-wire";

// ── Preset application-layer types ──────────────────────────
export type {
  AppConfData,
  AsPresetEntryData,
  AsPresetEntryRow,
  AsPresetsErrorCode,
  PresetCapabilities,
  PresetData,
  PresetLimitReachedBody,
  UserConfData,
} from "./presets/preset-data-types";

// ── Preset id helpers + reserved namespaces ─────────────────
export {
  SYSTEM_PRESET_PREFIX,
  USER_CONF_PREFIX,
  APP_CONF_PREFIX,
  RESERVED_ID_PREFIXES,
  STANDARD_PRESET_ID,
  userConfId,
  appConfId,
  isSystemPresetId,
  normaliseSystemPresetId,
} from "./presets/preset-id";

// ── System presets ──────────────────────────────────────────
export type { SystemPreset, SystemPresetInput } from "./presets/system-presets";
export { resolveSystemPresets } from "./presets/system-presets";

// ── Hidden-field pruning ────────────────────────────────────
export type { DroppedFields, KnownFields } from "./presets/prune-preset-snapshot";
export {
  canonicalPresetSnapshot,
  prunePresetSnapshot,
  pruneResidualFilters,
  restoreDroppedEntries,
} from "./presets/prune-preset-snapshot";

// ── Dirty detection ─────────────────────────────────────────
export { stableStringify, isDirtyAgainst } from "./presets/preset-dirty";

// ── Local draft (localStorage overlay) ──────────────────────
export type { PresetDraft, DraftPersistedAspect } from "./presets/preset-draft";
export {
  DRAFT_PERSISTED_ASPECTS,
  serializeDraft,
  deserializeDraft,
  isEmptyDraft,
  draftMatchesPreset,
} from "./presets/preset-draft";

// ── PresetsClient (preset + userConf rows) ──────────────────
export type {
  PresetsClientConfig,
  PresetsListResult,
  PresetsSaveAsOptions,
  PresetsSaveResult,
} from "./presets/presets-client";
export {
  PresetsClient,
  PresetsHttpError,
  isAuthError,
  isUnavailableError,
} from "./presets/presets-client";

// ── Presets in a place without an endpoint ──────────────────
export type { PresetEntry, PresetScope, PresetStore } from "./presets/preset-store";
/** @internal Shared with `@atscript/ui-core`. */
export { PresetStoreClient, type PresetsAccess } from "./presets/preset-store";

// ── Presets session cache (browser, identity-bound) ─────────
export type { PresetRows, PresetsCacheListener } from "./presets/presets-cache";
export {
  cachedPresetCapabilities,
  cachedPresetRows,
  invalidatePresetsCache,
  isPresetsCacheActive,
  loadPresetCapabilities,
  loadPresetRows,
  presetsCacheKey,
  publishPresetsWrite,
  setPresetsCacheMaxAge,
  sharedPresetsClient,
  subscribePresetsCache,
} from "./presets/presets-cache";

// ── AppPrefsClient (app-wide user prefs) ────────────────────
export type { AppPrefsClientConfig, AppPrefsLoadResult } from "./presets/app-prefs-client";
export { AppPrefsClient } from "./presets/app-prefs-client";
export type { PresetsLocale } from "./presets/locale-client";

// ── Query builder ──────────────────────────────────────────
export type { BuildTableQueryOptions } from "./query/build-table-query";
export { buildTableQuery } from "./query/build-table-query";
export { mergeSorters } from "./query/merge-sorters";
export { mergeFilters } from "@atscript/ui";

// ── URL query bridge ───────────────────────────────────────
export type {
  AspectGate,
  UrlQueryStateLike,
  UrlQueryStateSnapshot,
  UrlQueryDefaults,
  UrlQueryParseOptions,
  UrlQuerySync,
} from "./query/url-query";
export type {
  UrlQueryRecord,
  UrlQueryRecordInput,
  UrlQueryRecordOptions,
} from "./query/url-query-record";
export { stateToUrlQueryRecord, urlQueryRecordToString } from "./query/url-query-record";
// Internal: the bridge behind `useTableUrlQuery` in `@atscript/vue-table`.
export {
  leadingKey,
  mergeUrlQueryRecord,
  tableUrlPart,
  urlQueryStringToRecord,
} from "./query/url-query-record";
export { parseSearch, stringifySearch } from "./query/search-string";
// Internal: the echo guards of the URL.
export { sameSearch, sameUrlQuery, tableSpelling } from "./query/same-query";
/** @internal Shared with `@atscript/ui-core`. */
export {
  encodedLength,
  fitsBody,
  MAX_QUERY_LENGTH,
  MAX_URL_LENGTH,
  queryLength,
  urlQueryThatFits,
} from "./query/query-length";
export {
  URL_SNAPSHOT_KEY,
  gateOwns,
  residualGateOwns,
  resolveAspectGate,
  stateToUrlQueryString,
  urlQueryConsumesKey,
  urlQueryStringToState,
} from "./query/url-query";

// ── Groups and totals ───────────────────────────────────────
export type {
  DroppedGrouping,
  GroupingField,
  GroupingSort,
  GroupingSource,
  GroupingTotal,
  GroupStep,
  TableGrouping,
  TableGroupingInput,
  ChartPick,
  TableCharts,
} from "./grouping/types";
export {
  defaultPeriod,
  defaultTotals,
  groupingDimensions,
  groupingMeasures,
  measureRefs,
  resolveGrouping,
  ROW_COUNT,
  sameGrouping,
  totalFnsOf,
} from "./grouping/normalize";
export { totalKey } from "./grouping/grouping-to-url";
/** @internal Shared with `@atscript/ui-core`. */
export { levelKey } from "./grouping/grouping-to-url";
export type { GroupingUrl, GroupingUrlReader } from "./grouping/grouping-url";
export { applyGroupingUrl, readGroupingUrl } from "./grouping/grouping-url";
export type { PeriodClock } from "./grouping/group-filter";
export { groupFilter, groupKey } from "./grouping/group-filter";
export { groupText, totalText } from "./grouping/group-text";
export type {
  TotalEntry,
  TotalsGroup,
  TotalsInput,
  TotalSortIssue,
  TotalsPage,
  TotalsPlace,
  TotalsSource,
} from "./grouping/totals-query";
export { loadTotals, totalSortIssue } from "./grouping/totals-query";
export type { TotalMeasure } from "./grouping/group-text";
export type { ChartScale, ChartScaleOptions } from "./grouping/chart-scale";
export { chartScale, periodSeries, tickText } from "./grouping/chart-scale";
export type {
  ChartLine,
  ChartNode,
  ChartShapePoint,
  ChartSlice,
  ChartTrendLine,
  SparkLine,
} from "./grouping/chart-shapes";
export { chartLine, chartSlices, chartTrend, sparkLine } from "./grouping/chart-shapes";
export type { ComparedPeriods, NoPeriodBefore, PeriodCompare } from "./grouping/period-before";
/** @internal Shared with `@atscript/ui-core`. */
export {
  comparePeriods,
  dayText,
  lastMonths,
  monthText,
  periodText,
} from "./grouping/period-before";
/** @internal Shared with `@atscript/ui-core`. */
export { changePercent, largeText, targetPercent } from "./grouping/kpi-text";
/** @internal Shared with `@atscript/ui-core`. */
export { partText, sumOfValues } from "./grouping/chart-shapes";
/** @internal Shared with `@atscript/ui-core`. */
export { changeText, totalMeasure } from "./grouping/group-text";
/** @internal Shared with `@atscript/ui-core`. */
export { canReverse, onlyValueOf } from "./grouping/totals-query";
/** @internal Shared with `@atscript/ui-core`. */
export { chartNumber } from "./grouping/chart-scale";
/** @internal Shared with `@atscript/ui-core`. */
export type { ChartInput, ChartPeriods } from "./grouping/chart-query";
/** @internal Shared with `@atscript/ui-core`. */
export {
  loadFirstDay,
  loadLastGroups,
  loadPeriods,
  loadRefs,
  loadTopGroups,
} from "./grouping/chart-query";
/** @internal Shared with `@atscript/ui-core`. */
export { canBePeriods, textPeriods } from "./grouping/text-period";
/** @internal Shared with `@atscript/ui-core`. */
export type { TimeRanges } from "./grouping/chart-filter";
/** @internal Shared with `@atscript/ui-core`. */
export {
  ALL_TIME,
  chosenValues,
  commonRanges,
  hasRanges,
  isOnePeriod,
  isSameValue,
  rangeConditions,
  rangesOfConditions,
  rangesOfFilter,
  sameConditions,
  valueConditions,
} from "./grouping/chart-filter";
/** @internal Shared with `@atscript/ui-core`. */
export { periodRange, periodWeekStart, periodZone } from "./grouping/group-filter";
/** @internal Shared with `@atscript/ui-core`. */
export { groupUrlState } from "./grouping/group-url";
/** @internal Shared with `@atscript/ui-core`. */
export {
  reckoningOf,
  timeFilter,
  timeKindOf,
  untilFilter,
  type TimeReckoning,
} from "./grouping/time-column";

// ── Selection ──────────────────────────────────────────────
export type { SelectionMode, SelectionQuery } from "./selection/selection-fns";
export {
  togglePk,
  trimSelection,
  rowsToPks,
  selectionQueryOf,
  selectionSignature,
} from "./selection/selection-fns";

// ── Row and table actions ──────────────────────────────────
// Internal: shared with `@atscript/vue-table`, which exports the public ones.
export type {
  ConfirmScope,
  LocalRowAction,
  RowActionsConfig,
  TTableActionInfo,
} from "./actions/action-types";
export { REMOVE_PROCESSOR } from "./actions/action-types";
export type { ActionBuckets, ActionGate, ActionVerdict } from "./actions/intent-scope";
export {
  actionIdentifiers,
  applyGate,
  applyRowsGate,
  ariaDisabled,
  ariaLabelFor,
  excludeIdentifiers,
  extractIdentifier,
  identifierFieldsOf,
  idsForAction,
  intentToScope,
  isActionDisabled,
  isLinkTrigger,
  isModClick,
  isPlainLeftClick,
  pkForLevel,
  QUERY_TARGET_UNSUPPORTED_REASON,
  queryTargetGate,
  rowActionGate,
  rowsLabel,
  substitute,
  triggerBindings,
} from "./actions/intent-scope";
export type { RowActionsPolicy } from "./actions/row-actions-config";
export { compileRowActionsConfig, localActionOf } from "./actions/row-actions-config";
// Internal: shared by the action menus of the renderers.
export { createMenuItemGestures, type MenuItemGesturesOptions } from "./actions/menu-item-gestures";

// ── State types ────────────────────────────────────────────
export type {
  ConfigTab,
  QueryOptions,
  TableStateData,
  TableStateMethods,
} from "./state/table-state-types";

// ── Window-mode helpers ────────────────────────────────────
export { DEFAULT_ROW_HEIGHT_PX } from "./state/tokens";
// Internal: shared by the renderers that render only the rows in view.
export type { VirtualRowItem, VirtualRows, VirtualRowsOptions } from "./state/virtual-rows";
export { planVirtualRows } from "./state/virtual-rows";
export type { PageAlignedBlock } from "./state/window/page-aligned-blocks";
export {
  blockStartFor,
  clampTopIndex,
  pageAlignedBlocksFor,
} from "./state/window/page-aligned-blocks";
export type { MergeResult } from "./state/window/results-merge";
export { walkForwardAbsorb, walkBackwardAbsorb } from "./state/window/results-merge";
export type { FetchPlan, FetchPlanMode, PlanFetchArgs } from "./state/window/plan-fetch";
export { planFetch } from "./state/window/plan-fetch";

// ── Column widths ──────────────────────────────────────────
export type { ColumnWidthEntry, ColumnWidthsMap } from "./columns/column-widths";
export {
  MAX_DEFAULT_COLUMN_WIDTH_EM,
  computeDefaultColumnWidth,
  reconcileColumnWidthDefaults,
} from "./columns/column-widths";

// Internal: shared with `@atscript/vue-table`, which exports it.
export { getColumnWidth } from "./columns/column-width";

// ── Utils ──────────────────────────────────────────────────
export { debounce } from "./utils/debounce";
export { arraysEqual, sameColumnSet, setsEqual, sortersEqual } from "./utils/equality";
// Internal: shared with `@atscript/vue-table`.
export { errorMessage } from "./utils/error-message";
export { tabOfKey } from "./utils/tab-of-key";
export { textAround } from "./utils/text-around";
export { weekStartOf } from "./utils/week-start";
export type { ColumnReorderPosition } from "./utils/reorder-column-names";
export { reorderColumnNames } from "./utils/reorder-column-names";

// ── Cell text ──────────────────────────────
export type { CellTextOptions, CellTexts } from "./cells/cell-text";
export {
  cellCodes,
  cellMainUnit,
  cellDate,
  createCellTexts,
  formatCellItems,
  formatCellText,
  getCellValue,
} from "./cells/cell-text";
// The same text from the type alone: a mail, a list of changes, a PDF
export { formatFieldValue } from "./cells/field-value";
// Some fields of one record as names and texts
export { factFields, markedFacts, recordFacts, type Fact } from "./cells/facts";

// ── Export (CSV writer + paging iterator) ──────────────────
export type { CsvOptions, ExportScalar } from "./export/csv";
export { csvCell, toCsv } from "./export/csv";
export type {
  CollectExportRowsOptions,
  ExportPage,
  ExportPageFetcher,
} from "./export/export-paging";
export {
  DEFAULT_EXPORT_CONCURRENCY,
  DEFAULT_EXPORT_PAGE_SIZE,
  ExportAbortError,
  collectExportRows,
  withStableOrder,
} from "./export/export-paging";
export { resolveExportValue } from "./export/export-value";
/** @internal Shared with `@atscript/ui-core`. */
export { exportReader, momentText } from "./export/export-value";
export type { ExportValue, ExportValues } from "./export/export-values";
/** @internal Shared with `@atscript/ui-core`. */
export { exportParts, exportValuesOf, withRefs } from "./export/export-values";
// Types alone: the writer and `typedSheet` are entries of their own, `@atscript/ui-table/xlsx` and
// `@atscript/ui-table/typed-sheet`, so that no table loads them before its first export to Excel.
export type { XlsxCell, XlsxFormat, XlsxValue } from "./export/xlsx";

// ── Client-owned (display-only) columns ────────────────────
export type { DisplayColumnDef } from "./columns/display-columns";
export { mergeDisplayColumns } from "./columns/display-columns";

// ── Local (in-memory) row sorting ──────────────────────────
export { cellAsString, sortRowsLocally } from "./utils/sort-rows";

// ── Dev-mode gate (from `@atscript/ui`) ─────────────────────
export { DEV } from "@atscript/ui";
