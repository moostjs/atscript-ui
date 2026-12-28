import { useCallback, useEffect, useMemo, useState } from "react";
import { deepEqual, stableValueKey, type ColumnDef, type PaginationControl } from "@atscript/ui";
import { useSame, type OrUndefined } from "@atscript/react-form/internal";
import { useAsUnitTexts, useLive, useTracked } from "@atscript/react-form/reactivity";
import {
  createLocalTable,
  createMainActionListener,
  createTable,
  createUrlQuerySync,
  DEFAULT_ITEMS_PER_PAGE,
  warnFieldsDropped,
  warnUnsupportedFilter,
  type ActionResult,
  type PresetOptions,
  type PresetSource,
  type ReactiveTableState,
  type TableOptions,
} from "@atscript/ui-core/table";
import { ref, shallowRef, watch, type Ref, type Unit } from "@atscript/ui-core/reactivity";
import {
  arraysEqual,
  DEV,
  sameUrlQuery,
  type ColumnWidthsMap,
  type FieldFilters,
  type RowActionsConfig,
  type TableGrouping,
  type TableGroupingInput,
  type TTableActionInfo,
} from "@atscript/ui-table";
import type { SortControl } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import type { QuerySelection } from "@atscript/ui-core/table";
import { useCore, useTableContext } from "./context";
import { createKeepRowActions } from "./keep-same";
import { useModel } from "./model";
import { reactEventOf, type AsTableEvent } from "../events";
import {
  useRowFunctions,
  useRowsWith,
  useWhileShown,
  type RowFunctions,
  type TableRowFunctions,
} from "./row-functions";
import { createOwnRows, useRenderedRows, useRowsAround, viewAhead } from "./own-rows";
import { coreOf, createTableHandle, logNotLoaded, rowsOf, withRows } from "./table-handle";
import {
  ROWS_OF,
  type AsRow,
  type AsTableErrorKind,
  type AsTableHandle,
  type AsTableState,
} from "./table-types";
import { useCellLocaleRefs } from "./use-cell-locale";
import { useLatest } from "./use-latest";
import { usePresetsApp } from "./presets-app";

/**
 * The parts of a table an app can hold itself. **None is strictly controlled:** the table owns its
 * state and changes at once, `on…Change` tells after the fact. Ignoring it undoes nothing, and
 * neither does passing the value again that is passed already, or a new array with the same content.
 * To take a change back write it into the table: `table.set({ sorters: before })`, with the handle
 * of `useTable`, also inside of `on…Change`.
 */
