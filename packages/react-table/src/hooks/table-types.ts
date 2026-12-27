import type { ColumnDef, PaginationControl, SortControl, TableDef, ValueText } from "@atscript/ui";
import type { OrUndefined } from "@atscript/react-form/internal";
import type {
  ActionQueryTarget,
  ActionResult,
  ActionTriggerOpts,
  ApplyUrlQueryOptions,
  ConfirmOptions,
  DroppedFieldsReport,
  InvokeOpts,
  AsTableErrorKind,
  QuerySelection,
  RowSelectableVerdict,
  SelectAllState,
  TableSelection,
} from "@atscript/ui-core/table";
import type {
  AsPresetEntryRow,
  AspectMask,
  ColumnWidthsMap,
  ConfigTab,
  FieldFilters,
  FilterCondition,
  PresetAspect,
  PresetCapabilities,
  PresetSnapshot,
  QueryOptions,
  SelectionMode,
  SystemPreset,
  TableCharts,
  TableGrouping,
  TTableActionInfo,
} from "@atscript/ui-table";
import type { FilterExpr, Uniquery } from "@uniqu/core";
import type { AsTableEvent } from "../events";
import type { RenderedRows } from "./own-rows";
import type { AsTableCore } from "./table-handle";

/** Keys of what a handle has for our hooks alone. */
export const CORE = Symbol("react-table.core");
export const ROWS = Symbol("react-table.rows");
/** Among the options of `useTable`: the table with groups whose rows this one has. */
export const ROWS_OF = Symbol("react-table.rows-of");

/** A row of a table, as its source gives it. */
export type AsRow = Record<string, unknown>;

export type { AsTableErrorKind };

/** A page of rows, as a request gives it. */
export interface AsRowsPage {
  data: AsRow[];
  /** Rows the query matches. */
  count: number;
}

/** What a table shows of its actions. */
export interface AsTableActionsState {
  /** What the server declares for the table, for a row, and for several rows. */
  readonly table: TTableActionInfo[];
  readonly row: TTableActionInfo[];
  readonly rows: TTableActionInfo[];
  /** The default action of each. */
  readonly default: {
    table?: TTableActionInfo;
    row?: TTableActionInfo;
    rows?: TTableActionInfo;
  };
  /** The names of the actions that are running. */
  readonly invoking: ReadonlySet<string>;
  /** The link of an action for a row, else for what is selected; `undefined`: it has none. */
  readonly href: AsTableActionsHandle["href"];
}

/** What a table shows of its presets. */
export interface AsTablePresetState {
  /** There are presets, and the user may use them. */
  readonly available: boolean;
  /** The stored ones the user sees: the own ones, and the public ones of others. */
  readonly presets: AsPresetEntryRow[];
  /** The app's, the standard one first. */
  readonly systemPresets: SystemPreset[];
  /** Id of the preset the table goes by. */
  readonly activeId: string | null;
  /** The table differs from it. */
  readonly isDirty: boolean;
  /** It is the user's own: `saveActive` may write it. */
  readonly canSaveActive: boolean;
  /** Id of the preset the table starts with. */
  readonly defaultId: string | null;
  readonly favoriteIds: ReadonlySet<string>;
  /** What the server lets the user do; `null` while it is not known. */
  readonly capabilities: PresetCapabilities | null;
  /** What a preset can hold here. */
  readonly availableAspects: readonly PresetAspect[];
  /** Why the last write failed. The next one takes it away. */
  readonly lastError: Error | null;
  /** What the active preset names that the user may not read. */
  readonly droppedFields: DroppedFieldsReport | null;
  /** The dialog that manages the presets is open. */
  readonly dialogOpen: boolean;
}

/**
 * What a table shows, as plain values, and functions that read it. Read it with `useTableState`;
 * the children of `<AsTableRoot>` get it too.
 */
export interface AsTableState {
  /** The definition of the table; `null` before it is loaded. */
  readonly tableDef: TableDef | null;
  readonly loadingMetadata: boolean;
  /** Why there is no definition. */
  readonly metadataError: Error | null;
  readonly allColumns: ColumnDef[];
  /** The visible columns, in order. */
  readonly columns: ColumnDef[];
  /** The columns that can be sorted by. */
  readonly sortableColumns: ColumnDef[];
  /** The paths of the visible columns, in order. */
  readonly columnNames: string[];
  /** The width of each column, `{ w, d }`: now and by default. */
  readonly columnWidths: ColumnWidthsMap;

