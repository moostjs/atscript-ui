import { useMemo, useState } from "react";
import type { ClientFactory, ColumnDef, ValueHelpInfo, ValuePickerMode } from "@atscript/ui";
import { useSame } from "@atscript/react-form/internal";
import { useLive, useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createFilterValueHelp,
  createMainActionListener,
  createValueHelpTable,
  createValueHelpToolbar,
  openValueHelp,
  type ReactiveTableState,
  type TableEnv,
} from "@atscript/ui-core/table";
import { computed, type Ref } from "@atscript/ui-core/reactivity";
import type { FilterCondition } from "@atscript/ui-table";
import type { FilterExpr } from "@uniqu/core";
import { useCoreState, useMaybeTableContext } from "./context";
import { useView } from "./plain";
import { useTableEnv } from "./table-env";
import { coreOf, createTableHandle } from "./table-handle";
import type { AsRow, AsTableHandle } from "./table-types";
import { modelOf } from "./use-as-dialogs";
import { together } from "./use-table";

export interface UseValueHelpTableOptions {
  /** The scope of the picker, added to every request. Default: the binding's own. */
  filter?: FilterExpr | undefined;
  /** Fields the scope pins to one value: no column for them. Default: the binding's own. */
  pinned?: string[] | undefined;
  /** Text to search for first, when the dictionary can be searched. */
  search?: string | undefined;
  /** Rows per request. Default 100. */
  limit?: number | undefined;
  /** Default: that of the table around, else the app's. */
  clientFactory?: ClientFactory | undefined;
  /** A row was opened: a double click, or Enter. */
  onPick?: ((row: AsRow) => void) | undefined;
}

interface Dictionary {
  info: ValueHelpInfo;
  live: UseValueHelpTableOptions;
  env: TableEnv;
  /** The table around. */
  host: ReactiveTableState | undefined;
  selectedRows?: Ref<unknown[]>;
}

/** The table of a dictionary. It asks for its rows when it is started first. */
function createDictionaryTable({ info, live, env, host, selectedRows }: Dictionary) {
  const { limit, clientFactory } = live;
  const scope = () => ({
    filter: live.filter ?? info.filter,
    pinned: live.pinned ?? info.pinned,
  });
  const dictionary = createValueHelpTable(
    info,
    { scope, clientFactory, limit, selectionPersistence: "persist", selectedRows },
    { ...env, host },
  );
  const { state, client } = dictionary.table;
  let opened = false;
  const opener = {
    start() {
      if (!opened) {
        opened = true;
        const { open, columns } = dictionary;
        void openValueHelp({ open, columns, state }, live.search);
      }
      return () => {};
    },
  };
  const picking = createMainActionListener(
    state,
    ({ row }) => live.onPick?.(row),
    () => live.onPick !== undefined,
  );
  return { state, client, unit: together(dictionary, opener, picking) };
}

/**
 * The rows of a dictionary (`@ui.valueHelp`, a foreign key) as a table to pick from, with the
 * columns the model gives it: `<AsTableRoot table={useValueHelpTable(info)}>`. `info` is read
 * once.
 */
export function useValueHelpTable(
  info: ValueHelpInfo,
  options: UseValueHelpTableOptions = {},
): AsTableHandle {
  const env = useTableEnv();
  const filter = useSame(options.filter);
  const pinned = useSame(options.pinned);
  const live = useLive({ ...options, filter, pinned });
  const around = useMaybeTableContext()?.table;
  const [table] = useState(() => {
    const host = around && coreOf(around).state;
    const make = () => createDictionaryTable({ info, live, env, host });
    return createTableHandle(make(), undefined, make);
  });
  return table;
}

export interface UseAsFilterValuesOptions {
  column: ColumnDef;
  /** The picked values, as conditions. */
  value: FilterCondition[];
  onChange: (picked: FilterCondition[]) => void;
}

export interface UseAsFilterValuesReturn {
  /** The values, for `<AsTableRoot table={table}>`. Its selected rows are the picked ones. */
  table: AsTableHandle;
  /** They are the rows of a dictionary, with its columns. */
  isDictionary: boolean;
  /**
   * Picks each value of a text pasted into the search box, and empties the box; `false`: it is one
   * value, to search for.
   */
  paste: (text: string) => boolean;
  /** What the last paste did, in words. */
  pasteNote: string | undefined;
}

/**
 * The values of a column as a table to pick from, for its filter: a dictionary's rows, the
 * column's options, or the values it has. The selected rows are the picked values. `column` is
 * read once.
 */
export function useAsFilterValues(
  options: UseAsFilterValuesOptions,
  table?: AsTableHandle,
): UseAsFilterValuesReturn {
  const host = useCoreState("useAsFilterValues", table);
  const env = useTableEnv();
  const live = useLive({ ...options, value: useSame(options.value) });
  const [values] = useState(() => {
    const picker = createFilterValueHelp(options.column, modelOf(live), host, env);
    const { info, selection } = picker;
    const own = info
      ? createDictionaryTable({ info, live: {}, env, host, selectedRows: selection })
      : { state: picker.table!.state, client: () => undefined, unit: { start: () => () => {} } };
    return {
      isDictionary: !!info,
      table: createTableHandle({ ...own, unit: together(picker, own.unit) }),
      note: picker.pasteNote,
      paste: (text: string) =>
        picker.paste(text, (search) => {
          own.state.searchTerm.value = search;
        }),
    };
  });
  const { note, ...view } = values;
  return { ...view, pasteNote: useTracked(note) };
}

export interface UseAsValueHelpToolbarReturn {
  /** The rows can be searched. */
  searchable: boolean;
  /** Show the filter bar: at first only when there is no search. */
  showFilters: boolean;
  hasFilterFields: boolean;
  hasActiveFilters: boolean;
  /** How many rows there are, `"100+"` when there are more; `undefined` before the first answer. */
  recordCount: string | number | undefined;
  set: (values: { showFilters?: boolean | undefined }) => void;
}

/** What is around the rows of a table to pick from: its search, its filters, how many there are. */
export function useAsValueHelpToolbar(table?: AsTableHandle): UseAsValueHelpToolbarReturn {
  const state = useCoreState("useAsValueHelpToolbar", table);
  const toolbar = useUnit(() => createValueHelpToolbar(state), {}, [state]);
  return useView(toolbar);
}

export interface UseAsValuePickerReturn {
  /** Where the values come from; `undefined`: there are none to pick from. */
  mode: ValuePickerMode | undefined;
  /** The column to pick with, `null` without one. */
  column: ColumnDef | null;
}

/** The values there are to pick from for a column. */
export function useAsValuePicker(
  column: ColumnDef | null,
  table?: AsTableHandle,
): UseAsValuePickerReturn {
  const { valuePickers } = useCoreState("useAsValuePicker", table);
  const source = useMemo(
    () => ({
      mode: computed(() => (column ? valuePickers.mode(column) : undefined)),
      column: computed(() => (column ? valuePickers.boundColumn(column) : null)),
    }),
    [valuePickers, column],
  );
  return { mode: useTracked(source.mode), column: useTracked(source.column) };
}