export interface AsTableModelProps {
  /** The applied field filters, by column path. Not strictly controlled, see {@link AsTableModelProps}. */
  filters?: FieldFilters | undefined;
  /** The filters to start with. */
  defaultFilters?: FieldFilters | undefined;
  /** The filters changed. The table has applied them already: ignoring it undoes nothing. */
  onFiltersChange?: ((filters: FieldFilters) => void) | undefined;
  /** The fields with an input in the filter bar. Not strictly controlled, see {@link AsTableModelProps}. */
  filterFields?: string[] | undefined;
  /** The filter fields to start with. */
  defaultFilterFields?: string[] | undefined;
  /** The filter fields changed, already: ignoring it undoes nothing. */
  onFilterFieldsChange?: ((fields: string[]) => void) | undefined;
  /** The sorters, the first one first. Not strictly controlled, see {@link AsTableModelProps}. */
  sorters?: SortControl[] | undefined;
  /** The sorters to start with. */
  defaultSorters?: SortControl[] | undefined;
  /** The sorters changed, already: ignoring it undoes nothing. */
  onSortersChange?: ((sorters: SortControl[]) => void) | undefined;
  /**
   * The groups and totals of a table with totals, for `<AsAnalyticalTable>`, `<AsKpis>`,
   * `<AsChart>` and the hooks `useTableGroups` and `useTableTotals`: `{ by: ["country", "channel"] }`.
   * What is left out comes from the model of the table; `{}` is a table that starts without groups.
   * Left out: it has none, and no part of it asks for totals. Whether it has one at the start
   * decides if its presets hold it. Needs a `url`. Not strictly controlled, see
   * {@link AsTableModelProps}.
   */
  grouping?: TableGroupingInput | null | undefined;
  /** The groups and totals to start with. */
  defaultGrouping?: TableGroupingInput | null | undefined;
  /** The groups or totals changed, already: always whole. Ignoring it undoes nothing. */
  onGroupingChange?: ((grouping: TableGrouping) => void) | undefined;
  /** The paths of the visible columns, in order. Not strictly controlled, see {@link AsTableModelProps}. */
  columnNames?: string[] | undefined;
  /** The columns to start with. Left out, or empty: every column of the table. */
  defaultColumnNames?: string[] | undefined;
  /** The columns changed, already: also when the table filled them in on load. Ignoring it undoes nothing. */
  onColumnNamesChange?: ((names: string[]) => void) | undefined;
  /** The width of each column, `{ w, d }`: now and by default. Not strictly controlled, see {@link AsTableModelProps}. */
  columnWidths?: ColumnWidthsMap | undefined;
  /** The widths to start with. */
  defaultColumnWidths?: ColumnWidthsMap | undefined;
  /** The widths changed, already: also when the table worked them out on load. Ignoring it undoes nothing. */
  onColumnWidthsChange?: ((widths: ColumnWidthsMap) => void) | undefined;
  /** The page shown, from 1, and the rows per page. Not strictly controlled, see {@link AsTableModelProps}. */
  pagination?: PaginationControl | undefined;
  /** The page to start with. Its `itemsPerPage` wins over `limit`. */
  defaultPagination?: PaginationControl | undefined;
  /** The page changed, already: a new filter goes back to the first one. Ignoring it undoes nothing. */
  onPaginationChange?: ((pagination: PaginationControl) => void) | undefined;
  /** The text searched for in the whole table. Not strictly controlled, see {@link AsTableModelProps}. */
  searchTerm?: string | undefined;
  /** The search text to start with. */
  defaultSearchTerm?: string | undefined;
  /** The search text changed, already: ignoring it undoes nothing. */
  onSearchTermChange?: ((text: string) => void) | undefined;
  /**
   * While a text is searched for, leaves out the user's sorters, so that the best matches come
   * first. A new sorter turns it off for this search. Not strictly controlled, see
   * {@link AsTableModelProps}.
   */
  ignoreSortersWhenSearched?: boolean | undefined;
  /** Its value to start with, and at each new search. Default `false`. */
  defaultIgnoreSortersWhenSearched?: boolean | undefined;
  /** It changed, already: ignoring it undoes nothing. */
  onIgnoreSortersWhenSearchedChange?: ((ignore: boolean) => void) | undefined;
  /** The selected rows, each as `rowValueFn` gives it. Not strictly controlled, see {@link AsTableModelProps}. */
  selectedRows?: unknown[] | undefined;
  /** The rows selected to start with. */
  defaultSelectedRows?: unknown[] | undefined;
  /** The selection changed, already: ignoring it undoes nothing. */
  onSelectedRowsChange?: ((rows: unknown[]) => void) | undefined;
  /**
   * The selection of every row that matches the query, or `null`: with `selectAllMatching`. Not
   * strictly controlled, see {@link AsTableModelProps}.
   */
  querySelection?: QuerySelection | null | undefined;
  /** The query selection to start with. */
  defaultQuerySelection?: QuerySelection | null | undefined;
  /** The query selection changed, already: ignoring it undoes nothing. */
  onQuerySelectionChange?: ((selection: QuerySelection | null) => void) | undefined;
}

type CoreOptions = Pick<
  OrUndefined<TableOptions>,
  | "limit"
  | "rowValueFn"
  | "selectionPersistence"
  | "queryFn"
  | "queryOnMount"
  | "blockSize"
  | "dragReleaseDebounceMs"
  | "clientFactory"
  | "metaKey"
  | "resolveHref"
  | "urlQuerySync"
  | "onUnsupportedFilter"
  | "onFieldsDropped"
  | "onSelectionReset"
  | "displayColumns"
>;

