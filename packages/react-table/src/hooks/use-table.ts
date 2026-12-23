import { useCallback, useEffect, useMemo, useState } from "react";
import { deepEqual, stableValueKey, type ColumnDef, type PaginationControl } from "@atscript/ui";
import type { OrUndefined } from "@atscript/react-form";
import { useAsUnitTexts } from "@atscript/react-form/locale";
import { useLive, useTracked } from "@atscript/react-form/reactivity";
import {
  createLocalTable,
  createMainActionListener,
  createTable,
  createUrlQuerySync,
  DEFAULT_ITEMS_PER_PAGE,
  warnFieldsDropped,
  warnUnsupportedFilter,
  type ActionResult,
  type PresetConfig as CorePresetConfig,
  type ReactiveTableState,
  type TableOptions,
} from "@atscript/ui-core/table";
import { ref, shallowRef, watch, type Unit } from "@atscript/ui-core/reactivity";
import {
  arraysEqual,
  DEV,
  type ColumnWidthsMap,
  type FieldFilters,
  type RowActionsConfig,
  type TTableActionInfo,
} from "@atscript/ui-table";
import type { SortControl } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import type { QuerySelection } from "@atscript/ui-core/table";
import { useMaybeTableContext, useTableContext } from "./context";
import { useModel } from "./model";
import { nativeOf } from "../events";
import { createOwnRows, useRenderedRows, useRowsAround, viewAhead } from "./own-rows";
import {
  coreOf,
  createTableHandle,
  rowsOf,
  withRows,
  type AsRow,
  type AsTableErrorKind,
  type AsTableHandle,
  type AsTableState,
} from "./table-handle";
import { useCellLocaleRefs } from "./use-cell-locale";
import { useLatest } from "./use-latest";
import { usePresetsApp } from "./presets-app";
import { sameQuery } from "./same-query";

type TableEvent = KeyboardEvent | MouseEvent;

/**
 * The parts of a table an app can hold itself. **None is strictly controlled:** the table owns its
 * state and changes at once, `on…Change` tells after the fact. Ignoring it undoes nothing, and
 * neither does passing the value again that is passed already, or a new array with the same content.
 * To take a change back write it into the table: `table.set({ sorters: before })`, with the handle
 * of `useTable`, also inside of `on…Change`.
 */
