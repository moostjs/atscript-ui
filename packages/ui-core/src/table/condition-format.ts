import { computed } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import {
  formatColumnCondition,
  formatColumnValue,
  formatFilterCondition,
  type CellTextOptions,
  type FilterCondition,
} from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";

const PEEK = { peek: true };

/**
 * The words of filter chips, with the table's text
 * options (`state.textOptions`): "Last 7 days", "on Oct 5, 2026", "after Oct
 * 5, 2026, 14:30" on date columns, the operator symbols elsewhere — and a code
 * with its text, as the cells show it (the query keeps the code).
 * `opts.draft`: the chips of conditions still being edited (the filter
 * dialog's) use only the texts already known (`valueText`'s `peek`), so typing
 * asks the dictionary nothing. A dictionary's text may arrive later, so call the
 * returned functions while rendering.
 */
export function createConditionFormat(state: ReactiveTableState, opts: { draft?: boolean } = {}) {
  const textOptions = opts.draft
    ? computed<CellTextOptions>(() => ({
        ...state.textOptions.value,
        valueText: (column, value) => state.valueText(column, value, PEEK),
      }))
    : state.textOptions;
  const columns = computed(() => new Map(state.allColumns.value.map((c) => [c.path, c])));

  return {
    /** One condition on `column` as a chip label. */
    formatCondition(column: ColumnDef | null | undefined, cond: FilterCondition): string {
      return column
        ? formatColumnCondition(state.valuePickers.filterColumn(column), cond, textOptions.value)
        : formatFilterCondition(cond);
    },
    /** One value on the field at `path` — a code with its text, dates in words; `undefined` keeps the plain rendering. */
    formatValue(path: string, value: unknown): string | undefined {
      const column = columns.value.get(path);
      return column
        ? formatColumnValue(state.valuePickers.filterColumn(column), value, textOptions.value)
        : undefined;
    },
    /** The display label of the field at `path`; `undefined` for an unknown one. */
    labelOf(path: string): string | undefined {
      return columns.value.get(path)?.label;
    },
  };
}