  /** The filter the app has set. */
  readonly forceFilters: FilterExpr | undefined;
  /** The sorters the app has set. */
  readonly forceSorters: SortControl[];
  /** The time zone dates are read in; `undefined`: the browser's. */
  readonly timeZone: string | undefined;

  /** The fields with an input in the filter bar. */
  readonly filterFields: string[];
  /** The applied filters, by column path. */
  readonly filters: FieldFilters;
  /** Conditions no filter of a column can hold. */
  readonly residualFilters: FilterExpr[];
  readonly sorters: SortControl[];
  /** The groups and totals, whole; `null` for a table without them, and before it is loaded. */
  readonly grouping: TableGrouping | null;
  /**
   * What the user has chosen in the charts with a `name`; one that is as at its start has no entry.
   * It is part of the address and of saved views.
   */
  readonly charts: TableCharts;
  /** The columns it can be grouped by; none without a `grouping`. */
  readonly dimensions: ColumnDef[];
  /** The columns that can have a total; none without a `grouping`. */
  readonly measures: ColumnDef[];
  readonly searchTerm: string;
  /** While a text is searched for, the user's sorters are left out. */
  readonly ignoreSortersWhenSearched: boolean;

  /** The loaded rows. */
  readonly results: AsRow[];
  /** The same in the order shown: a column of the app is sorted by here. */
  readonly renderedResults: AsRow[];
  /** Rows the query matches. While `totalCountKnown` is `false`: at least that many. */
  readonly totalCount: number;
  /** `false`: the source gives no total. */
  readonly totalCountKnown: boolean;
  readonly loadedCount: number;
  /** The page shown, from 1, and the rows per page. */
  readonly pagination: PaginationControl;
  /** Nothing can be said of the rows yet: show the table as loading, not as empty. */
  readonly loading: boolean;
  /** The rows are being asked for. */
  readonly querying: boolean;
  /** More rows are being asked for, below the loaded ones. */
  readonly queryingNext: boolean;
  /** Why there are no rows. */
  readonly queryError: Error | null;
  /** The last request that failed. A later one that succeeds leaves it. */
  readonly lastError: { error: Error; kind: AsTableErrorKind } | null;
  /** The rows do not answer the filters and sorters any more; new ones are asked for. */
  readonly mustRefresh: boolean;

  readonly configDialogOpen: boolean;
  /** The tab of the settings. */
  readonly configTab: ConfigTab;
  /** The tabs of the settings, in order. */
  readonly configTabs: readonly ConfigTab[];
  /** The column the filter dialog is open for. */
  readonly filterDialogColumn: ColumnDef | null;

  /** The selected rows, each as `rowValueFn` gives it. */
  readonly selectedRows: unknown[];
  readonly selectedCount: number;
  /** The selected rows that are loaded. */
  readonly selectedRowObjects: AsRow[];
  /** The selection of every row that matches the query, or `null`. */
  readonly querySelection: QuerySelection | null;
  /** The selection as one value, of either kind. */
  readonly selection: TableSelection;
  /** Every row that matches the query can be selected at once. */
  readonly canSelectAllMatching: boolean;

  /** Place of the row the keyboard is on; `-1`: none. */
  readonly activeIndex: number;
  /** In a window table: place of the first row in view. */
  readonly topIndex: number;

  readonly actions: AsTableActionsState;
  readonly preset: AsTablePresetState;

  /** Whether the row with this key, as `rowValueFn` gives it, is selected. */
  readonly isPkSelected: (key: unknown) => boolean;
  /** Whether `rowSelectable` lets a row be selected, and why not. `index`: its place. */
  readonly isRowSelectable: (row: AsRow, index: number) => RowSelectableVerdict;
  /** Whether all of `rows` are selected, some, or none. Left out: the loaded ones. */
  readonly selectAllState: (rows?: readonly AsRow[]) => SelectAllState;
  /** The text our cells show for a column of a row. */
  readonly cellText: (row: AsRow, column: ColumnDef) => string;
  /** The texts of the items of a cell with a list; `undefined` when they are no texts or numbers. */
  readonly cellItems: (row: AsRow, column: ColumnDef) => string[] | undefined;
  /** The text of a code in its dictionary; `undefined` until it has arrived, and when there is none. */
  readonly valueText: (
    column: Pick<ColumnDef, "valueHelpInfo">,
    value: unknown,
  ) => ValueText | undefined;
}