export interface TableModelProps {
  /** The applied field filters, by column path. Not strictly controlled, see {@link TableModelProps}. */
  filters?: FieldFilters | undefined;
  /** The filters to start with. */
  defaultFilters?: FieldFilters | undefined;
  /** The filters changed. The table has applied them already: ignoring it undoes nothing. */
  onFiltersChange?: ((filters: FieldFilters) => void) | undefined;
  /** The fields with an input in the filter bar. Not strictly controlled, see {@link TableModelProps}. */
  filterFields?: string[] | undefined;
  /** The filter fields to start with. */
  defaultFilterFields?: string[] | undefined;
  /** The filter fields changed, already: ignoring it undoes nothing. */
  onFilterFieldsChange?: ((fields: string[]) => void) | undefined;
  /** The sorters, the first one first. Not strictly controlled, see {@link TableModelProps}. */
  sorters?: SortControl[] | undefined;
  /** The sorters to start with. */
  defaultSorters?: SortControl[] | undefined;
  /** The sorters changed, already: ignoring it undoes nothing. */
  onSortersChange?: ((sorters: SortControl[]) => void) | undefined;
  /** The paths of the visible columns, in order. Not strictly controlled, see {@link TableModelProps}. */
  columnNames?: string[] | undefined;
  /** The columns to start with. Left out, or empty: every column of the table. */
  defaultColumnNames?: string[] | undefined;
  /** The columns changed, already: also when the table filled them in on load. Ignoring it undoes nothing. */
  onColumnNamesChange?: ((names: string[]) => void) | undefined;
  /** The width of each column, `{ w, d }`: now and by default. Not strictly controlled, see {@link TableModelProps}. */
  columnWidths?: ColumnWidthsMap | undefined;
  /** The widths to start with. */
  defaultColumnWidths?: ColumnWidthsMap | undefined;
  /** The widths changed, already: also when the table worked them out on load. Ignoring it undoes nothing. */
  onColumnWidthsChange?: ((widths: ColumnWidthsMap) => void) | undefined;
  /** The page shown, from 1, and the rows per page. Not strictly controlled, see {@link TableModelProps}. */
  pagination?: PaginationControl | undefined;
  /** The page to start with. Its `itemsPerPage` wins over `limit`. */
  defaultPagination?: PaginationControl | undefined;
  /** The page changed, already: a new filter goes back to the first one. Ignoring it undoes nothing. */
  onPaginationChange?: ((pagination: PaginationControl) => void) | undefined;
  /** The text searched for in the whole table. Not strictly controlled, see {@link TableModelProps}. */
  searchTerm?: string | undefined;
  /** The search text to start with. */
  defaultSearchTerm?: string | undefined;
  /** The search text changed, already: ignoring it undoes nothing. */
  onSearchTermChange?: ((text: string) => void) | undefined;
  /**
   * While a text is searched for, leaves out the user's sorters, so that the best matches come
   * first. A new sorter turns it off for this search. Not strictly controlled, see
   * {@link TableModelProps}.
   */
  ignoreSortersWhenSearched?: boolean | undefined;
  /** Its value to start with, and at each new search. Default `false`. */
  defaultIgnoreSortersWhenSearched?: boolean | undefined;
  /** It changed, already: ignoring it undoes nothing. */
  onIgnoreSortersWhenSearchedChange?: ((ignore: boolean) => void) | undefined;
  /** The selected rows, each as `rowValueFn` gives it. Not strictly controlled, see {@link TableModelProps}. */
  selectedRows?: unknown[] | undefined;
  /** The rows selected to start with. */
  defaultSelectedRows?: unknown[] | undefined;
  /** The selection changed, already: ignoring it undoes nothing. */
  onSelectedRowsChange?: ((rows: unknown[]) => void) | undefined;
  /**
   * The selection of every row that matches the query, or `null`: with `selectAllMatching`. Not
   * strictly controlled, see {@link TableModelProps}.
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

/** Turns on the presets of a table: `preset` of `useTable` or `<AsTableRoot>`. Read once. */
export interface PresetConfig extends OrUndefined<Omit<CorePresetConfig, "draftScope">> {
  /**
   * Whose changes `persistDrafts` keeps in the browser: the id of the signed-in user, so that a
   * shared browser shows nobody those of another. Left out: one entry for all users.
   */
  draftScope?: string | undefined;
}

export interface UseTableOptions extends CoreOptions, TableModelProps {
  /** The table's endpoint, such as `/db/tables/products`. Read once; another table needs another `key`. */
  url?: string | undefined;
  /** Rows the app has already, instead of `url`: no requests. New ones are taken over. Needs `columns`. */
  rows?: AsRow[] | undefined;
  /** The columns of `rows`. Read once. */
  columns?: ColumnDef[] | undefined;
  /** With `rows`: the fields the search text is looked for in. */
  searchPaths?: string[] | undefined;
  /** With `rows`: sorts them by the sorters. Default `true`. */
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
  /** Holds back every request while it is `true`. */
  blockQuery?: boolean | undefined;
  /** Asks for the rows again after an action. Default `true`. */
  refreshOnAction?: boolean | undefined;
  /** Which actions the rows of this screen offer: left out, renamed, or added. */
  rowActions?: RowActionsConfig | undefined;
  /** The table's presets, stored on the server. Read once. */
  preset?: PresetConfig | undefined;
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
   * A request for rows failed: each failure once, also of a block a window table loads. With the
   * kind `"dialog"`: the code of a dialog could not be loaded, so the dialog did not open. The next
   * try asks for it again, but browsers keep the failure of a module: with a bundler that uses
   * those, such as Vite, only loading the page anew helps.
   */
  onError?: ((error: Error, kind: AsTableErrorKind) => void) | undefined;
  /** A row was opened: a double click, or Enter. Without it the row's default action runs. */
  onMainAction?: ((row: AsRow, index: number, event: TableEvent) => void) | undefined;
  /** An action ran or was refused; one of the app (`processor: "custom"`) is run here. */
  onAction?:
    | ((action: TTableActionInfo, ids: unknown[], result: ActionResult, event?: TableEvent) => void)
    | undefined;
}

const sameRows = (a: unknown[], b: unknown[]) => a === b || arraysEqual(a, b);

/**
 * Makes a table and returns its handle, the same object on every render. `<AsTableRoot
 * table={table}>` runs it while it is on the page, and hands it to the components and hooks inside.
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
export function useTable(options: UseTableOptions): AsTableHandle {
  const live = useLive(options);
  const handlers = useLatest(options);
  const texts = useAsUnitTexts();
  const cellLocale = useCellLocaleRefs();
  const presetsApp = usePresetsApp(options.rows ? undefined : options.preset);
  useSetupOnlyCheck(options);

  const models = {
    filters: useModel(
      options.filters,
      () => options.defaultFilters ?? {},
      options.onFiltersChange,
      deepEqual,
    ),
    filterFields: useModel(
      options.filterFields,
      () => options.defaultFilterFields ?? [],
      options.onFilterFieldsChange,
      deepEqual,
    ),
    sorters: useModel(
      options.sorters,
      () => options.defaultSorters ?? [],
      options.onSortersChange,
      deepEqual,
    ),
    columnNames: useModel(
      options.columnNames,
      () => options.defaultColumnNames ?? [],
      options.onColumnNamesChange,
      deepEqual,
    ),
    columnWidths: useModel(
      options.columnWidths,
      () => options.defaultColumnWidths ?? {},
      options.onColumnWidthsChange,
      deepEqual,
    ),
    pagination: useModel(
      options.pagination,
      () =>
        options.defaultPagination ?? {
          page: 1,
          itemsPerPage: options.limit ?? DEFAULT_ITEMS_PER_PAGE,
        },
      options.onPaginationChange,
      deepEqual,
    ),
    searchTerm: useModel(
      options.searchTerm,
      () => options.defaultSearchTerm ?? "",
      options.onSearchTermChange,
      Object.is,
    ),
    ignoreSortersWhenSearched: useModel(
      options.ignoreSortersWhenSearched,
      () => options.defaultIgnoreSortersWhenSearched ?? false,
      options.onIgnoreSortersWhenSearchedChange,
      Object.is,
    ),
  };
  const selectedRows = useModel(
    options.selectedRows,
    () => options.defaultSelectedRows ?? [],
    options.onSelectedRowsChange,
    sameRows,
  );
  const querySelection = useModel<QuerySelection | null>(
    options.querySelection,
    () => options.defaultQuerySelection ?? null,
    options.onQuerySelectionChange,
    deepEqual,
  );

  const syncsUrl = options.onUrlQueryChange !== undefined;
  const urlQuery = useModel(
    syncsUrl ? (options.urlQuery ?? "") : undefined,
    () => "",
    options.onUrlQueryChange,
    sameQuery,
  );

  const [made] = useState(() => {
    const env = { texts, cellLocale, presetsApp, removeIcon: "i-as-trash" };
    const common = {
      limit: options.limit,
      queryOnMount: options.queryOnMount,
      clientFactory: options.clientFactory,
      selectionPersistence: options.selectionPersistence,
      displayColumns: options.displayColumns,
      timeZone: () => live.timeZone,
    };
    const onActionResolved: TableOptions["onActionResolved"] = (action, ids, result, event) =>
      handlers.current.onAction?.(action, ids, result, event && nativeOf(event));

    const reportError = (error: Error, kind: AsTableErrorKind) => {
      const { onError } = handlers.current;
      if (onError) onError(error, kind);
      else console.error(error);
    };

    // Those of the last render; a table made without one keeps its own way.
    const { url, rows, rowValueFn, queryFn, resolveHref } = options;
    const functions: Pick<TableOptions, "rowValueFn" | "resolveHref"> = {
      rowValueFn: rowValueFn && ((row) => (handlers.current.rowValueFn ?? rowValueFn)(row)),
      resolveHref: resolveHref && ((href) => (handlers.current.resolveHref ?? resolveHref)(href)),
    };
    if (rows !== undefined) {
      const source = shallowRef(rows);
      const local = createLocalTable(
        {
          ...common,
          rows: source,
          columns: options.columns ?? [],
          searchPaths: options.searchPaths,
          localSort: options.localSort,
          selection: { rowValueFn: functions.rowValueFn, selectedRows, querySelection },
          model: models,
          actions: { resolveHref: functions.resolveHref, onResolved: onActionResolved },
        },
        env,
      );
      const unit = together(local, policies(local.state, live, handlers));
      const own = createOwnRows(local, source);
      return createTableHandle(
        { state: local.state, unit, client: () => undefined, own },
        reportError,
      );
    }
    if (!url) throw new Error("[react-table] A table needs a `url`, or `rows` with `columns`.");

    const urlQueryReady = ref(!syncsUrl);
    const remote = createTable(
      url,
      {
        ...common,
        ...models,
        selectedRows,
        querySelection,
        ...functions,
        queryFn: queryFn && ((...args) => (handlers.current.queryFn ?? queryFn)(...args)),
        blockSize: options.blockSize,
        dragReleaseDebounceMs: options.dragReleaseDebounceMs,
        metaKey: options.metaKey,
        preset: options.preset,
        urlQuerySync: options.urlQuerySync,
        forceFilters: () => live.forceFilters,
        forceSorters: () => live.forceSorters,
        alwaysSelected: () => live.alwaysSelected,
        weekStart: () => live.weekStart,
        blockQuery: () => live.blockQuery === true,
        refreshOnAction: () => live.refreshOnAction !== false,
        onActionResolved,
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
    const units = [remote, policies(state, live, handlers)];
    if (syncsUrl) units.push(createUrlQuerySync(state, urlQuery, urlQueryReady));
    const { client } = remote;
    return createTableHandle({ state, unit: together(...units), client }, reportError);
  });
  const rows = useRenderedRows(coreOf(made).own, options.rows);
  return useMemo(() => (rows ? withRows(made, rows) : made), [made, rows]);
}

/** What the props say about the rows' actions and the selection, and the listener of the main action. */
function policies(
  state: ReactiveTableState,
  live: UseTableOptions,
  handlers: { readonly current: UseTableOptions },
): Unit {
  const mainAction = createMainActionListener(
    state,
    ({ row, absIndex, event }) => handlers.current.onMainAction?.(row, absIndex, nativeOf(event)),
    () => live.onMainAction !== undefined,
  );
  return together(
    {
      start: () =>
        watch(
          () => live.rowActions,
          (config) => {
            state.rowActions.value = config;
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

const NEEDS_SERVER = ["url", "preset", "queryFn", "onUrlQueryChange"] as const;

function createSetupOnlyCheck(first: UseTableOptions) {
  const warned = new Set<string>();
  if (DEV && first.rows) {
    for (const name of NEEDS_SERVER) {
      if (first[name] === undefined) continue;
      console.warn(`[react-table] \`${name}\` does nothing in a table with \`rows\`.`);
    }
  } else if (DEV && first.urlQuery !== undefined && !first.onUrlQueryChange) {
    console.warn("[react-table] `urlQuery` does nothing without `onUrlQueryChange`.");
  }
  return (now: UseTableOptions) => {
    for (const name of READ_ONCE) {
      if (now[name] === first[name] || warned.has(name)) continue;
      if (contentKey(now[name]) === contentKey(first[name])) continue;
      warned.add(name);
      const what = !FOLLOWED.has(name)
        ? "changed after the table was made; it is read once."
        : first[name]
          ? "is gone, and the table goes on with its first one."
          : "came after the table was made without one, and is not used.";
      console.warn(
        `[react-table] \`${name}\` ${what} Give ` +
          "<AsTableRoot>, or the component that calls `useTable`, another `key` for another table.",
      );
    }
  };
}

/** Functions and columns with render functions are other objects at every render: only their being there counts. */
function contentKey(value: unknown): string {
  if (typeof value === "function") return "function";
  if (Array.isArray(value)) {
    return value.map((c: { key?: string; path?: string }) => c.key ?? c.path).join("\0");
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
  const around = useMaybeTableContext()?.table;
  const handle = table ?? around;
  if (!handle) throw new Error("useTableState needs a table: pass its handle, or call it inside.");
  const { view: now, own } = coreOf(handle);
  const rowsAround = useRowsAround(own);
  const rows = (table && rowsOf(table)) ?? rowsAround;
  const view = useMemo(() => (own && rows ? viewAhead(now, own, rows) : now), [now, own, rows]);
  const read = useCallback(() => (select ? select(view) : { ...view }), [select, view]);
  return useTracked(read);
}

export { useTableContext };