/** Turns on the presets of a table: `preset` of `useTable` or `<AsTableRoot>`. */
export type AsPresetConfig = AsPresetOptions & PresetSource;

/** What `preset` says beside the place of the presets. */
export interface AsPresetOptions extends OrUndefined<Omit<PresetOptions, "draftScope">> {
  /**
   * Whose changes `persistDrafts` keeps in the browser: the id of the signed-in user, so that a
   * shared browser shows nobody those of another. Left out: one entry for all users.
   */
  draftScope?: string | undefined;
}

/**
 * `TRow` is the type of the table's rows, for the functions that get one:
 * `useTable<Order>({ … })`, or by the type a function says: `onMainAction: (row: Order) => …`. It is
 * taken as it is said: which fields a row has depends on what the table asks for.
 */
export interface UseTableOptions<TRow extends Record<string, any> = AsRow>
  extends CoreOptions, AsTableModelProps {
  /** The table's endpoint, such as `/db/tables/products`. Read once; another table needs another `key`. */
  url?: string | undefined;
  /** Rows the app has already, instead of `url`: no requests. New ones are taken over. Needs `columns`. */
  rows?: AsRow[] | NoInfer<TRow>[] | undefined;
  /** The columns of `rows`. Read once. */
  columns?: ColumnDef[] | undefined;
  /** With `rows`: the fields the search text is looked for in. Read once. */
  searchPaths?: string[] | undefined;
  /** With `rows`: sorts them by the sorters. Default `true`. Read once. */
  localSort?: boolean | undefined;
  /** A filter the user neither sees nor changes. Another one asks for the rows again. */
  forceFilters?: FilterExpr | undefined;
  /** Sorters that come before the user's. */
  forceSorters?: SortControl[] | undefined;
  /** Fields to ask for whether or not they are shown. */
  alwaysSelected?: string[] | undefined;
  /** The time zone dates are read in: where "today" starts. Default: the cell locale's. */
  timeZone?: string | undefined;
  /** The first day of a week for `week` filters, 1 for Monday to 7. Default: the locale's. */
  weekStart?: number | undefined;
  /**
   * How many characters the address of a request may have, with that of the page. Pasted values
   * that would make it longer are refused. Default: 13,000.
   */
  maxQueryLength?: number | undefined;
  /** Holds back every request, for rows and for totals, while it is `true`. */
  blockQuery?: boolean | undefined;
  /**
   * `false`: the rows are never asked for, for a page that shows totals alone. These load as ever,
   * also on a refresh and after an action. Default `true`.
   */
  queryRows?: boolean | undefined;
  /** Asks for the rows again after an action. Default `true`. */
  refreshOnAction?: boolean | undefined;
  /** Which actions the rows of this screen offer: left out, renamed, or added. */
  rowActions?: RowActionsConfig<TRow> | undefined;
  /**
   * The table's presets: at an endpoint, or in a store. Another `url`, or a `url` in the place of a
   * `store`, is followed; the rest is read once.
   */
  preset?: AsPresetConfig | undefined;
  /** Offers to select every row that matches the query, not only the loaded ones. */
  selectAllMatching?: boolean | undefined;
  /**
   * The table's part of the address, from `useTableUrlQuery`. Another one is read into the table:
   * Back, Forward, a link.
   */
  urlQuery?: string | undefined;
  /** The table's part of the address changed. Turns the address sync on when it is there at the start. */
  onUrlQueryChange?: ((query: string) => void) | undefined;
  /**
   * A request for rows failed: each failure once, also of a block a window table loads. The kind
   * `"refresh"` is a silent refresh: the rows shown stay, and only the first of several that fail in
   * a row is told. With
   * the kind `"dialog"`: the code of a dialog could not be loaded, so the dialog did not open. The next
   * try asks for it again, but browsers keep the failure of a module: with a bundler that uses
   * those, such as Vite, only loading the page anew helps.
   */
  onError?: ((error: Error, kind: AsTableErrorKind) => void) | undefined;
  /** A row was opened: a double click, or Enter. Without it the row's default action runs. */
  onMainAction?: ((row: TRow, index: number, event: AsTableEvent) => void) | undefined;
  /** An action ran or was refused; one of the app (`processor: "custom"`) is run here. */
  onAction?:
    | ((
        action: TTableActionInfo,
        ids: unknown[],
        result: ActionResult,
        event?: AsTableEvent,
      ) => void)
    | undefined;
}

