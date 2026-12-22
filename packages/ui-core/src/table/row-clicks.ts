import type { SelectionMode } from "@atscript/ui-table";
import type { ReactiveTableState, SelectOn } from "./types";

/**
 * A click on a row makes it the active one and toggles it — not with `selectOn: "control"`, where
 * only the checkbox selects. It never runs the main action: that takes a double click or Enter.
 */
export function clickRow(
  state: ReactiveTableState,
  row: Record<string, unknown>,
  index: number,
  opts: { select: SelectionMode; selectOn: SelectOn },
): void {
  state.setActive(index);
  if (opts.select === "none" || opts.selectOn === "control") return;
  // Refuses a row that is not selectable. The row itself, not the loaded one at `index`: a local
  // sort reorders.
  state.toggleRow(row, index, opts.select);
}

/** A double click on a row runs its main action, in every selection mode. */
export function doubleClickRow(state: ReactiveTableState, index: number, event: MouseEvent): void {
  state.setActive(index);
  state.requestMainAction(event);
}
