import {
  computed,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
  type ShallowRef,
  type Unit,
} from "../reactivity";
import type { ColumnDef, SortControl } from "@atscript/ui";
import {
  arraysEqual,
  isColumnFilterable,
  sortersEqual,
  type TableGrouping,
} from "@atscript/ui-table";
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
 * columns, the filter inputs, the sorters and the grouping, taken at each opening. `apply()` writes the changed
 * ones to the table's models.
 */
export interface ConfigDraft extends Unit {
  columns: ShallowRef<string[]>;
  filters: ShallowRef<string[]>;
  sorters: ShallowRef<SortControl[]>;
  /** For `createGroupingLists`; `null` on a table without a grouping, which has no tab for it. */
  grouping: ShallowRef<TableGrouping | null>;
  /** Which of its two lists the tab "groups" shows; `summary` goes by it. */
  groupingPart: Ref<"by" | "totals">;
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
  // The state replaces its grouping as a whole.
  const grouping = shallowRef(isOpen ? state.grouping.value : null);
  const groupingPart = ref<"by" | "totals">("by");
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
      case "groups": {
        const { by = [], totals = [] } = grouping.value ?? {};
        if (groupingPart.value === "totals") {
          return {
            count: totals.length,
            total: state.grouped.offered.value.all.length,
            text: "UI_GROUP_TOTALS_CHOSEN",
            hint: "UI_GROUP_TOTALS_HINT",
          };
        }
        // A field with two periods stands in the list twice.
        const again = by.length - new Set(by.map((level) => level.field)).size;
        return {
          count: by.length,
          total: state.dimensions.value.length + again,
          text: "UI_GROUP_BY_CHOSEN",
          hint: "UI_GROUP_BY_HINT",
        };
      }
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
      grouping.value = state.grouping.value;
    },
  );
  const cancel = () => {
    state.configDialogOpen.value = false;
  };
  return {
    columns,
    filters,
    sorters,
    grouping,
    groupingPart,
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
      // The same one again is no change.
      if (grouping.value) state.grouping.value = grouping.value;
      cancel();
    },
    cancel,
    start: () => seed.start(),
  };
}

export interface SorterListOptions {
  /** The user's sorters, written at each change. The list follows it. */
  model: Ref<SortControl[]>;
  /** The app's sorters: shown first and locked, never written to `model`. */
  forceSorters: () => readonly SortControl[] | undefined;
}

/** The sorters of a table to edit: which fields, in which order and direction. */
export interface SorterList {
  /** The fields, the app's first. Written, it does what `setSelected` does. */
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
  const locked = new Map(own.map((s) => [s.field, s.direction]));
  /** The order the user made, with the app's fields in it: `model` does not have those. */
  const arranged = shallowRef<string[]>([]);
  const isOwn = (field: string) => !locked.has(field);
  const selected = computed({
    get() {
      const fields = [...new Set(model.value.map((s) => s.field).filter(isOwn))];
      // Written from elsewhere, such as emptied, the model has other fields than the arrangement.
      return arraysEqual(arranged.value.filter(isOwn), fields) && arranged.value.length > 0
        ? arranged.value
        : [...locked.keys(), ...fields];
    },
    set: setSelected,
  });
  /** Of the fields taken out: chosen again, they are sorted as before. */
  const last = new Map<string, "asc" | "desc">();
  const directionOf = (field: string) =>
    locked.get(field) ??
    model.value.find((s) => s.field === field)?.direction ??
    last.get(field) ??
    "asc";
  function setSelected(fields: string[]) {
    for (const { field, direction } of model.value) last.set(field, direction);
    const next = fields.filter(isOwn).map((field) => ({ field, direction: directionOf(field) }));
    arranged.value = fields;
    model.value = next;
  }
  return {
    selected,
    setSelected,
    forced: computed(() => forceSorters()?.map((s) => s.field)),
    isForced: (field) => locked.has(field),
    directionOf,
    setDirection(field, direction) {
      if (locked.has(field) || directionOf(field) === direction) return;
      last.set(field, direction);
      model.value = model.value.map((s) => (s.field === field ? { field, direction } : s));
    },
    priorityOf(field) {
      const at = selected.value.indexOf(field);
      return at < 0 ? null : at + 1;
    },
  };
}