/** Those of a table with the rows of a group. */
export type RowsOptions = UseTableOptions & { [ROWS_OF]?: ReactiveTableState };

const sameRows = (a: unknown[], b: unknown[]) => a === b || arraysEqual(a, b);
/** The rows are the app's own. */
const copyRows = (rows: unknown[]) => [...rows];

/**
 * Makes a table and returns its handle, the same object at every render; with `rows`, for as long as
 * they are the same ones. `<AsTableRoot table={table}>` runs it while it is on the page, and hands
 * it to the components and hooks inside.
 *
 * ```tsx
 * const table = useTable({ url: "/db/tables/products", limit: 50 });
 * return (
 *   <AsTableRoot table={table}>
 *     <AsTable select="multi" />
 *   </AsTableRoot>
 * );
 * ```
 */
export function useTable<TRow extends Record<string, any> = AsRow>(
  given: UseTableOptions<TRow>,
): AsTableHandle {
  const options: RowsOptions = {
    ...(given as UseTableOptions),
    forceFilters: useSame(given.forceFilters),
    forceSorters: useSame(given.forceSorters),
    alwaysSelected: useSame(given.alwaysSelected),
  };
  const live = useLive(options);
  const handlers = useLatest(options);
  const rowFunctions = tableFunctionsOf(options);
  const functions = useRowFunctions(rowFunctions);
  const texts = useAsUnitTexts();
  const cellLocale = useCellLocaleRefs();
  const presetsApp = usePresetsApp(options.rows ? undefined : options.preset);
  useSetupOnlyCheck(options);

  const [initial] = useState(() => initialModels(options));
  const models: Models = {
    filters: useModel(options.filters, initial.filters, options.onFiltersChange, deepEqual),
    filterFields: useModel(
      options.filterFields,
      initial.filterFields,
      options.onFilterFieldsChange,
      deepEqual,
    ),
    sorters: useModel(options.sorters, initial.sorters, options.onSortersChange, deepEqual),
    grouping: useModel(
      options.grouping,
      initial.grouping,
      options.onGroupingChange as ((grouping: TableGroupingInput | null) => void) | undefined,
      deepEqual,
    ),
    columnNames: useModel(
      options.columnNames,
      initial.columnNames,
      options.onColumnNamesChange,
      deepEqual,
    ),
    columnWidths: useModel(
      options.columnWidths,
      initial.columnWidths,
      options.onColumnWidthsChange,
      deepEqual,
    ),
    pagination: useModel(
      options.pagination,
      initial.pagination,
      options.onPaginationChange,
      deepEqual,
    ),
    searchTerm: useModel(
      options.searchTerm,
      initial.searchTerm,
      options.onSearchTermChange,
      Object.is,
    ),
    ignoreSortersWhenSearched: useModel(
      options.ignoreSortersWhenSearched,
      initial.ignoreSortersWhenSearched,
      options.onIgnoreSortersWhenSearchedChange,
      Object.is,
    ),
    selectedRows: useModel(
      options.selectedRows,
      initial.selectedRows,
      options.onSelectedRowsChange,
      sameRows,
      copyRows,
    ),
    querySelection: useModel(
      options.querySelection,
      initial.querySelection,
      options.onQuerySelectionChange,
      deepEqual,
      (selection) => selection && { ...selection, excluded: copyRows(selection.excluded) },
    ),
  };

  const syncsUrl = options.onUrlQueryChange !== undefined;
  const urlQuery = useModel(
    syncsUrl ? (options.urlQuery ?? "") : undefined,
    options.urlQuery ?? "",
    options.onUrlQueryChange,
    sameUrlQuery,
  );

  const [made] = useState(() => {
    const env = {
      texts,
      cellLocale,
      presetsApp,
      removeIcon: "i-as-trash",
      onFunctionError: report,
    };
    const common = {
      limit: options.limit,
      queryOnMount: options.queryOnMount,
      clientFactory: options.clientFactory,
      selectionPersistence: options.selectionPersistence,
      displayColumns: options.displayColumns,
      timeZone: () => live.timeZone,
    };
    const onActionResolved: TableOptions["onActionResolved"] = (action, ids, result, event) =>
      handlers.current.onAction?.(action, ids, result, reactEventOf(event));

    const tellError = (error: Error, kind: AsTableErrorKind) => {
      const { onError } = handlers.current;
      if (onError) onError(error, kind);
      else logNotLoaded(error);
    };

    // Those of the last render; a table made without one keeps its own way.
    const { url, rows, rowValueFn, queryFn, resolveHref } = options;
    const following: Pick<TableOptions, "rowValueFn" | "resolveHref"> = {
      rowValueFn: rowValueFn && ((row) => (functions.of(row)?.rowValueFn ?? rowValueFn)(row)),
      resolveHref: resolveHref && ((href) => (handlers.current.resolveHref ?? resolveHref)(href)),
    };
    const makeLocal = (given: AsRow[], { selectedRows, querySelection, ...model }: Models) => {
      const source = shallowRef([...given]);
      const local = createLocalTable(
        {
          ...common,
          rows: source,
          columns: options.columns ?? [],
          searchPaths: options.searchPaths,
          localSort: options.localSort,
          selection: { rowValueFn: following.rowValueFn, selectedRows, querySelection },
          model,
          actions: { resolveHref: following.resolveHref, onResolved: onActionResolved },
        },
        env,
      );
      const unit = together(local, policies(local.state, live, handlers, functions));
      const own = createOwnRows(local, source);
      return { state: local.state, unit, client: () => undefined, own, functions };
    };

    const makeRemote = (endpoint: string, model: Models) => {
      const urlQueryReady = ref(!syncsUrl);
      const remote = createTable(
        endpoint,
        {
          ...common,
          ...model,
          ...following,
          queryFn: queryFn && ((...args) => (handlers.current.queryFn ?? queryFn)(...args)),
          blockSize: options.blockSize,
          dragReleaseDebounceMs: options.dragReleaseDebounceMs,
          metaKey: options.metaKey,
          preset: () => live.preset,
          urlQuerySync: options.urlQuerySync,
          forceFilters: () => live.forceFilters,
          forceSorters: () => live.forceSorters,
          alwaysSelected: () => live.alwaysSelected,
          weekStart: () => live.weekStart,
          maxQueryLength: options.maxQueryLength,
          blockQuery: () => live.blockQuery === true,
          queryRows: () => live.queryRows !== false,
          refreshOnAction: () => live.refreshOnAction !== false,
          onActionResolved,
          rowsOf: options[ROWS_OF],
          onSelectionReset: (event) => handlers.current.onSelectionReset?.(event),
          onUnsupportedFilter: (issue) =>
            (handlers.current.onUnsupportedFilter ?? warnUnsupportedFilter)(issue),
          onFieldsDropped: (report) =>
            (handlers.current.onFieldsDropped ?? warnFieldsDropped)(report),
          urlQueryReady: syncsUrl ? urlQueryReady : undefined,
          onUrlQueryChange: syncsUrl
            ? (query) => {
                urlQuery.value = query;
              }
            : undefined,
        },
        env,
      );
      const { state } = remote;
      const units = [remote, policies(state, live, handlers, functions)];
      if (syncsUrl) units.push(createUrlQuerySync(state, urlQuery, urlQueryReady));
      const rowsTable = (): UseTableOptions => ({
        url,
        clientFactory: options.clientFactory,
        metaKey: options.metaKey,
        displayColumns: options.displayColumns,
        resolveHref: following.resolveHref,
        alwaysSelected: live.alwaysSelected,
        forceSorters: live.forceSorters,
        timeZone: live.timeZone,
        weekStart: live.weekStart,
        maxQueryLength: options.maxQueryLength,
      });
      return { state, unit: together(...units), client: remote.client, functions, rowsTable };
    };

    if (!rows && !url) {
      throw new Error("[atscript-ui] A table needs a `url`, or `rows` with `columns`.");
    }
    const make = (model: Models) => (rows ? makeLocal(rows, model) : makeRemote(url!, model));
    return createTableHandle(make(models), tellError, () => make(modelsOf(initial)));
  });
  const rows = useRenderedRows(coreOf(made).own, options.rows);
  useRowsWith(functions, rows?.rows, () => rowFunctions);
  return useMemo(() => (rows ? withRows(made, rows) : made), [made, rows]);
}

