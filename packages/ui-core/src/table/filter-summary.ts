import type { ColumnDef } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import { computed, type ComputedRef } from "../reactivity";
import { createConditionFormat } from "./condition-format";
import type { ReactiveTableState } from "./types";

/** A filter in words: that of a field, or a condition that no field can hold. */
export interface FilterSummaryItem {
  /** The field; `undefined` for a condition that no field can hold. */
  path: string | undefined;
  /** `Country`, or "Custom filter". */
  label: string;
  /** `DE, FR`; empty for a custom filter. */
  text: string;
  /** Takes the filter away. */
  clear: () => void;
}

/** What filters a table, in words. Not in it: the search text, and `forceFilters`. */
export interface FilterSummary {
  /** One for each field, in the order they were set; custom filters last. */
  items: ComputedRef<FilterSummaryItem[]>;
  count: ComputedRef<number>;
  /** `2 filters`, or `No filters`; empty until the fields are known. */
  text: ComputedRef<string>;
  /** All in one line, for a screen reader: `2 filters: Country DE; Sold at this year`. */
  label: ComputedRef<string>;
}

/** Of a field with more values than this the line says how many there are. */
const MOST_VALUES = 3;

/**
 * The filters the user has set, field by field: for the lines of an Excel file, and for the line of
 * a filter bar that is folded.
 */
export function filtersOf(state: ReactiveTableState) {
  const columns = new Map(state.allColumns.value.map((column) => [column.path, column]));
  return Object.entries(state.filters.value).flatMap(([path, conditions]) => {
    const column = columns.get(path);
    return column && conditions.length > 0 ? [{ column, conditions }] : [];
  });
}

/** What the filters of a table say. The texts of codes come when the dictionary has answered. */
export function createFilterSummary(state: ReactiveTableState): FilterSummary {
  const words = createConditionFormat(state);
  const t = (id: string, params?: Record<string, unknown>) =>
    state.textOptions.value.t!(id, params);

  /** "Sold at this year", not "Sold at in this year" as a chip has it beside its field. */
  const wordOf = (column: ColumnDef, condition: FilterCondition) =>
    condition.type === "eq"
      ? (words.formatValue(column.path, condition.value[0]) ?? String(condition.value[0] ?? ""))
      : words.formatCondition(column, condition);

  const items = computed<FilterSummaryItem[]>(() => [
    ...filtersOf(state).map(({ column, conditions }) => ({
      path: column.path,
      label: column.label || column.path,
      text:
        conditions.length > MOST_VALUES
          ? t("UI_FILTER_VALUES_COUNT", { count: conditions.length })
          : conditions.map((condition) => wordOf(column, condition)).join(", "),
      clear: () => state.removeFieldFilter(column.path),
    })),
    ...state.residualFilters.value.map((_, index) => ({
      path: undefined,
      label: t("UI_FILTER_CUSTOM"),
      text: "",
      clear: () => state.removeResidualFilter(index),
    })),
  ]);
  const count = computed(() => items.value.length);
  const text = computed(() => {
    if (!state.tableDef.value) return "";
    if (count.value === 0) return t("UI_FILTER_COUNT_NONE");
    return t(count.value === 1 ? "UI_FILTER_COUNT_ONE" : "UI_FILTER_COUNT", { count: count.value });
  });
  return {
    items,
    count,
    text,
    label: computed(() => {
      const all = items.value.map((one) => [one.label, one.text].filter(Boolean).join(" "));
      return all.length > 0 ? `${text.value}: ${all.join("; ")}` : text.value;
    }),
  };
}
