import { computed, ref, watch, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { ColumnDef, ValueHelpInfo } from "@atscript/ui";
import {
  filledFilterCount,
  isSimpleEq,
  isColumnFilterable,
  pickedConditions,
  pickedValues,
  sameColumnSet,
  type FilterCondition,
} from "@atscript/ui-table";
import { createWatcher, startUnits } from "../units";
import { optionRows, valueColumn } from "./distinct-picker";
import { createStaticTableCore, type TableCore, type TableEnv } from "./table-state";
import { createDraftPaste } from "./filter-paste";
import type { ReactiveTableState } from "./types";
import { VALUE_HELP_PAGE_SIZE, type ValueHelpTable } from "./value-help-table";

/**
 * The values tab of the filter dialog: a table to pick a column's values from. `selection` holds
 * the picked values, and follows `picked` both ways while started.
 */
export interface FilterValueHelp extends Unit {
  /** The dictionary to list, with `selection` as the selected rows of its table. */
  info: ValueHelpInfo | undefined;
  /** The table of the column's options or distinct values; none for a dictionary. */
  table: TableCore | undefined;
  selection: Ref<unknown[]>;
  /**
   * Picks each value of a text pasted into the search box, and empties the box (`setSearch`);
   * `false`: it is one value, to search for.
   */
  paste: (text: string, setSearch: (text: string) => void) => boolean;
  /** What the last paste did, in words. */
  pasteNote: ComputedRef<string | undefined>;
}

export function createFilterValueHelp(
  column: ColumnDef,
  picked: Ref<FilterCondition[]>,
  /** The table the dialog belongs to. */
  host: ReactiveTableState,
  env: TableEnv,
): FilterValueHelp {
  const { t } = env.texts;
  const mode = host.valuePickers.mode(column);
  const selection = ref<unknown[]>(pickedValues(column, picked.value));

  let table: TableCore | undefined;
  if (mode === "distinct" || mode === "options") {
    const distinct = mode === "distinct" ? host.valuePickers.distinctPager(column) : undefined;
    table = createStaticTableCore(
      {
        rows: distinct ? [] : optionRows(column),
        columns: [valueColumn(!distinct, t)],
        searchPaths: ["__label"],
        selection: { rowValueFn: (row) => row.__value, selectedRows: selection },
        ...(distinct && {
          // A page is a block of the window, so the next block is the next page.
          limit: VALUE_HELP_PAGE_SIZE,
          remote: ({ searchTerm }, page, size) => distinct(searchTerm, page, size),
        }),
      },
      env,
    );
  }

  const pasting = createDraftPaste(() => column, host);
  const same = () => sameColumnSet(pickedValues(column, picked.value), selection.value);
  const units: Unit[] = [
    createWatcher(selection, (values) => {
      if (!same()) picked.value = pickedConditions(values);
    }),
    createWatcher(picked, (conditions) => {
      if (!same()) selection.value = pickedValues(column, conditions);
    }),
  ];
  if (table) units.unshift(table);
  return {
    info: mode === "dictionary" ? column.valueHelpInfo : undefined,
    table,
    selection,
    pasteNote: pasting.pasteNote,
    paste(text, setSearch) {
      const applied = host.filters.value[column.path] ?? [];
      return pasting.paste(text, {
        type: "eq",
        own: () => picked.value,
        whole: (next) => [...next, ...applied.filter((c) => !isSimpleEq(c))],
        write(next) {
          picked.value = next;
          setSearch("");
        },
        one: setSearch,
      });
    },
    start: () => startUnits(units),
  };
}

/**
 * Opens a dictionary as a full table: its columns, a filter input for each that can be filtered,
 * the search text when it can be searched, then one request.
 */
export async function openValueHelp(
  dictionary: Pick<ValueHelpTable, "open" | "columns"> & { state: ReactiveTableState },
  search?: string,
): Promise<void> {
  if (!(await dictionary.open())) return;
  const { state } = dictionary;
  if (state.filterFields.value.length === 0) {
    state.filterFields.value = dictionary.columns.value
      .filter(isColumnFilterable)
      .map((c) => c.path);
  }
  if (search && state.tableDef.value?.searchable) state.searchTerm.value = search;
  state.query();
}

/** What is around the rows of a value-help table: the search box, its filters, the count. */
export interface ValueHelpToolbar extends Unit {
  searchable: ComputedRef<boolean>;
  /** Shown at first only when there is no search; the user may change it. */
  showFilters: Ref<boolean>;
  hasFilterFields: ComputedRef<boolean>;
  hasActiveFilters: ComputedRef<boolean>;
  /** `"100+"` when the source gives no total; `undefined` before the first answer. */
  recordCount: ComputedRef<number | string | undefined>;
}

export function createValueHelpToolbar(state: ReactiveTableState): ValueHelpToolbar {
  const searchable = computed(() => !!state.tableDef.value?.searchable);
  const showFilters = ref(!searchable.value);
  let seen = searchable.value;
  return {
    searchable,
    showFilters,
    hasFilterFields: computed(() => state.filterFields.value.length > 0),
    hasActiveFilters: computed(
      () => filledFilterCount(state.filters.value) > 0 || state.residualFilters.value.length > 0,
    ),
    recordCount: computed(() => {
      if (state.loading.value) return undefined;
      const count = state.totalCount.value;
      return state.totalCountKnown.value ? count : `${count - 1}+`;
    }),
    start: () =>
      watch(
        searchable,
        (now) => {
          if (now !== seen) showFilters.value = !now;
          seen = now;
        },
        { immediate: true },
      ),
  };
}