/** As React does with the error of an event handler: the page goes on. */
function report(error: unknown): void {
  if (typeof reportError === "function") reportError(error);
  else console.error("[atscript-ui] A function of the app threw.", error);
}

type Models = {
  [K in keyof ReturnType<typeof initialModels>]: Ref<ReturnType<typeof initialModels>[K]>;
};

function tableFunctionsOf(options: UseTableOptions): TableRowFunctions | undefined {
  const { rowValueFn, rowActions } = options;
  const extra = rowActions?.extra;
  return rowValueFn || extra ? { rowValueFn, extra } : undefined;
}

/** What the parts of a table start with. */
function initialModels(options: UseTableOptions) {
  const { limit = DEFAULT_ITEMS_PER_PAGE } = options;
  return {
    filters: options.filters ?? options.defaultFilters ?? {},
    filterFields: options.filterFields ?? options.defaultFilterFields ?? [],
    sorters: options.sorters ?? options.defaultSorters ?? [],
    grouping: options.grouping ?? options.defaultGrouping ?? null,
    columnNames: options.columnNames ?? options.defaultColumnNames ?? [],
    columnWidths: options.columnWidths ?? options.defaultColumnWidths ?? {},
    pagination: options.pagination ?? options.defaultPagination ?? { page: 1, itemsPerPage: limit },
    searchTerm: options.searchTerm ?? options.defaultSearchTerm ?? "",
    ignoreSortersWhenSearched:
      options.ignoreSortersWhenSearched ?? options.defaultIgnoreSortersWhenSearched ?? false,
    selectedRows: options.selectedRows ?? options.defaultSelectedRows ?? [],
    querySelection: options.querySelection ?? options.defaultQuerySelection ?? null,
  };
}

