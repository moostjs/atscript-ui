import { useCallback, useMemo, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { ColumnDef } from "@atscript/ui";
import { useAsUnitTexts } from "@atscript/react-form/locale";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createConditionFormat,
  createDistinctPicker,
  createNavBridge,
  createTableExport,
  createTableFilter,
  createTableRenderer,
  type NavKeyOptions,
  type TableFilterModel,
  type UseTableNavBridgeOptions,
  type UseTableRendererOptions,
} from "@atscript/ui-core/table";
import type { CellTexts, SelectionMode } from "@atscript/ui-table";
import { createCellTexts } from "@atscript/ui-table";
import { computed } from "@atscript/ui-core/reactivity";
import { useCoreState, useMaybeTableContext } from "./context";
import { asCoreEvent } from "../events";
import { setModels, useView, type UnitView } from "./plain";
import { coreOf } from "./table-handle";
import type { AsRow, AsTableHandle } from "./table-types";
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

/** The table's actions and which are running, to build buttons of your own. */
export function useTableActions(table?: Table) {
  return useView(useCoreState("useTableActions", table).actions);
}

/**
 * Exports the rows of the table's query, all pages of it, as the cells show them:
 * `downloadExport(await exportRows({ filename: "orders.csv" }))`.
 */
export function useTableExport(table?: Table) {
  const state = useCoreState("useTableExport", table);
  const [exporter] = useState(() => createTableExport(state));
  return useView(exporter);
}

export interface TableNavBridge {
  /** For the `onKeyDown` of an input: the arrows move the active row, Enter opens it. */
  onKeyDown: (event: KeyboardEvent, options?: NavKeyOptions) => void;
}

/** Lets an input outside the table, such as a search box, move its active row without losing the focus. */
export function useTableNavBridge(
  options: Omit<UseTableNavBridgeOptions, "mode"> & { mode?: SelectionMode } = {},
  table?: Table,
): TableNavBridge {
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
export type TableFilterDraft = UnitView<TableFilterModel>;

/**
 * The filter of one column to edit, for a filter dialog of your own. It starts from the applied
 * filter, and again when `column` is another one.
 */
export function useTableFilter(
  column: ColumnDef | null | undefined,
  table?: Table,
): TableFilterDraft {
  const state = useCoreState("useTableFilter", table);
  const draft = useUnit((live) => createTableFilter(() => live.column, state), { column }, [state]);
  return useView(draft.filter);
}

/** The words of filter chips, as the stock ones have them. */
export function useConditionFormat(
  options: { draft?: boolean } = {},
  table?: Table,
): ReturnType<typeof createConditionFormat> {
  const state = useCoreState("useConditionFormat", table);
  const { draft } = options;
  const [format] = useState(() => createConditionFormat(state, { draft }));
  // Other functions when a text reads differently: what was made with them is made again.
  const source = useMemo(
    () =>
      computed(() => {
        void state.textOptions.value;
        void state.allColumns.value;
        return { ...format };
      }),
    [state, format],
  );
  return useTracked(source);
}

/** A dropdown over the values a column has in the table (`@ui.valueHelp.distinct`); the latest `search` wins. */
export function useDistinctPicker(
  column: ColumnDef,
  options: { limit?: number } = {},
  table?: Table,
) {
  const state = useCoreState("useDistinctPicker", table);
  const { limit } = options;
  const picker = useMemo(
    () => createDistinctPicker(column, state, { limit }),
    [column, state, limit],
  );
  return useView(picker);
}

export interface UseTableRendererProps {
  select: SelectionMode;
  rowActionsColumn?:
    | ReturnType<NonNullable<UseTableRendererOptions["rowActionsColumn"]>>
    | undefined;
  rowDelete?: ReturnType<NonNullable<UseTableRendererOptions["rowDelete"]>> | undefined;
  rowSelectable?: ReturnType<NonNullable<UseTableRendererOptions["rowSelectable"]>> | undefined;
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
export function useTableRenderer(options: UseTableRendererProps, table?: Table): ColumnDef[] {
  const state = useCoreState("useTableRenderer", table);
  const renderer = useUnit(
    (live) =>
      createTableRenderer(state, {
        select: () => live.select,
        rowActionsColumn: () => live.rowActionsColumn,
        rowDelete: () => live.rowDelete,
        rowSelectable: () => live.rowSelectable,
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
