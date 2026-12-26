// Components
export { AsTableRoot, type AsTableRootProps } from "./components/as-table-root";
export { AsTable, type AsTableProps, type AsTableRenderProps } from "./components/as-table";
export type { AsTableEmptyState, AsTableErrorState } from "./components/internal/table-parts";
export { AsWindowTable, type AsWindowTableProps } from "./components/as-window-table";
export { AsAnalyticalTable, type AsAnalyticalTableProps } from "./components/as-analytical-table";
export type {
  AsGroupRowsState,
  AsGroupState,
  AsGroupTotalState,
} from "./components/internal/analytical-parts";
export { AsNumbers, type AsNumbersProps } from "./components/as-numbers";
export { AsChart, type AsChartHeadState, type AsChartProps } from "./components/as-chart";
export {
  AsFilters,
  type AsFiltersOverflowState,
  type AsFiltersProps,
  type AsFiltersTriggerState,
} from "./components/as-filters";
export { AsExportButton, type AsExportButtonProps } from "./components/as-export-button";
export { AsTableActions, type AsTableActionsProps } from "./components/as-table-actions";
export { AsPresetPicker } from "./components/as-preset-picker";

// The parts to replace by `controls` and `types`
export * from "./components/defaults";
export { defineCells } from "./components/types";
export type * from "./components/types";

// The hooks
export * from "./hooks";

// What an app's own cells, actions and exports use
export {
  chartNames,
  downloadExport,
  ExportError,
  ROW_ACTIONS_PATH,
  ROW_ACTIONS_TYPE,
  type ChartName,
  type ExcelExport,
  type ExportCellFormatter,
  type ExportErrorCode,
  type ExportProgress,
  type ExportResult,
  type ExportRowsOptions,
} from "@atscript/ui-core/table";
export {
  resetDefaultClientFactory,
  setDefaultClientFactory,
  type ClientFactory,
} from "@atscript/ui";
export {
  actionIdentifiers,
  applyRowsGate,
  ExportAbortError,
  extractIdentifier,
  formatCellText,
  getCellValue,
  getColumnWidth,
  identifierFieldsOf,
  isSystemPresetId,
  PRESET_ASPECTS,
  QUERY_TARGET_UNSUPPORTED_REASON,
  queryTargetGate,
  resolveSystemPresets,
  STANDARD_PRESET_ID,
  SYSTEM_PRESET_PREFIX,
  type ActionBuckets,
  type CellTextOptions,
  type ConfigTab,
  type CsvOptions,
  type PresetAspect,
  type PresetSnapshot,
  type QueryOptions,
  type SystemPreset,
  type SystemPresetInput,
} from "@atscript/ui-table";

// The types the props, the hooks and the state of a table use
export type {
  ActionFormRequest,
  ActionMenuItem,
  ActionQueryTarget,
  ActionResult,
  ActionSelectionTarget,
  ActionsLevel,
  ApplyUrlQueryOptions,
  ChartPoint,
  ChartRef,
  ChartTick,
  ChartType,
  ColumnMenuConfig,
  ConfigSummary,
  ConfirmOptions,
  ConfirmRequest,
  DroppedFieldsReport,
  EnterAction,
  ExportResultBase,
  FailedGroupsRow,
  FilterChip,
  FilterDialogChip,
  FilterDialogTab,
  GroupingChip,
  GroupRow,
  LevelItem,
  MoreGroupsRow,
  NavKeyOptions,
  OrderableItem,
  PeriodChoice,
  PresetManagerRow,
  PresetManagerSection,
  PresetPickerItem,
  PresetPickerSection,
  PresetRowKind,
  QueryFn,
  QuerySelection,
  ResolvedToolbar,
  RowActionsView,
  RowDeleteOpt,
  RowHookContext,
  RowSelectableHook,
  RowSelectableVerdict,
  SelectAllState,
  SelectionResetEvent,
  TableChartOptions,
  TableGroupsRow,
  TableSelection,
  TotalCell,
  TotalChoice,
  TotalHeader,
  TotalInfo,
  TotalItem,
  TotalLine,
  TotalNumber,
  TotalsRow,
} from "@atscript/ui-core/table";
export type {
  ActionGate,
  ActionVerdict,
  AppConfData,
  AsPresetEntryData,
  AsPresetEntryRow,
  ColumnFilterType,
  ColumnReorderPosition,
  ColumnWidthEntry,
  ColumnWidthsMap,
  DisplayColumnDef,
  DroppedGrouping,
  ExportScalar,
  FieldFilters,
  FilterCondition,
  FilterConditionType,
  GroupingField,
  GroupingSort,
  GroupingTotal,
  GroupStep,
  LocalRowAction,
  PresetCapabilities,
  PresetColumnWidthEntry,
  PresetData,
  PresetFilterOpEntry,
  PresetGrouping,
  PresetSnapshotWire,
  PresetSorterEntry,
  RowActionsConfig,
  SelectionMode,
  SelectionQuery,
  TableGrouping,
  TableGroupingInput,
  TemporalShortcut,
  TotalEntry,
  TotalSortIssue,
  TTableActionInfo,
  UnsupportedFilter,
  UnsupportedFilterReason,
  UrlQuerySync,
  UserConfData,
  XlsxCell,
  XlsxFormat,
  XlsxValue,
} from "@atscript/ui-table";
export type {
  ColumnDef,
  PaginationControl,
  PeriodUnit,
  RelationInfo,
  SearchIndexInfo,
  SortControl,
  TableActionsModel,
  TableDef,
  TableTotalsSupport,
  TotalFn,
  ValuePickerMode,
} from "@atscript/ui";