/** Models nobody else has. */
const modelsOf = (values: ReturnType<typeof initialModels>): Models =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, shallowRef(value)]),
  ) as unknown as Models;

/** What the props say about the rows' actions and the selection, and the listener of the main action. */
function policies(
  state: ReactiveTableState,
  live: UseTableOptions,
  handlers: { readonly current: UseTableOptions },
  functions: RowFunctions<TableRowFunctions | undefined>,
): Unit {
  const keepRowActions = createKeepRowActions((row) => functions.of(row)?.extra);
  const mainAction = createMainActionListener(
    state,
    ({ row, absIndex, event }) =>
      handlers.current.onMainAction?.(row, absIndex, reactEventOf(event)),
    () => live.onMainAction !== undefined,
  );
  return together(
    {
      start: () =>
        watch(
          () => live.rowActions,
          (config) => {
            state.rowActions.value = keepRowActions(config);
          },
          { immediate: true },
        ),
    },
    {
      start: () =>
        watch(
          () => live.selectAllMatching === true,
          (allowed) => {
            state.allowSelectAllMatching.value = allowed;
            if (!allowed && state.querySelection.value) state.clearSelection();
          },
          { immediate: true },
        ),
    },
    {
      start: () =>
        watch(state.lastError, (failure) => {
          if (failure) handlers.current.onError?.(failure.error, failure.kind);
        }),
    },
    mainAction,
  );
}

