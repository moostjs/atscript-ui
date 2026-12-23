import {
  computed,
  reactive,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
  type ShallowRef,
  type Unit,
} from "../reactivity";
import type { ColumnDef, SortControl } from "@atscript/ui";
import { arraysEqual, isColumnFilterable, sortersEqual } from "@atscript/ui-table";
import { createSeedOnOpen } from "./seed-on-open";
import type { ReactiveTableState } from "./types";

/** What the active tab of the settings dialog says about its list, as codes of UI texts. */
export interface ConfigSummary {
  /** Chosen, */
  count: number;
  /** and to choose from. */
  total: number;
  text: string;
  hint: string;
}

/**
 * The table's settings dialog (`state.configDialogOpen`, `state.configTab`): copies of the visible
 * columns, the filter inputs and the sorters, taken at each opening. `apply()` writes the changed
 * ones to the table's models.
 */
export interface ConfigDraft extends Unit {
  columns: ShallowRef<string[]>;
  filters: ShallowRef<string[]>;
  sorters: ShallowRef<SortControl[]>;
  filterableColumns: ComputedRef<ColumnDef[]>;
  summary: ComputedRef<ConfigSummary>;
  apply: () => void;
  cancel: () => void;
}

export function createConfigDraft(state: ReactiveTableState): ConfigDraft {
  const columnsNow = () => [...state.columnNames.value];
  const filtersNow = () => [...state.filterFields.value];
  const sortersNow = () =>
    state.sorters.value.map(({ field, direction }) => ({ field, direction }));
  // Made for a dialog that is open already: whoever reads it before the start finds the copies.
  const isOpen = state.configDialogOpen.value;
  const columns = shallowRef(isOpen ? columnsNow() : []);
  const filters = shallowRef(isOpen ? filtersNow() : []);
  const sorters = shallowRef(isOpen ? sortersNow() : []);
  const filterableColumns = computed(() => state.allColumns.value.filter(isColumnFilterable));

  const summary = computed<ConfigSummary>(() => {
    switch (state.configTab.value) {
      case "columns":
        return {
          count: columns.value.length,
          total: state.allColumns.value.length,
          text: "UI_TABLE_COLUMNS_VISIBLE",
          hint: "UI_TABLE_COLUMNS_HINT",
        };
      case "filters":
        return {
          count: filters.value.length,
          total: filterableColumns.value.length,
          text: "UI_TABLE_FILTERS_SHOWN",
          hint: "UI_TABLE_FILTERS_HINT",
        };
      default:
        return {
          count: sorters.value.length,
          total: state.sortableColumns.value.length,
          text: "UI_TABLE_SORTERS_ACTIVE",
          hint: "UI_TABLE_SORTERS_HINT",
        };
    }
  });

  const seed = createSeedOnOpen(
    () => state.configDialogOpen.value,
    () => {
      columns.value = columnsNow();
      filters.value = filtersNow();
      sorters.value = sortersNow();
    },
  );
  const cancel = () => {
    state.configDialogOpen.value = false;
  };
  return {
    columns,
    filters,
    sorters,
    filterableColumns,
    summary,
    apply() {
      if (!arraysEqual(state.columnNames.value, columns.value)) {
        state.columnNames.value = columns.value;
      }
      if (!arraysEqual(state.filterFields.value, filters.value)) {
        state.filterFields.value = filters.value;
      }
      if (!sortersEqual(state.sorters.value, sorters.value)) state.sorters.value = sorters.value;
      cancel();
    },
    cancel,
    start: () => seed.start(),
  };
}

export interface SorterListOptions {
  /** The user's sorters, read at the creation and written at each change. */
  model: Ref<SortControl[]>;
  /** The app's sorters: shown first and locked, never written to `model`. */
  forceSorters: () => readonly SortControl[] | undefined;
}

/** The sorters of a table to edit: which fields, in which order and direction. */
export interface SorterList {
  /** The fields, the app's first. */
  selected: Ref<string[]>;
  setSelected: (fields: string[]) => void;
  /** Fields the user cannot change. */
  forced: ComputedRef<string[] | undefined>;
  isForced: (field: string) => boolean;
  directionOf: (field: string) => "asc" | "desc";
  setDirection: (field: string, direction: "asc" | "desc") => void;
  /** Its place among the sorters, from 1; `null`: not sorted by. */
  priorityOf: (field: string) => number | null;
}

export function createSorterList({ model, forceSorters }: SorterListOptions): SorterList {
  const own = forceSorters() ?? [];
  const locked = new Set(own.map((s) => s.field));
  const selected = ref([...new Set([...own, ...model.value].map((s) => s.field))]);
  const directions = reactive(
    new Map([...model.value, ...own].map((s) => [s.field, s.direction] as const)),
  );
  const directionOf = (field: string) => directions.get(field) ?? "asc";

  function commit() {
    model.value = selected.value
      .filter((field) => !locked.has(field))
      .map((field) => ({ field, direction: directionOf(field) }));
  }
  return {
    selected,
    setSelected(fields) {
      selected.value = fields;
      commit();
    },
    forced: computed(() => forceSorters()?.map((s) => s.field)),
    isForced: (field) => locked.has(field),
    directionOf,
    setDirection(field, direction) {
      if (locked.has(field) || directions.get(field) === direction) return;
      directions.set(field, direction);
      commit();
    },
    priorityOf(field) {
      const at = selected.value.indexOf(field);
      return at < 0 ? null : at + 1;
    },
  };
}
