import { computed, type ComputedRef } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import type { ReactiveTableState } from "./types";

export interface FilterBarOptions {
  /** The fields to show. Default: `state.filterFields`. */
  fields: () => readonly string[] | undefined;
  /** Fields shown in the bar itself; default all. */
  maxVisible: () => number | undefined;
}

/** The filter inputs of a table: the ones in the bar, and the rest. */
export interface FilterBar {
  visible: ComputedRef<ColumnDef[]>;
  overflow: ComputedRef<ColumnDef[]>;
  /** How many of the rest filter the table: what narrows it must not be hidden. */
  activeOverflowCount: ComputedRef<number>;
}

export function createFilterBar(state: ReactiveTableState, opts: FilterBarOptions): FilterBar {
  const byPath = computed(
    () => new Map((state.tableDef.value?.columns ?? []).map((column) => [column.path, column])),
  );
  const columns = computed(() => {
    const out: ColumnDef[] = [];
    for (const path of opts.fields() ?? state.filterFields.value) {
      const column = byPath.value.get(path);
      if (column) out.push(column);
    }
    return out;
  });
  const limit = computed(() => Math.max(0, opts.maxVisible() ?? columns.value.length));
  const overflow = computed(() => columns.value.slice(limit.value));
  return {
    visible: computed(() => columns.value.slice(0, limit.value)),
    overflow,
    activeOverflowCount: computed(
      () => overflow.value.filter((c) => state.filters.value[c.path]?.length).length,
    ),
  };
}