/**
 * What `table.set` writes; `undefined` leaves a model as it is. The table does the rest itself: it
 * goes back to the first page, asks for the rows.
 */
export interface AsTableModels extends OrUndefined<
  Partial<
    Pick<
      { -readonly [K in keyof AsTableState]: AsTableState[K] },
      | "filters"
      | "residualFilters"
      | "filterFields"
      | "sorters"
      | "grouping"
      | "charts"
      | "columnNames"
      | "columnWidths"
      | "pagination"
      | "searchTerm"
      | "ignoreSortersWhenSearched"
      | "selectedRows"
      | "querySelection"
      | "topIndex"
      | "configDialogOpen"
      | "configTab"
      | "configTabs"
    >
  >
> {}

/** What an action is run on. Left out: what is selected. */
export interface AsActionTriggerOptions extends OrUndefined<Omit<ActionTriggerOpts, "event">> {
  /** The user's event, handed on to `onAction`. */
  event?: AsTableEvent | undefined;
}

export interface AsActionInvokeOptions extends OrUndefined<Omit<InvokeOpts, "event">> {
  /** The user's event, handed on to `onAction`. */
  event?: AsTableEvent | undefined;
}

/** `actions` of a table's handle. */
export interface AsTableActionsHandle {
  /**
   * Runs an action as our buttons do: it asks, shows the form of one with an input, follows a link.
   * `undefined`: nothing ran.
   */
  trigger: (
    action: TTableActionInfo,
    options?: AsActionTriggerOptions,
  ) => Promise<ActionResult | undefined>;
  /** Runs an action without a question, on `pk`: a row's identifier, or an array of them. Never throws. */
  invoke: (
    action: TTableActionInfo,
    pk?: Record<string, unknown> | Record<string, unknown>[],
    options?: AsActionInvokeOptions,
  ) => Promise<ActionResult>;
  /** The link of an action for a row, else for what is selected; `undefined`: it has none. */
  href: (
    action: TTableActionInfo,
    options?: Pick<AsActionTriggerOptions, "row" | "ids">,
  ) => string | undefined;
  /** How many rows a run on every row that matches would cover now; `undefined`: counting failed. */
  countTarget: (
    action: TTableActionInfo,
    target: ActionQueryTarget,
    event?: AsTableEvent,
  ) => Promise<number | undefined>;
}

/** `preset` of a table's handle. Each write fails with what the server says. */
export interface AsTablePresetHandle {
  /** Applies a preset by its id, or a snapshot. */
  apply: (preset: string | PresetSnapshot) => void;
  /** Applies the active preset again. */
  resetActive: () => void;
  /** Writes the table into the active preset. */
  saveActive: () => Promise<void>;
  /** Writes the table into a new preset, which is active then. Resolves with its id. */
  saveAs: (label: string, options?: { aspects?: AspectMask; public?: boolean }) => Promise<string>;
  rename: (id: string, label: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  togglePublic: (id: string) => Promise<void>;
  /** The preset the table starts with; `null`: the standard one. */
  setDefault: (id: string | null) => Promise<void>;
  toggleFav: (id: string) => Promise<void>;
  /** Replaces the whole list of favourites. */
  setFavorites: (ids: string[]) => Promise<void>;
  /** Several writes with one reload of the presets after them. */
  batch: <T>(write: () => Promise<T>) => Promise<T>;
}

/**
 * A table, from `useTable`: what to do with it. The same object at every render, in a table with
 * `rows` for as long as they are the same. Its functions are for events and effects: one called
 * while rendering says what is true then, and nothing renders again when that changes. What the
 * table shows is read with `useTableState`, which has the reading functions too.
 */
export interface AsTableHandle {
  /**
   * Writes the table's models: `table.set({ searchTerm: "bolt" })`. Never call `query` after it:
   * the table asks for the rows itself, once for all changes made together.
   */
  readonly set: (models: AsTableModels) => void;
  /** What the table shows now. For an event handler; while rendering, `useTableState`. */
  readonly getState: () => AsTableState;

