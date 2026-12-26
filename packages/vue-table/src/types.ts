import type { ChartPoint, ChartShown, ChartType } from "@atscript/ui-core/table";
import type { Component } from "vue";
import type { UseTableChartReturn } from "./composables/use-table-chart";

export type {
  ActionFormRequest,
  ActionFormState,
  ActionQueryTarget,
  ActionResult,
  ActionSelectionTarget,
  ActionTriggerOpts,
  ApplyUrlQueryOptions,
  AsTableErrorKind,
  CellBindings,
  CellStatusMap,
  ColumnMenuConfig,
  ConfirmOptions,
  ConfirmRequest,
  DroppedFieldsReport,
  EnterAction,
  InvokeOpts,
  MainActionRequest,
  NavKeyOptions,
  PresetConfig,
  PresetSurface,
  QueryErrorKind,
  QuerySelection,
  OpenQuickViewOptions,
  QuickViewContent,
  QuickViewEntry,
  QuickViewLink,
  QuickViewMap,
  QuickViewSettings,
  ReactiveTableState,
  ResolvedRowActions,
  RowActionsColumnPlacement,
  RowAttrsHook,
  RowClassHook,
  RowDeleteOpt,
  RowHookContext,
  RowSelectableHook,
  RowSelectableVerdict,
  RowStatusHook,
  SelectAllState,
  SelectOn,
  SelectionResetEvent,
  TableActionsState,
  TableNavBridge,
  TableSelection,
  TableValuePickers,
  UiStatus,
  UiStatusAnswer,
  UiStatusInfo,
} from "@atscript/ui-core/table";
export { ROW_ACTIONS_PATH, ROW_ACTIONS_TYPE } from "@atscript/ui-core/table";
export type {
  ConfigTab,
  ConfirmScope,
  LocalRowAction,
  RowActionsConfig,
  TTableActionInfo as TVueTableActionInfo,
} from "@atscript/ui-table";
export { REMOVE_PROCESSOR } from "@atscript/ui-table";

/**
 * Skin-slot override map for table chrome (header cells, column menu, filter
 * dialog, etc.). Unstyled defaults ship out of the box; users replace any
 * piece by passing a partial map via `<AsTableRoot :controls="...">`. `null`
 * for a dialog leaves it out: for a table that never opens it, or an app that
 * shows its own elsewhere.
 *
 * For per-cell rendering, use `types` (cell-type dispatch) and `components`
 * (named overrides via `@ui.table.component "name"`) instead — this map
 * intentionally holds only the chrome, not the cell renderer.
 */
export interface TAsTableControls {
  // Cells & headers
  headerCell?: Component;
  columnMenu?: Component;
  /** Per-row actions cell — single button (1 action) or `…` dropdown (≥2 actions). */
  rowActions?: Component;

  // Filters
  filterInput?: Component;
  filterDialog?: Component | null;
  filterField?: Component;
  filterValueHelp?: Component;
  /**
   * One residual filter condition's chip in `<AsFilters>` — receives
   * `expr` and `index`. Default `AsResidualFilter`.
   */
  residualFilter?: Component;

  // Config
  configDialog?: Component | null;
  fieldsSelector?: Component;
  sortersConfig?: Component;
  /** The tab "Groups" of the settings, on a table with a `grouping`. */
  groupingConfig?: Component;

  /**
   * Prompt dialog rendered in response to `state.prompt()`. Replaces
   * `window.confirm()` for action prompts; the confirm button picks up the
   * caller's `scope` so destructive ops show in the error scope, etc.
   */
  confirmDialog?: Component | null;

  /**
   * Dialog rendered for actions that declare an `@InputForm` schema. The
   * table loads the form (`state.actionForm`); the dialog renders it and
   * answers with `state.acceptActionForm(input)` / `dismissActionForm()`.
   */
  actionFormDialog?: Component | null;

  /**
   * The rows of a group of `<AsAnalyticalTable>`. `null` leaves it out: a group then only emits
   * `open-rows`. Default `AsGroupRowsDialog`.
   */
  groupRowsDialog?: Component | null;

  /**
   * The settings before an export of `<AsExportButton>`. Gets `exporter`, what
   * `useAsExportButton()` gives, and `v-model:choice`. `null`: the button exports at once. Default
   * `AsExportDialog`.
   */
  exportDialog?: Component | null;

  /**
   * The window of the quick view (`quick-view` of the table): one of yours takes what it shows from
   * `useAsQuickView()`. `null` leaves it out. Default `AsQuickView`.
   */
  quickView?: Component | null;

  /**
   * The drawing of every `<AsChart>`, with the props {@link AsChartDrawingProps}. Default:
   * `AsChartBars`, `AsChartColumns`, `AsChartLine` or `AsChartPie`, by the type of the chart.
   */
  chart?: Component;

  /** Tier-2 management dialog (rename / delete / public-toggle / favorite / default). */
  presetDialog?: Component | null;
}

/** What the drawing of an `<AsChart>` gets, in `controls.chart` and in the default slot. */
export interface AsChartDrawingProps {
  chart: UseTableChartReturn;
  type: ChartType;
  /** The id of the title, the name of the drawing for screen readers. */
  labelledby: string;
  /** The id of the text about the trend, to describe the drawing with. Missing without a trend. */
  trendId?: string;
  /** The point that the head names. */
  shown: ChartPoint | null;
  /** Lets the head name a point; `null`: none. */
  show: ChartShown["show"];
}

/**
 * Cell-type → component dispatch map. Mirrors vue-form's `TAsTypeComponents`:
 * a typed map keyed by built-in cell types, with `Record<string, Component>`
 * to permit user-defined types.
 *
 * Use {@link createDefaultCellTypes} to get a pre-built map seeded with the
 * default `AsTableCellValue` for every built-in type.
 */
export type TAsCellTypeComponents = {
  text: Component;
  number: Component;
  boolean: Component;
  date: Component;
  /** Date + time-of-day. Defaulted to `<AsCellDate>`. */
  datetime?: Component;
  /** Relative time (`"3 hours ago"`). Defaulted to `<AsCellDate>`. */
  relative?: Component;
  array: Component;
  object: Component;
  enum: Component;
  ref: Component;
  /** Synthesised row-actions pseudo-column (`:rowActionsColumn` opt-in). */
  __actions?: Component;
} & Record<string, Component>;