/** Units that start and stop as one, in order. */
export function together(...units: Unit[]): Unit {
  return {
    start() {
      const stops = units.map((unit) => unit.start());
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}

const READ_ONCE = [
  "url",
  "limit",
  "columns",
  "searchPaths",
  "localSort",
  "queryOnMount",
  "blockSize",
  "dragReleaseDebounceMs",
  "selectionPersistence",
  "queryFn",
  "rowValueFn",
  "resolveHref",
  "preset",
  "urlQuerySync",
  "displayColumns",
  "clientFactory",
  "metaKey",
] as const;

/** Of these the table calls the one of the last render, if it was made with one. */
const FOLLOWED = new Set<string>(["queryFn", "rowValueFn", "resolveHref"]);

/** In development: says when a prop that is read once has changed. */
function useSetupOnlyCheck(options: UseTableOptions): void {
  const [check] = useState(() => createSetupOnlyCheck(options));
  useEffect(() => {
    if (DEV) check(options);
  });
}

/** The rows of the app are not filtered: that is done where they come from. */
const NEEDS_SERVER = [
  "url",
  "preset",
  "queryFn",
  "onUrlQueryChange",
  "forceFilters",
  "forceSorters",
  "alwaysSelected",
  "weekStart",
  "maxQueryLength",
  "blockQuery",
  "queryRows",
  "refreshOnAction",
  "ignoreSortersWhenSearched",
  "defaultIgnoreSortersWhenSearched",
  "filters",
  "defaultFilters",
] as const;

function createSetupOnlyCheck(first: UseTableOptions) {
  const warned = new Set<string>();
  if (DEV && !first.rows && first.urlQuery !== undefined && !first.onUrlQueryChange) {
    console.warn("[atscript-ui] `urlQuery` does nothing without `onUrlQueryChange`.");
  }
  return (now: UseTableOptions) => {
    for (const name of first.rows ? NEEDS_SERVER : []) {
      if (now[name] === undefined || warned.has(name)) continue;
      warned.add(name);
      console.warn(`[atscript-ui] \`${name}\` does nothing in a table with \`rows\`.`);
    }
    for (const name of READ_ONCE) {
      if (now[name] === first[name] || warned.has(name)) continue;
      if (contentKey(readOnceOf(now, name)) === contentKey(readOnceOf(first, name))) continue;
      warned.add(name);
      const what = !FOLLOWED.has(name)
        ? "changed after the table was made; it is read once."
        : first[name]
          ? "is gone, and the table goes on with its first one."
          : "came after the table was made without one, and is not used.";
      console.warn(
        `[atscript-ui] \`${name}\` ${what} Give ` +
          "<AsTableRoot>, or the component that calls `useTable`, another `key` for another table.",
      );
    }
  };
}

/** The place of the presets is followed. */
const readOnceOf = (options: UseTableOptions, name: keyof UseTableOptions): unknown =>
  name === "preset" && options.preset
    ? { ...options.preset, store: undefined, url: undefined }
    : options[name];

/** Functions and columns with render functions are other objects at every render: only their being there counts. */
function contentKey(value: unknown): string {
  if (typeof value === "function") return "function";
  if (Array.isArray(value)) {
    return value
      .map((c: string | { key?: string; path?: string }) =>
        typeof c === "string" ? c : (c.key ?? c.path),
      )
      .join("\0");
  }
  try {
    return stableValueKey(value ?? null);
  } catch {
    return "";
  }
}

/**
 * What a table shows, as plain values. With `select` the component renders again only when the
 * selected value changes:
 *
 * ```tsx
 * const total = useTableState((state) => state.totalCount);
 * ```
 *
 * A `select` that calls a function of the state (`state.cellText(row, column)`) follows what that
 * reads. `table`: its handle; left out, the table around the component.
 */
export function useTableState(select?: undefined, table?: AsTableHandle): AsTableState;
export function useTableState<R>(select: (state: AsTableState) => R, table?: AsTableHandle): R;
export function useTableState(
  select?: (state: AsTableState) => unknown,
  table?: AsTableHandle,
): unknown {
  const { view: now, own } = useCore("useTableState", table);
  const around = useRowsAround(own);
  const rendered = (table && rowsOf(table)) ?? around?.rendered;
  const view = useMemo(
    () => (own && rendered ? viewAhead(now, { own, rendered }) : now),
    [now, own, rendered],
  );
  const read = useCallback(() => {
    const said = select ? select(view) : view;
    return said === view ? { ...view } : said;
  }, [select, view]);
  return useTracked(useWhileShown(read));
}

export { useTableContext };
