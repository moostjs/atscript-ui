// ── Types ───────────────────────────────────────────────────
export type {
  ApplyUrlQueryOptions,
  DroppedFieldsReport,
  AsChartDrawingProps,
  TAsTableControls,
  TAsCellTypeComponents,
  ReactiveTableState,
  ColumnMenuConfig,
  ConfigTab,
  NavKeyOptions,
  TableNavBridge,
  MainActionRequest,
  AsTableErrorKind,
  QueryErrorKind,
  TVueTableActionInfo,
  RowHookContext,
  RowSelectableHook,
  RowClassHook,
  RowAttrsHook,
  RowSelectableVerdict,
  RowStatusHook,
  CellStatusMap,
  OpenQuickViewOptions,
  QuickViewContent,
  QuickViewEntry,
  QuickViewLink,
  QuickViewMap,
  QuickViewSettings,
  UiStatus,
  UiStatusAnswer,
  UiStatusInfo,
  SelectAllState,
  SelectOn,
  TableActionsState,
  ActionTriggerOpts,
  ActionSelectionTarget,
  ActionFormRequest,
  ActionFormState,
  ConfirmScope,
  ActionResult,
  InvokeOpts,
  RowDeleteOpt,
  LocalRowAction,
  ResolvedRowActions,
  RowActionsConfig,
  ActionQueryTarget,
  QuerySelection,
  TableSelection,
  SelectionResetEvent,
  RowActionsColumnPlacement,
  EnterAction,
  PresetConfig as AsPresetConfig,
  TableValuePickers,
  CellBindings,
} from "./types";
export { ROW_ACTIONS_PATH, ROW_ACTIONS_TYPE } from "./types";

