import type { ComponentPropsWithoutRef, ComponentType, ReactElement, ReactNode } from "react";
import type { TAtscriptAnnotatedType, TAtscriptDataType } from "@atscript/typescript/utils";
import type { ColumnDef, FieldPathOf, FieldValueAt, SortControl } from "@atscript/ui";
import type { AsFieldComponents, AsTypeComponents } from "@atscript/react-form";
import type { OrUndefined } from "@atscript/react-form/internal";
import type {
  ColumnMenuConfig,
  GroupLink,
  GroupRow,
  RowActionsColumnPlacement,
  SelectAllState,
} from "@atscript/ui-core/table";
import type {
  ColumnFilterType,
  ColumnWidthEntry,
  FilterCondition,
  SelectionQuery,
  TableGrouping,
  TTableActionInfo,
} from "@atscript/ui-table";
import type { FilterExpr } from "@uniqu/core";
import type { AsRow } from "../hooks/table-types";
import type { UseAsExportButtonReturn } from "../hooks/use-as-export-button";
import type { UseAsExportDialogOptions } from "../hooks/use-as-export-dialog";
import type { AsQuickViewProps } from "./as-quick-view";
import type { UseAsChartShownReturn, UseTableChartReturn } from "../hooks/use-table-chart";

/** One cell, for a function of `cells`. */
export interface AsCellState<TRow = AsRow, TValue = unknown> {
  row: TRow;
  /** The row's value in this column. */
  value: TValue;
  column: ColumnDef;
}

/** What a header cell shows, for a function of `headers`. */
export interface AsHeaderState {
  column: ColumnDef;
}

/**
 * What goes into the cells of single columns, by column path: `cells={{ status: ({ value }) =>
 * <Badge>{value}</Badge> }}`. `defineCells` types them from the table's model. A function that is
 * another one at every render renders its cells each time the component around the table does:
 * define the object outside it, or in `useMemo`.
 */
export type AsCells = Readonly<Record<string, ((cell: AsCellState) => ReactNode) | undefined>>;

/** The same for header cells: what goes into the `<th>`, in place of label and menu. */
export type AsHeaders = Readonly<
  Record<string, ((header: AsHeaderState) => ReactNode) | undefined>
>;

/** `AsCells` for the rows of a model. */
export type AsCellsOf<T extends TAtscriptAnnotatedType> = {
  readonly [P in FieldPathOf<TAtscriptDataType<T>>]?: (
    cell: AsCellState<TAtscriptDataType<T>, FieldValueAt<TAtscriptDataType<T>, P>>,
  ) => ReactNode;
};

/** `cells` with rows and values typed from the table's model: `defineCells<typeof Product>({ … })`. */
export const defineCells = <T extends TAtscriptAnnotatedType>(cells: AsCellsOf<T>): AsCells =>
  cells as AsCells;

/** A cell component gets these. It renders the `<td>` itself and spreads `cellProps` on it. */
export interface AsCellComponentProps extends AsCellState {
  /** `role`, and what `@ui.table.classes`, `styles` and `attr` say. */
  cellProps: ComponentPropsWithoutRef<"td">;
}

export type AsCellComponent = ComponentType<AsCellComponentProps>;

/**
 * The cell components by cell type. `createDefaultCellTypes()` has ours; a type of your own
 * (`@ui.table.type`) is one more name.
 */
export type AsCellTypeComponents = Readonly<Record<string, AsCellComponent | undefined>>;

export interface AsTableHeaderCellProps {
  column: ColumnDef;
  /** How the table is sorted by it. */
  sort: "asc" | "desc" | null;
  filters: FilterCondition[] | undefined;
  /** Which entries its menu may have. */
  columnMenu: ColumnMenuConfig;
  width: ColumnWidthEntry | undefined;
  /** `null` takes the sorter away. */
  onSort: (direction: "asc" | "desc" | null) => void;
  onHide: () => void;
  onFilter: () => void;
  onFiltersOff: () => void;
  /** Makes it as wide as its content; none where columns cannot be resized. */
  onFitWidth?: (() => void) | undefined;
  onResetWidth: () => void;
}

/** What the button of a column's menu is rendered with. */
export interface AsColumnMenuState {
  isOpen: boolean;
  /** `false`: there is no entry, and the button opens nothing. */
  hasMenu: boolean;
}

export interface AsColumnMenuProps extends AsTableHeaderCellProps {
  /** The button that opens the menu, one element. */
  children: (state: AsColumnMenuState) => ReactElement;
}

export interface AsRowActionsProps extends OrUndefined<Partial<AsCellComponentProps>> {
  /** The row's identifier. Default: built from the row. */
  pk?: Record<string, unknown> | undefined;
  /** Exactly these actions, without the row's gate and the screen's `rowActions`. */
  actions?: TTableActionInfo[] | undefined;
}

export interface AsFilterFieldProps {
  column: ColumnDef;
}

export interface AsFilterInputProps {
  column: ColumnDef;
  condition: FilterCondition;
  /** What the column is filtered by: `text`, `number`, `date`, … */
  filterType: ColumnFilterType;
  onChange: (condition: FilterCondition) => void;
}

export interface AsFilterValueHelpProps {
  column: ColumnDef;
  /** The picked values, as conditions. */
  value: FilterCondition[];
  onChange: (picked: FilterCondition[]) => void;
}

export interface AsResidualFilterProps {
  expr: FilterExpr;
  /** Its place in the table's `residualFilters`. */
  index: number;
}

