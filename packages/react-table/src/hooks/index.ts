// The public hooks, all of them: `index.ts` exports this file, and our components import from
// nowhere else, so an app's own can do what they do.

// The table
export {
  useTable,
  useTableState,
  type AsPresetConfig,
  type AsPresetOptions,
  type AsTableModelProps,
  type UseTableOptions,
} from "./use-table";
export { useTableContext } from "./context";
export type {
  AsActionInvokeOptions,
  AsActionTriggerOptions,
  AsRow,
  AsRowsPage,
  AsTableActionsHandle,
  AsTableActionsState,
  AsTableErrorKind,
  AsTableHandle,
  AsTableModels,
  AsTablePresetHandle,
  AsTablePresetState,
  AsTableState,
} from "./table-types";

// The place of its presets, without an endpoint
export {
  browserPresets,
  moveBrowserPresets,
  type BrowserPresetsOptions,
  type MoveBrowserPresetsOptions,
  type MovedPresets,
} from "./browser-presets";

// Its rows, header and columns
export {
  useAsColumnStyles,
  useAsHeaderLabel,
  useAsSelectAll,
  useAsSelectionBanner,
  useAsTableGrid,
  useAsTableHeader,
  useAsTableLayout,
  useAsTableProps,
  useAsTableRows,
  useAsTableStatus,
  type AsColumnHandlers,
  type AsGrid,
  type AsGridOptions,
  type AsHeaderCellView,
  type AsMeasuredProps,
  type AsRowAttributes,
  type AsRowView,
  type UseAsTableLayoutReturn,
  type UseAsSelectAllReturn,
  type UseAsSelectionBannerReturn,
  type UseAsTableHeaderReturn,
  type UseAsTableGridOptions,
  type UseAsTableRowsReturn,
  type UseAsTableStatusReturn,
} from "./use-as-grid";
export {
  useAsWindowScrollbar,
  useAsWindowTableGrid,
  type AsWindowGrid,
  type UseAsWindowScrollbarOptions,
  type UseAsWindowScrollbarReturn,
  type UseAsWindowTableGridOptions,
} from "./use-as-window-table";
export {
  useAsCellComponents,
  useAsControls,
  useAsRowCells,
  useAsTableMaps,
  type AsCellView,
  type AsControlsOf,
  type UseAsCellComponentsReturn,
} from "./use-as-cells";
export {
  useAsColumnMenu,
  type UseAsColumnMenuOptions,
  type UseAsColumnMenuReturn,
} from "./use-as-column-menu";
export { createDefaultCellTypes } from "./create-default-cell-types";

// Search, export, the keyboard, single filters
export {
  useCellItems,
  useCellStatus,
  useCellText,
  useConditionFormat,
  useDistinctPicker,
  useTableActions,
  useTableExport,
  useTableFilter,
  useTableNavBridge,
  useTableRenderer,
  useTableSearch,
  type UseConditionFormatOptions,
  type UseConditionFormatReturn,
  type UseDistinctPickerOptions,
  type UseDistinctPickerReturn,
  type UseTableActionsReturn,
  type UseTableExportReturn,
  type UseTableFilterReturn,
  type UseTableNavBridgeOptions,
  type UseTableNavBridgeReturn,
  type UseTableRendererOptions,
  type UseTableSearchReturn,
} from "./use-table-tools";
export {
  useAsExportButton,
  type UseAsExportButtonOptions,
  type UseAsExportButtonReturn,
} from "./use-as-export-button";
export {
  useAsExportDialog,
  type UseAsExportDialogOptions,
  type UseAsExportDialogReturn,
} from "./use-as-export-dialog";

// The quick view of a record that a cell names
export {
  useAsQuickView,
  useAsQuickViewName,
  useAsQuickViewWindow,
  type UseAsQuickViewNameReturn,
  type UseAsQuickViewReturn,
} from "./use-as-quick-view";
export { useAsFacts } from "./use-as-facts";

