import { startUnits } from "../units";
import { watch, toValue, type Unit } from "../reactivity";
import { createTableSelection, type SelectionPersistence } from "./selection-persistence";
import {
  createStaticTableCore,
  type CreateStaticTableStateOptions,
  type TableCore,
  type TableEnv,
} from "./table-state";

/** The options of a table over rows the app already has. */
export interface LocalTableOptions extends CreateStaticTableStateOptions {
  /** See `TableOptions.selectionPersistence`. */
  selectionPersistence?: SelectionPersistence;
}

/**
 * A table over rows the app already has (`opts.rows`, read live): no client, no `/meta`. New
 * rows run the local query again; search, sorters and the page stay.
 */
export function createLocalTable(opts: LocalTableOptions, env: TableEnv): TableCore {
  const table = createStaticTableCore(opts, env);
  const { state } = table;
  let seen: Record<string, unknown>[] | undefined;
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
  return { ...table, start: () => startUnits(units) };
}
