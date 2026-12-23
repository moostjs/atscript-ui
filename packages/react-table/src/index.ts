// Components
export { AsTableRoot, type AsTableRootProps } from "./components/as-table-root";
export { AsTable, type AsTableProps, type AsTableRenderProps } from "./components/as-table";
export { AsWindowTable, type AsWindowTableProps } from "./components/as-window-table";
export { AsFilters, type AsFiltersProps } from "./components/as-filters";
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
  downloadExport,
  resolveRowActions,
  ROW_ACTIONS_PATH,
  ROW_ACTIONS_TYPE,
  type ExportCellFormatter,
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