// Groups and totals
export {
  useAsGroupRowsTable,
  useAsGroupsStatus,
  useTableGroups,
  useTableTotals,
  type UseTableGroupsOptions,
  type UseTableGroupsReturn,
  type UseTableTotalsOptions,
  type UseTableTotalsReturn,
} from "./use-table-totals";
export { useAsFullNames } from "./use-as-full-names";
export {
  useAsGroupingBar,
  useAsGroupingConfig,
  type AsGroupingList,
  type AsGroupingLists,
  type AsGroupingSort,
  type AsLevelList,
  type AsTotalList,
  type UseAsGroupingConfigOptions,
} from "./use-as-grouping";

export {
  useAsChartList,
  useAsChartShown,
  useTableChart,
  type UseAsChartListOptions,
  type UseAsChartListReturn,
  type UseAsChartShownReturn,
  type UseTableChartReturn,
} from "./use-table-chart";
// Without a network
export { useNetworkStatus, type NetworkStatus } from "./use-network-status";
export { useTableOfflineNote } from "./use-table-offline-note";

export { kpiPointAt, useTableKpis, type UseTableKpisReturn } from "./use-table-kpis";

// Actions
export {
  actionTriggerProps,
  useAsActionItem,
  useAsRowActions,
  useAsActionsToolbar,
  type AsActionTriggers,
  type UseAsActionItemOptions,
  type UseAsActionItemReturn,
  type UseAsRowActionsOptions,
  type UseAsRowActionsReturn,
  type UseAsActionsToolbarOptions,
  type UseAsActionsToolbarReturn,
} from "./use-as-actions";

// Filters
export {
  useAsDragScroll,
  useAsFilterBar,
  useAsFilterDialog,
  useAsFilterField,
  useAsFilterFold,
  useAsFilterInput,
  useAsResidualFilter,
  useAsTemporalValue,
  useFilterSummary,
  type AsConditionKeys,
  type UseAsFilterBarOptions,
  type UseAsFilterBarReturn,
  type UseAsDragScrollReturn,
  type UseAsFilterDialogReturn,
  type UseAsFilterFieldReturn,
  type UseAsFilterFoldOptions,
  type UseAsFilterFoldReturn,
  type UseAsFilterInputOptions,
  type UseAsFilterInputReturn,
  type UseAsResidualFilterReturn,
  type UseAsTemporalValueReturn,
  type UseFilterSummaryReturn,
} from "./use-as-filters";
export {
  useAsFilterValues,
  useAsValueHelpToolbar,
  useAsValuePicker,
  useValueHelpTable,
  type UseAsFilterValuesOptions,
  type UseAsFilterValuesReturn,
  type UseAsValueHelpToolbarReturn,
  type UseAsValuePickerReturn,
  type UseValueHelpTableOptions,
} from "./use-as-value-help";

// Dialogs
export {
  CONFIG_TABS,
  goToTab,
  useAsActionForm,
  useAsChipRow,
  useAsConfigDialog,
  useAsConfigTabs,
  useAsConfirm,
  useAsNotLoaded,
  useAsOrderableList,
  useAsSorterList,
  type AsSorterEntry,
  type AsActionFormState,
  type UseAsActionFormReturn,
  type UseAsChipRowReturn,
  type UseAsConfigDialogReturn,
  type UseAsConfirmReturn,
  type UseAsOrderableListOptions,
  type UseAsOrderableListReturn,
  type UseAsSorterListOptions,
  type UseAsSorterListReturn,
} from "./use-as-dialogs";

// Presets and preferences
export {
  useAppPrefs,
  usePresets,
  type ActivePresetView,
  type PresetsOptions,
  type UseAppPrefsOptions,
  type UseAppPrefsReturn,
  type UsePresetsOptions,
  type UsePresetsReturn,
} from "./use-presets";
export {
  useAsPresetManager,
  useAsPresetPicker,
  type AsPresetSaveAs,
  type UseAsPresetManagerReturn,
  type UseAsPresetPickerReturn,
} from "./use-as-presets";
export { AsPresetsAppProvider, type AsPresetsAppProviderProps } from "./presets-app";

// The address
export {
  useTableUrlQuery,
  type AsTableUrlQueryAdapter,
  type UseTableUrlQueryOptions,
  type UseTableUrlQueryReturn,
} from "./use-table-url-query";

// The language and the time zone of cells
export {
  AsCellLocaleProvider,
  useCellLocale,
  type AsCellLocaleProviderProps,
  type UseCellLocaleReturn,
} from "./use-cell-locale";

export type { AsTableEvent } from "../events";
