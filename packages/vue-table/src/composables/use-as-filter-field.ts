import type { ColumnDef } from "@atscript/ui";
import { createFilterField, type FilterField } from "@atscript/ui-core/table";
import { onScopeDispose, toValue, type MaybeRefOrGetter } from "vue";
import { useTableContext, useTableEnv } from "./use-table-state";

export type { FilterChip, FilterPasteResult } from "@atscript/ui-core/table";

export type UseAsFilterFieldReturn = Omit<FilterField, "start">;

/**
 * The filter input of one column for markup of your own: its chips, the typed text, the pasted
 * values, and the dropdown with the column's values when it has them (`hasPicker`). It writes the
 * filter only; the table queries by itself.
 *
 * It keeps the picker and the language it was made with: give the component a `:key` of
 * `state.valuePickers.mode(column)` and the locale when these can change.
 */
export function useAsFilterField(column: MaybeRefOrGetter<ColumnDef>): UseAsFilterFieldReturn {
  const { state } = useTableContext();
  const field = createFilterField(() => toValue(column), state, useTableEnv());
  onScopeDispose(field.start());
  return field;
}