// ── Composables ─────────────────────────────────────────────
export { useTable, clearTableCache, type UseTableOptions } from "./composables/use-table";
export {
  setDefaultClientFactory,
  getDefaultClientFactory,
  resetDefaultClientFactory,
  type ClientFactory,
  type TypedClientFactory,
} from "@atscript/ui";
export {
  provideTableContext,
  useTableContext,
  useTableContextOptional,
  createTableState,
  createStaticTableState,
  type TableContext,
  type TableSource,
  type BuildQueryOptions,
  type CreateTableStateOptions,
  type CreateStaticTableStateOptions,
  type QueryFn,
  type TableModelRefs,
  type TableStateInternals,
} from "./composables/use-table-state";
export {
  useTableExport,
  downloadExport,
  ExportError,
  type ExcelExport,
  type ExportCellFormatter,
  type ExportErrorCode,
  type ExportProgress,
  type ExportResult,
  type ExportResultBase,
  type ExportRowsOptions,
  type ExportSettings,
  type UseTableExportReturn,
} from "./composables/use-table-export";
export {
  useAsExportButton,
  type UseAsExportButtonOptions,
  type UseAsExportButtonReturn,
} from "./composables/use-as-export-button";
export {
  useAsExportDialog,
  type UseAsExportDialogOptions,
  type UseAsExportDialogReturn,
} from "./composables/use-as-export-dialog";
export type {
  ExportButtonOptions,
  ExportButtonRun,
  ExportDialogChange,
  ExportDialogColumn,
  ExportOption,
  ExportPreviewCell,
  ExportPreviewSheet,
  ExportWay,
} from "@atscript/ui-core/table";
export { useTableSelection, type SelectionPersistence } from "./composables/use-table-selection";
export { useTableRenderer, type UseTableRendererOptions } from "./composables/use-table-renderer";
export { useTableNavBridge } from "./composables/use-table-nav-bridge";
// The quick view of a record that a cell names, for a window or a cell of your own
export {
  useAsQuickView,
  useAsQuickViewName,
  useAsQuickViewWindow,
  type UseAsQuickViewNameReturn,
  type UseAsQuickViewReturn,
} from "./composables/use-as-quick-view";
export { useAsFacts } from "./composables/use-as-facts";
// Totals over the rows of the table and its groups, for a number, a chart or a table of your own
export { useTableTotals, type UseTableTotalsReturn } from "./composables/use-table-totals";
export { useTableGroups, type UseTableGroupsReturn } from "./composables/use-table-groups";
export {
  useAsGroupingBar,
  useAsGroupingConfig,
  type AsGroupingLists,
  type GroupingRowProps,
  type TotalFnProps,
} from "./composables/use-as-grouping";
export { useAsFullNames } from "./composables/use-as-full-names";
export {
  useAsGroupRowsTable,
  type GroupRowsTableProps,
} from "./composables/use-as-group-rows-table";
// A chart: what it shows, the pointer and the keys on it, the point its head names, its names below,
// and the shapes of a line, a trend and a ring
export { useTableChart, type UseTableChartReturn } from "./composables/use-table-chart";
export {
  useAsChartList,
  type UseAsChartListOptions,
  type UseAsChartListReturn,
} from "./composables/use-as-chart-list";
export { useAsChartShown } from "./composables/use-as-chart-shown";
// Without a network
export { useNetworkStatus, type NetworkStatus } from "./composables/use-network-status";
export { type OfflineRetry } from "@atscript/ui-core/table";
export { useTableOfflineNote } from "./composables/use-table-offline-note";
// Key figures: the numbers, what they are compared with, and the month below the pointer
export { useTableKpis, type UseTableKpisReturn } from "./composables/use-table-kpis";
export { chartNames, kpiPointAt } from "@atscript/ui-core/table";
export { chartLine, chartSlices, chartTrend } from "@atscript/ui-table";
export type {
  ChartLine,
  ChartNode,
  ChartShapePoint,
  ChartSlice,
  ChartTrendLine,
} from "@atscript/ui-table";
export type {
  ChartName,
  ChartByChoice,
  ChartChoice,
  ChartPoint,
  ChartRef,
  ChartShown,
  ChartTick,
  ChartTotalChoice,
  ChartTrend,
  ChartType,
  ChartWhole,
  AddableField,
  FailedGroupsRow,
  FnChoice,
  GroupingList,
  GroupingListRow,
  GroupingSortPart,
  GroupLink,
  GroupRow,
  GroupRowsPage,
  GroupRowsSetting,
  GroupRowsTarget,
  LinkClick,
  LinkOfGroup,
  Kpi,
  KpiChange,
  KpiJudged,
  KpiLine,
  KpiLinePoint,
  KpiPeriod,
  KpiRef,
  KpiSwitch,
  KpiTargetFor,
  KpiTile,
  KpiWhyNot,
  LevelList,
  LevelRow,
  MoreGroupsRow,
  PeriodChoice,
  TableGroupsOptions,
  TableChartOptions,
  AllRowsRow,
  RowFact,
  SingleRow,
  SingleRowsOptions,
  TableGroupsOrSingleRow,
  TableGroupsRow,
  TableKpisOptions,
  TableTotalsOptions,
  TotalCell,
  SearchNote,
  SortChoice,
  TotalHeader,
  TotalInfo,
  TotalLine,
  TotalList,
  TotalNumber,
  TotalRow,
  TotalsRow,
} from "@atscript/ui-core/table";
export type {
  ColumnReorderPosition,
  GroupingField,
  GroupingSort,
  GroupingTotal,
  GroupStep,
  PeriodCompare,
  TableGrouping,
  TableGroupingInput,
  ChartPick,
  TableCharts,
  TotalEntry,
  TotalSortIssue,
} from "@atscript/ui-table";
export type { ColumnDef, PeriodUnit, TotalFn } from "@atscript/ui";
export { useTableFilter, type TableFilterModel } from "./composables/use-table-filter";
export {
  useAsFilterField,
  type FilterChip,
  type FilterPasteResult,
  type UseAsFilterFieldReturn,
} from "./composables/use-as-filter-field";
// The words of filter chips; `draft` ones read only known texts
export { useConditionFormat } from "./composables/use-condition-format";
export { useFilterSummary } from "./composables/use-filter-summary";
export { type FilterSummary, type FilterSummaryItem } from "@atscript/ui-core/table";
// The picker table over a binding's dictionary, for a custom filter or picker
export {
  useValueHelpTable,
  type UseValueHelpTableOptions,
} from "./composables/use-value-help-table";
// A distinct-values dropdown's search, latest wins
export { useDistinctPicker } from "./composables/use-value-pickers";
export { useTableSearch } from "./composables/use-table-search";
export { useTableActions } from "./composables/use-table-actions";
export {
  useTableUrlQuery,
  type TableUrlQueryRoute,
  type TableUrlQueryRouter,
  type UseTableUrlQueryOptions,
} from "./composables/use-table-url-query";
export type {
  CsvOptions,
  DisplayColumnDef,
  ExportScalar,
  Fact,
  QueryOptions,
  SelectionQuery,
  UnsupportedFilter,
  UnsupportedFilterReason,
  UrlQueryStateLike,
  UrlQuerySync,
} from "@atscript/ui-table";
export { ExportAbortError } from "@atscript/ui-table";