export interface AsFieldsSelectorProps {
  columns: ColumnDef[];
  value: string[];
  onChange: (paths: string[]) => void;
  renderLabel?: ((item: { label: string; value: string }) => ReactNode) | undefined;
  /** What the list is called for a screen reader. */
  label?: string | undefined;
}

export interface AsSortersConfigProps {
  columns: ColumnDef[];
  forceSorters?: SortControl[] | undefined;
  value: SortControl[];
  onChange: (sorters: SortControl[]) => void;
}

/** The tab "Groups and totals" of the settings gets these. */
export interface AsGroupingConfigProps {
  value: TableGrouping;
  onChange: (grouping: TableGrouping) => void;
}

/** The dialog with the single rows of a group gets these. */
export interface AsGroupRowsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: GroupRow;
  /** Which rows: for `useAsGroupRowsTable`. */
  filter: SelectionQuery;
  /** To the page of the app with these rows, when the table names one. */
  link?: GroupLink | undefined;
  /** Where the actions of a row stand; without it there is no column for them. */
  rowActionsColumn?: RowActionsColumnPlacement | undefined;
  /** It closed: gives the focus back to the group. */
  onCloseAutoFocus?: ((event: Event) => void) | undefined;
}

/** The dialog of `<AsExportButton>` gets these. */
export interface AsExportDialogProps extends UseAsExportDialogOptions {
  /** What `useAsExportButton()` gives; `open` tells whether to show it. */
  exporter: UseAsExportButtonReturn;
}

/** The drawing of `<AsChart>` gets these: ours, `controls.chart`, and a function as its `children`. */
export interface AsChartDrawingProps extends UseAsChartShownReturn {
  chart: UseTableChartReturn;
  type: UseTableChartReturn["type"];
  /** The `id` of the title, for the `aria-labelledby` of the list. */
  labelledby: string;
  /** That of the text about the trend, for its `aria-describedby`. Missing without a trend. */
  trendId?: string | undefined;
}

/**
 * The parts of a table to replace. What is left out is ours. `null` for a dialog leaves it out:
 * for a table that never opens it, or an app that shows its own elsewhere.
 */
export interface AsTableControls {
  /** Inside a `<th>`: the label and the button of the menu. */
  headerCell?: ComponentType<AsTableHeaderCellProps> | undefined;
  columnMenu?: ComponentType<AsColumnMenuProps> | undefined;
  /** The cell with a row's actions. */
  rowActions?: ComponentType<AsRowActionsProps> | undefined;
  filterField?: ComponentType<AsFilterFieldProps> | undefined;
  /** The value of one condition in the filter dialog. */
  filterInput?: ComponentType<AsFilterInputProps> | undefined;
  /** The values tab of the filter dialog. */
  filterValueHelp?: ComponentType<AsFilterValueHelpProps> | undefined;
  /** A chip for a condition no field filter can hold. */
  residualFilter?: ComponentType<AsResidualFilterProps> | undefined;
  /** The lists of columns and of filter fields in the settings. */
  fieldsSelector?: ComponentType<AsFieldsSelectorProps> | undefined;
  sortersConfig?: ComponentType<AsSortersConfigProps> | undefined;
  /** The groups and totals in the settings. */
  groupingConfig?: ComponentType<AsGroupingConfigProps> | undefined;
  filterDialog?: ComponentType | null | undefined;
  configDialog?: ComponentType | null | undefined;
  confirmDialog?: ComponentType | null | undefined;
  actionFormDialog?: ComponentType | null | undefined;
  presetDialog?: ComponentType | null | undefined;
  /** The single rows of a group of `<AsAnalyticalTable>`. */
  groupRowsDialog?: ComponentType<AsGroupRowsDialogProps> | null | undefined;
  /** The settings before an export of `<AsExportButton>`. `null`: the button exports at once. */
  exportDialog?: ComponentType<AsExportDialogProps> | null | undefined;
  /** The window of the quick view (`quickView` of the table), for one with `useAsQuickView()`. */
  quickView?: ComponentType<AsQuickViewProps> | null | undefined;
  /**
   * The drawing of each `<AsChart>`, not its head. Default: `AsChartBars`, `AsChartColumns`,
   * `AsChartLine` or `AsChartPie`, by the type of the chart.
   */
  chart?: ComponentType<AsChartDrawingProps> | undefined;
}

/** The components a table and what is inside it use. */
export interface AsTableMaps {
  controls?: AsTableControls | undefined;
  /** The cells, by cell type: ours are `createDefaultCellTypes()`. Left out, each cell shows its text. */
  types?: AsCellTypeComponents | undefined;
  /** Cells by the name `@ui.table.component` gives. */
  components?: AsCellTypeComponents | undefined;
  /** The components of an action's form, by field type. Default `createDefaultTypes()` of react-form. */
  formTypes?: AsTypeComponents | undefined;
  /** Components of an action's form by the name `@ui.form.component` gives. */
  formComponents?: AsFieldComponents | undefined;
}

/** What `renderSelectHeader` gets. */
export interface AsSelectHeaderState {
  /** `undefined`: there is nothing to select here. */
  state: SelectAllState | undefined;
  toggle: () => void;
  selectedCount: number;
  /** `"query"` while every row that matches is selected. */
  mode: "ids" | "query";
  canSelectAllMatching: boolean;
  selectAllMatching: () => void;
}

/** What `renderSelectCell` gets. */
export interface AsSelectCellState {
  row: AsRow;
  index: number;
  selected: boolean;
  selectable: boolean;
  /** Why the row cannot be selected. */
  reason: string | undefined;
  toggle: () => void;
}
