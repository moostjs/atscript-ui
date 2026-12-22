import { createTableSelection, type SelectionPersistence } from "@atscript/ui-core/table";
import type { ReactiveTableState } from "../types";

export type { SelectionPersistence } from "@atscript/ui-core/table";

/**
 * Wires a selection policy (`createTableSelection`) for the lifetime of the calling component:
 * what a results replacement leaves of the selection.
 */
export function useTableSelection(
  state: ReactiveTableState,
  opts?: { mode?: SelectionPersistence },
): void {
  createTableSelection(state, opts).start();
}