// ── Presets / app prefs (public dev API) ────────────────────
export { AS_PRESETS_APP, injectPresetsApp } from "./composables/as-presets-app";
export {
  useAppPrefs,
  type UseAppPrefsOptions,
  type UseAppPrefsReturn,
} from "./composables/use-app-prefs";
export {
  usePresets,
  type UsePresetsOptions,
  type UsePresetsReturn,
  type ActivePresetView,
} from "./composables/use-presets";
export {
  browserPresets,
  moveBrowserPresets,
  type BrowserPresetsOptions,
  type MoveBrowserPresetsOptions,
  type MovedPresets,
} from "@atscript/ui-core/table";
export {
  useLocalDraft,
  type UseLocalDraftOptions,
  type UseLocalDraftReturn,
  type StorageLike,
} from "./composables/use-local-draft";

// Re-export the framework-agnostic types for ergonomic single-import devs
export type {
  AppConfData,
  AsPresetEntryRow,
  PresetAspect,
  PresetCapabilities,
  PresetData,
  PresetEntry,
  PresetScope,
  PresetSnapshot,
  PresetSnapshotWire,
  PresetStore,
  SystemPreset,
  SystemPresetInput,
  ExportValue,
  ExportValues,
  UserConfData,
  XlsxCell,
  XlsxFormat,
  XlsxValue,
} from "@atscript/ui-table";
export {
  PRESET_ASPECTS,
  STANDARD_PRESET_ID,
  SYSTEM_PRESET_PREFIX,
  isSystemPresetId,
  resolveSystemPresets,
} from "@atscript/ui-table";

// ── Component resolution ────────────────────────────────────
export { useTableComponent } from "./composables/use-table-component";
// Which component renders a column's cells — the order of `<AsTable>`
export { resolveCellComponent } from "./composables/use-cell-components";

// ── Public components (Tier 1 — user-tagged) ────────────────
export { default as AsTableRoot } from "./components/as-table-root.vue";
export { default as AsTable } from "./components/as-table.vue";
export { default as AsWindowTable } from "./components/as-window-table.vue";
export { default as AsAnalyticalTable } from "./components/as-analytical-table.vue";
export { default as AsKpis } from "./components/as-kpis.vue";
export { default as AsChart } from "./components/as-chart.vue";
export { default as AsTableActions } from "./components/as-table-actions.vue";
export { default as AsExportButton } from "./components/as-export-button.vue";
export { default as AsFilters } from "./components/as-filters.vue";
export { default as AsPresetPicker } from "./components/as-preset-picker.vue";
export { default as AsQuickView } from "./components/as-quick-view.vue";
export { default as AsFacts } from "./components/as-facts.vue";
export { default as AsStatusBadge } from "./components/as-status-badge.vue";

// ── Default implementations (Tier 2 — swap targets) ─────────
export { createDefaultControls } from "./composables/create-default-controls";
export { createDefaultCellTypes } from "./composables/create-default-cell-types";
export {
  AsCellArray,
  AsCellDate,
  AsCellJson,
  AsCellNumber,
  AsCellUnion,
  AsChartBars,
  AsChartColumns,
  AsChartLine,
  AsChartPie,
  AsColumnMenu,
  AsConfigDialog,
  AsConfirmDialog,
  AsFilterDialog,
  AsFilterField,
  AsFilterInput,
  AsGroupRowsDialog,
  AsPresetDialog,
  AsRefPicker,
  AsResidualFilter,
  AsRowActions,
  AsTableCellValue,
  AsTableHeaderCell,
  AsValueHelpDialog,
} from "./components/defaults";

// ── Cell-renderer locale source (provide/inject) ────────────
export { provideCellLocale, useCellLocale, type CellLocale } from "./composables/use-cell-locale";
// The stock cells' text, for a custom cell
export { useCellText } from "./composables/use-cell-text";

// ── Utilities ───────────────────────────────────────────────
export {
  actionIdentifiers,
  applyRowsGate,
  extractIdentifier,
  formatCellText,
  getCellValue,
  getColumnWidth,
  identifierFieldsOf,
  QUERY_TARGET_UNSUPPORTED_REASON,
  queryTargetGate,
  type ActionBuckets,
  type CellTextOptions,
} from "@atscript/ui-table";
export { resolveRowActions } from "@atscript/ui-core/table";
