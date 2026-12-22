import type { ColumnDef } from "@atscript/ui";
import { createTableFilter, type TableFilterModel } from "@atscript/ui-core/table";
import type { MaybeRefOrGetter } from "vue";
import type { ReactiveTableState } from "../types";

export type { TableFilterModel } from "@atscript/ui-core/table";

/**
 * The editing model of one column's filter — a cancel-safe draft of
 * `state.filters[column.path]`, the one the stock filter dialog and its
 * conditions tab edit, for a custom filter dialog alike.
 *
 * - `picked` — the values picked in the column's value picker (its plain
 *   `eq` conditions) while it has one (`pickerMode`, see
 *   `state.valuePickers`); `[]` without one — a picker declined while the
 *   draft is open turns its picks into `conditions`.
 * - `conditions` — the typed conditions, never empty: a blank one of the
 *   column's default condition stands in. `addCondition`, `removeCondition`,
 *   `updateCondition` and `applyShortcut` (one of `shortcuts`: the quick
 *   temporal filters of a date or date-time column) edit them.
 * - `reset()` seeds the draft from the applied filter — at call, and again
 *   whenever the column changes (`column` may be a getter or a ref: one
 *   dialog edits every column); call it to discard the edits. `clear()`
 *   empties the draft; `apply()` writes `picked` and the filled conditions to
 *   the column the draft is of — nothing filled removes its filter.
 *
 * Takes `state` rather than injecting it; call it in `setup` (it watches
 * the column).
 */
export function useTableFilter(
  column: MaybeRefOrGetter<ColumnDef | null | undefined>,
  state: ReactiveTableState,
): TableFilterModel {
  const draft = createTableFilter(column, state);
  draft.start();
  return draft.filter;
}
