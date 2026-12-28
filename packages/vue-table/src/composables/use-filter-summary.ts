import { createFilterSummary, type FilterSummary } from "@atscript/ui-core/table";
import { useTableContext } from "./use-table-state";

/**
 * What filters the table, in words: what the line of `<AsFilters fold>` says, for markup of your own.
 * Each filter has a `clear()`.
 */
export function useFilterSummary(): FilterSummary {
  return createFilterSummary(useTableContext().state);
}