  /** Asks for the rows again. `{ silent: true }`: without a sign of loading, for a timer. */
  readonly query: (options?: QueryOptions) => void;
  /** The same, done when the rows are there. */
  readonly queryImmediate: (options?: QueryOptions) => Promise<void>;
  /** Asks for more rows below the loaded ones. */
  readonly queryNext: () => void;
  /** Forgets every loaded row. A window table loads those in view again; else call `query()`. */
  readonly invalidate: () => void;

  /** Filters by a column. Its input is another thing: `addFilterField`. */
  readonly setFieldFilter: (path: string, conditions: FilterCondition[]) => void;
  readonly removeFieldFilter: (path: string) => void;
  /** Replaces the conditions no filter of a column can hold. */
  readonly setResidualFilters: (conditions: FilterExpr[]) => void;
  /** Takes away one of them, by its place. */
  readonly removeResidualFilter: (index: number) => void;
  /** Takes away all filters. */
  readonly resetFilters: () => void;
  /** Shows an input for a column in the filter bar. */
  readonly addFilterField: (path: string) => void;
  /** Hides it. The filter of the column stays. */
  readonly removeFilterField: (path: string) => void;

  /** Sets the width of a column, such as `"12em"`. */
  readonly setColumnWidth: (path: string, width: string) => void;
  readonly resetColumnWidth: (path: string) => void;

  /** Opens the settings. */
  readonly showConfigDialog: (tab?: ConfigTab, tabs?: readonly ConfigTab[]) => void;
  readonly openFilterDialog: (column: ColumnDef) => void;
  readonly closeFilterDialog: () => void;
  /** Asks the user in the table's dialog. */
  readonly prompt: (message: string, options?: ConfirmOptions) => Promise<boolean>;

  /** Adds rows to the selection, those that can be selected. */
  readonly selectAll: (rows: readonly AsRow[]) => void;
  readonly deselectAll: (rows: readonly AsRow[]) => void;
  /** Selects them, or takes them out when all are. Left out: the loaded ones. */
  readonly toggleAll: (rows?: readonly AsRow[]) => void;
  /** Selects a row, or takes it out. `index`: its place; `mode`: `"single"` leaves no other. */
  readonly toggleRow: (row: AsRow, index: number, mode: SelectionMode) => void;
  readonly clearSelection: () => void;
  /** Selects every row that matches the query. */
  readonly selectAllMatching: () => void;

  /** Puts the keyboard on a row, by its place. */
  readonly setActive: (index: number) => void;
  readonly clearActive: () => void;
  readonly getActiveRow: () => AsRow | undefined;

  /** Applies the query string of a link. */
  readonly applyUrlQuery: (query: string, options?: ApplyUrlQueryOptions) => void;
  /** The query as the table sends it now. `columnPaths`: of these columns. */
  readonly buildQuery: (options?: { columnPaths?: string[]; includeActions?: boolean }) => Uniquery;
  /** Asks for a page of rows, from 1, and leaves the table as it is. `signal` cancels it. */
  readonly fetchPage: (
    query: Uniquery,
    page: number,
    size: number,
    options?: { signal: AbortSignal },
  ) => Promise<AsRowsPage>;

  readonly cellText: AsTableState["cellText"];
  readonly cellItems: AsTableState["cellItems"];
  readonly valueText: AsTableState["valueText"];
  /** Loads the texts of the codes in `rows`, for `valueText` and `cellText`. */
  readonly loadValueTexts: (columns: readonly ColumnDef[], rows: readonly AsRow[]) => Promise<void>;

  /** Runs the table's actions. */
  readonly actions: AsTableActionsHandle;
  /** Applies, writes and removes the table's presets. */
  readonly preset: AsTablePresetHandle;

  /** @internal */
  readonly [CORE]: AsTableCore;
  /** @internal */
  readonly [ROWS]?: RenderedRows | undefined;
}
