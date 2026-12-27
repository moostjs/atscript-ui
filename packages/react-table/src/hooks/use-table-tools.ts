import { use, useCallback, useMemo, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { ColumnDef, ValuePickerMode } from "@atscript/ui";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import { computed } from "@atscript/ui-core/reactivity";
import {
  createConditionFormat,
  createDistinctPicker,
  createNavBridge,
  createTableExport,
  createTableFilter,
  createTableRenderer,
  keepStatus,
  type ExportProgress,
  type ExportResult,
  type ExportRowsOptions,
  type NavKeyOptions,
  type UiStatusInfo,
} from "@atscript/ui-core/table";
import type {
  CellTexts,
  ColumnFilterType,
  FilterCondition,
  FilterConditionType,
  SelectionMode,
  TemporalShortcut,
} from "@atscript/ui-table";
import { createCellTexts } from "@atscript/ui-table";
import {
  CellStatusContext,
  useCore,
  useCoreState,
  useMaybeTableContext,
  useRequiredContext,
} from "./context";
import { asCoreEvent, forReact } from "../events";
import { setModels, useView } from "./plain";
import {
  followCellStatus,
  followSelectable,
  gridFunctionsOf,
  useRowFunctions,
} from "./row-functions";
import { coreOf } from "./table-handle";
import type {
  AsRow,
  AsTableActionsHandle,
  AsTableActionsState,
  AsTableHandle,
} from "./table-types";
import { useGridOptions, useRowsOfGrid, type AsGridOptions } from "./use-as-grid";
import { useCellLocaleRefs } from "./use-cell-locale";
import { useLatest } from "./use-latest";

/** Every hook here takes the table's handle as `table`; left out, the table around the component. */
type Table = AsTableHandle | undefined;

export interface UseTableSearchReturn {
  searchTerm: string;
  setSearchTerm: (text: string) => void;
  /** For a search input: `<input {...search.inputProps} />`. */
  inputProps: { value: string; onChange: (event: ChangeEvent<HTMLInputElement>) => void };
}

/** The search text of the table, for an input. The table searches when the typing has paused. */
export function useTableSearch(table?: Table): UseTableSearchReturn {
  const state = useCoreState("useTableSearch", table);
  const searchTerm = useTracked(state.searchTerm);
  const setSearchTerm = useCallback(
    (text: string) => setModels(state, { searchTerm: text }),
    [state],
  );
  return {
    searchTerm,
    setSearchTerm,
    inputProps: {
      value: searchTerm,
      onChange: (event) => setSearchTerm(event.currentTarget.value),
    },
  };
}

export interface UseTableActionsReturn
  extends Omit<AsTableActionsState, "href">, AsTableActionsHandle {}

/** The table's actions and which are running, to build buttons of your own. */
export function useTableActions(table?: Table): UseTableActionsReturn {
  return forReact(useView(useCoreState("useTableActions", table).actions, [], ["href"]));
}

export interface UseTableExportReturn {
  /**
   * Reads all pages of the query. One run at a time: another one before its end fails. A `format` that
   * is written there says what the result has: `rows`, `csv` or `file`.
   */
  exportRows: {
    <F extends ExportResult["format"]>(
      options: ExportRowsOptions & { format: F },
    ): Promise<Extract<ExportResult, { format: F }>>;
    (options?: ExportRowsOptions): Promise<ExportResult>;
  };
  exporting: boolean;
  /** Of the run, `null` while there is none. */
  progress: ExportProgress | null;
}

/**
 * Exports the rows of the table's query, all pages of it, as the cells show them:
 * `downloadExport(await exportRows({ filename: "orders.csv" }))`.
 */
export function useTableExport(table?: Table): UseTableExportReturn {
  const state = useCoreState("useTableExport", table);
  const [exporter] = useState(() => createTableExport(state));
  return useView(exporter);
}

export interface UseTableNavBridgeOptions extends OrUndefined<Omit<NavKeyOptions, "mode">> {
  /** How the table selects rows (`select`), which decides what Enter does. Default `"none"`. */
  mode?: SelectionMode | undefined;
}

export interface UseTableNavBridgeReturn {
  /** For the `onKeyDown` of an input: the arrows move the active row, Enter opens it. */
  onKeyDown: (event: KeyboardEvent, options?: NavKeyOptions) => void;
}

/** Lets an input outside the table, such as a search box, move its active row without losing the focus. */
export function useTableNavBridge(
  options: UseTableNavBridgeOptions = {},
  table?: Table,
): UseTableNavBridgeReturn {
  const state = useCoreState("useTableNavBridge", table);
  const latest = useLatest(options);
  return useMemo(() => {
    const bridge = createNavBridge(state);
    return {
      onKeyDown: (event, own) =>
        bridge.onKeydown(asCoreEvent(event), { ...latest.current, ...own }),
    };
  }, [state, latest]);
}

/** A column's filter being edited: a copy of the applied one, which `apply()` writes. */
export interface UseTableFilterReturn {
  /** The column as its inputs read values: pass it to them. */
  column: ColumnDef | undefined;
  /** What the column is filtered by; `undefined` without a column. */
  filterType: ColumnFilterType | undefined;
  /** The conditions there are for it, and the one a new condition starts with. */
  availableConditions: readonly FilterConditionType[];
  defaultCondition: FilterConditionType;
  /**
   * What to do before the column takes a value: amounts stored in the smallest unit of a currency
   * per row (`@db.amount.minor.ref`) need rows in one currency.
   */
  hint: string | undefined;
  /** For dates: `today`, `last 7 days`. */
  shortcuts: TemporalShortcut[];
  /** Where the values to pick from come from; `undefined`: there are none. */
  pickerMode: ValuePickerMode | undefined;
  /** The picked values, as conditions. */
  picked: FilterCondition[];
  /** The conditions typed by hand. */
  conditions: FilterCondition[];
  /** How many of those have a value. */
  filledCount: number;
  addCondition: () => void;
  removeCondition: (index: number) => void;
  updateCondition: (index: number, update: Partial<FilterCondition>) => void;
  applyShortcut: (shortcut: TemporalShortcut) => void;
  /**
   * Adds each value of a pasted text (cells of a spreadsheet, a list) to the condition at `index`,
   * when that is an "equals" or a "not equals"; `false`: it is one value, for the browser to paste.
   */
  paste: (index: number, text: string) => boolean;
  /** What the last paste did, in words. */
  pasteNote: string | undefined;
  /** Goes back to the applied filter. */
  reset: () => void;
  /** Empties the copy. */
  clear: () => void;
  apply: () => void;
  set: (values: {
    picked?: FilterCondition[] | undefined;
    conditions?: FilterCondition[] | undefined;
  }) => void;
}

/**
 * The filter of one column to edit, for a filter dialog of your own. It starts from the applied
 * filter, and again when `column` is another one.
 */
export function useTableFilter(
  column: ColumnDef | null | undefined,
  table?: Table,
): UseTableFilterReturn {
  const state = useCoreState("useTableFilter", table);
  const draft = useUnit((live) => createTableFilter(() => live.column, state), { column }, [state]);
  return useView(draft.filter);
}

export interface UseConditionFormatOptions {
  /** For a filter being edited: shows the texts that are known, and asks for no other. */
  draft?: boolean | undefined;
}

export interface UseConditionFormatReturn {
  /** One condition of a column as a chip says it. */
  formatCondition: (column: ColumnDef | null | undefined, condition: FilterCondition) => string;
  /** One value of a column: a code with its text, a date in words; `undefined`: as it is. */
  formatValue: (path: string, value: unknown) => string | undefined;
  /** The label of a column. */
  labelOf: (path: string) => string | undefined;
}

/**
 * The words of filter chips, as the stock ones have them. The text of a code may arrive later: call
 * the functions in `useTracked` of `@atscript/react-form` to follow it.
 */
export function useConditionFormat(
  options: UseConditionFormatOptions = {},
  table?: Table,
): UseConditionFormatReturn {
  const state = useCoreState("useConditionFormat", table);
  const { draft } = options;
  const [format] = useState(() => ({
    ...createConditionFormat(state, { draft }),
    // What they read: they are others when one of these is.
    columns: state.allColumns,
    texts: state.textOptions,
    filters: state.filters,
  }));
  return useView(format, ["formatCondition", "formatValue", "labelOf"]);
}

export interface UseDistinctPickerOptions {
  /** Rows per request. */
  limit?: number | undefined;
}

export interface UseDistinctPickerReturn {
  /** Rows with the column's values. */
  results: AsRow[];
  /** There are more than those. */
  more: boolean;
  querying: boolean;
  queryError: Error | null;
  search: (text: string) => Promise<void>;
}

/** A dropdown over the values a column has in the table (`@ui.valueHelp.distinct`); the latest `search` wins. */
export function useDistinctPicker(
  column: ColumnDef,
  options: UseDistinctPickerOptions = {},
  table?: Table,
): UseDistinctPickerReturn {
  const state = useCoreState("useDistinctPicker", table);
  const { limit } = options;
  const picker = useMemo(
    () => createDistinctPicker(column, state, { limit }),
    [column, state, limit],
  );
  return useView(picker);
}

export interface UseTableRendererOptions extends Pick<
  AsGridOptions,
  "rowActionsColumn" | "rowDelete" | "rowSelectable" | "cellStatus" | "quickView"
> {
  select: SelectionMode;
  /** Other columns than the table's own. */
  columns?: ColumnDef[] | undefined;
  /** The rows are loaded as they scroll into view, by their place in the whole table. Read once. */
  window?: boolean | undefined;
}

/**
 * What a component that renders the rows has to tell the table: one per table. Returns the
 * columns to render, with the one for the rows' actions when it is asked for. `<AsTable>` and
 * `<AsWindowTable>` do it themselves.
 */
export function useTableRenderer(given: UseTableRendererOptions, table?: Table): ColumnDef[] {
  const options = useGridOptions(given);
  const { state, own } = useCore("useTableRenderer", table);
  const functions = useRowFunctions(gridFunctionsOf(options));
  useRowsOfGrid(functions, options, own, table);
  const renderer = useUnit(
    (live) =>
      createTableRenderer(state, {
        select: () => live.select,
        rowActionsColumn: () => live.rowActionsColumn,
        rowDelete: () => live.rowDelete,
        rowSelectable: () => followSelectable(functions, live, state),
        cellStatus: () => followCellStatus(functions, live),
        quickView: () => live.quickView,
        columns: () => live.columns,
        window: options.window,
      }),
    options,
    [state],
  );
  return useTracked(renderer.columns);
}

/** The functions of the text of a cell, of the table around or by themselves. */
export function useCellTextSource(): CellTexts {
  const context = useMaybeTableContext();
  const { locale, timezone } = useCellLocaleRefs();
  const { t } = useAsUnitTexts();
  const state = context && coreOf(context.table).state;
  return useMemo(
    () =>
      state
        ? { cellText: state.cellText, cellItems: state.cellItems }
        : createCellTexts(() => ({ locale: locale.value, timeZone: timezone.value, t })),
    [state, locale, timezone, t],
  );
}

/**
 * The text our cells show for a column of a row: an option's label, a code with its name, a number
 * or a date in the user's language. It changes when a name arrives from its dictionary. For a cell
 * component of your own.
 */
export function useCellText(row: AsRow, column: ColumnDef): string {
  const { cellText } = useCellTextSource();
  return useTracked(useCallback(() => cellText(row, column), [cellText, row, column]));
}

/** The texts of the items of a cell with a list; `undefined` when they are no texts or numbers. */
export function useCellItems(row: AsRow, column: ColumnDef): string[] | undefined {
  const { cellItems } = useCellTextSource();
  return useTracked(useCallback(() => cellItems(row, column), [cellItems, row, column]));
}

/**
 * What `cellStatus` of the table around says of a column of a row: its status, with the text when it
 * has one. Our cells show it by themselves; this is for a cell of your own.
 */
export function useCellStatus(row: AsRow, column: ColumnDef): UiStatusInfo | undefined {
  const { state } = coreOf(useRequiredContext("useCellStatus").table);
  const ask = use(CellStatusContext) ?? state.cellStatus;
  const status = useMemo(
    () => computed<UiStatusInfo | undefined>((before) => keepStatus(before, ask(row, column))),
    [ask, row, column],
  );
  return useTracked(status);
}
