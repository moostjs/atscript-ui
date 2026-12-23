import { arraysEqual } from "@atscript/ui-table";
import { startUnits } from "../units";
import { computed, watch, toValue, type ComputedRef, type Unit } from "../reactivity";
import { createTableSelection, type SelectionPersistence } from "./selection-persistence";
import {
  createStaticTableCore,
  type CreateStaticTableStateOptions,
  type StaticTableCore,
  type TableEnv,
} from "./table-state";

type Row = Record<string, unknown>;

/** The options of a table over rows the app already has. */
export interface LocalTableOptions extends CreateStaticTableStateOptions {
  /** See `TableOptions.selectionPersistence`. */
  selectionPersistence?: SelectionPersistence;
}

/** What a table shows of its rows. */
export interface LocalRows {
  /** All it lists: searched, and in the order of the sorters. */
  list: Row[];
  /**
   * The loaded ones: those of the page, in a window table of the blocks in view. The array of
   * `state.results`, when these are the same rows.
   */
  page: Row[];
}

export interface LocalTable extends StaticTableCore {
  /**
   * What the table would show now if `rows` were its rows. Changes nothing, and gives the same
   * arrays until something else does. `undefined` before the first query has brought rows.
   */
  preview: (rows: Row[]) => LocalRows | undefined;
  /**
   * Shows what `rows` of the options has now, at once: for one who cannot wait for the watcher to
   * see it. Nothing happens before the first query has brought rows.
   */
  refresh: () => void;
}

/**
 * A table over rows the app already has (`opts.rows`, read live): no client, no `/meta`. New
 * rows run the local query again; search, sorters and the page stay.
 */
export function createLocalTable(opts: LocalTableOptions, env: TableEnv): LocalTable {
  const table = createStaticTableCore(opts, env);
  const { state, internals, matching } = table;
  let seen: Row[] | undefined;
  const units: Unit[] = [
    table,
    createTableSelection(state, { mode: opts.selectionPersistence ?? "trim" }),
    {
      start: () =>
        watch(
          () => toValue(opts.rows),
          (rows) => {
            const replaced = seen !== undefined && rows !== seen;
            seen = rows;
            if (replaced) state.query({ silent: true });
          },
          { immediate: true },
        ),
    },
  ];

  const previews = new WeakMap<Row[], ComputedRef<LocalRows>>();
  function preview(rows: Row[]): LocalRows | undefined {
    if (!internals.hasRows()) return undefined;
    let shown = previews.get(rows);
    if (!shown) {
      shown = computed(() => {
        const list = matching(rows);
        const { start, end } = internals.partOf(list.length);
        const page = list.slice(start, end);
        const { value: results } = state.results;
        return { list, page: arraysEqual(page, results) ? results : page };
      });
      previews.set(rows, shown);
    }
    return shown.value;
  }
  return {
    ...table,
    start: () => startUnits(units),
    preview,
    refresh() {
      const rows = toValue(opts.rows);
      const next = preview(rows);
      if (!next) return;
      seen = rows;
      internals.replaceRows(next.list, next.page);
    },
  };
}
