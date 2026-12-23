// The public hooks, all of them: `index.ts` exports this file, and our components import from
// nowhere else, so an app's own can do what they do.

// The table
export {
  useTable,
  useTableState,
  type PresetConfig,
  type TableModelProps,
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

// Its rows, header and columns
export {
  useAsColumnStyles,
  useAsHeaderLabel,
  useAsSelectAll,
  useAsSelectionBanner,
  useAsTable,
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
  type AsTableLayout,
  type UseAsSelectAllReturn,
  type UseAsSelectionBannerReturn,
  type UseAsTableHeaderReturn,
  type UseAsTableOptions,
  type UseAsTableRowsReturn,
  type UseAsTableStatusReturn,
} from "./use-as-grid";
export {
  useAsWindowScrollbar,
  useAsWindowTable,
  type AsWindowGrid,
  type UseAsWindowScrollbarReturn,
  type UseAsWindowTableOptions,
} from "./use-as-window-table";
export {
  useAsCellComponents,
  useAsControls,
  useAsRowCells,
  useAsTableMaps,
  type AsCellView,
  type AsControlsOf,
} from "./use-as-cells";
export { useAsColumnMenu, type UseAsColumnMenuOptions } from "./use-as-column-menu";
export { useStableMap } from "./use-stable-map";
export { createDefaultCellTypes } from "./create-default-cell-types";

// Search, export, the keyboard, single filters
export {
  useCellItems,
  useCellText,
  useConditionFormat,
  useDistinctPicker,
  useTableActions,
  useTableExport,
  useTableFilter,
  useTableNavBridge,
  useTableRenderer,
  useTableSearch,
  type TableFilterDraft,
  type TableNavBridge,
  type UseTableRendererProps,
  type UseTableSearchReturn,
} from "./use-table-tools";

// Actions
export {
  actionTriggerProps,
  useAsActionItem,
  useAsRowActions,
  useAsTableActions,
  type AsActionTriggers,
  type UseAsActionItemOptions,
  type UseAsActionItemReturn,
  type UseAsRowActionsOptions,
  type UseAsRowActionsReturn,
  type UseAsTableActionsOptions,
  type UseAsTableActionsReturn,
} from "./use-as-actions";

// Filters
export {
  useAsDragScroll,
  useAsFilterBar,
  useAsFilterDialog,
  useAsFilterField,
  useAsFilterInput,
  useAsResidualFilter,
  useAsTemporalValue,
  type AsConditionKeys,
  type UseAsFilterBarOptions,
  type UseAsFilterBarReturn,
  type UseAsFilterInputOptions,
  type UseAsTemporalValueReturn,
} from "./use-as-filters";
export {
  useAsFilterValues,
  useAsValueHelpToolbar,
  useAsValuePicker,
  useValueHelpTable,
  type UseAsFilterValuesOptions,
  type UseValueHelpTableOptions,
} from "./use-as-value-help";

// Dialogs
export {
  CONFIG_TABS,
  goToTab,
  useAsActionForm,
  useAsChipRow,
  useAsConfigDialog,
  useAsConfirm,
  useAsOrderableList,
  useAsSorterList,
  type AsSorterEntry,
  type UseAsActionFormReturn,
  type UseAsConfirmReturn,
  type UseAsOrderableListOptions,
  type UseAsSorterListOptions,
  type UseAsSorterListReturn,
} from "./use-as-dialogs";

// Presets and preferences
export {
  useAppPrefs,
  usePresets,
  type ActivePresetView,
  type UseAppPrefsOptions,
  type UsePresetsOptions,
} from "./use-presets";
export { useAsPresetManager, useAsPresetPicker } from "./use-as-presets";
export { AsPresetsAppProvider, type AsPresetsAppProviderProps } from "./presets-app";

// The address
export {
  useTableUrlQuery,
  type TableUrlQueryAdapter,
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

export { asCoreEvent, type AsTableEvent } from "../events";
export type { FunctionsOf, Plain, PlainModels, UnitView } from "./plain";
