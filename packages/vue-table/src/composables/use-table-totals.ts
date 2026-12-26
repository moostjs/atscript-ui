import {
  createTableTotals,
  type TableTotals,
  type TableTotalsOptions,
} from "@atscript/ui-core/table";
import { toValue, type MaybeRefOrGetter } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import { useTableContext } from "./use-table-state";

/** What {@link useTableTotals} gives: the numbers of one place of the page. */
export type UseTableTotalsReturn = Omit<TableTotals, "start">;

/**
 * Totals over the rows of the table around it (`<AsTableRoot>` with a `grouping`), calculated by
 * the server: a number, or with `by` one result per value of a field, for a chart. One query, sent
 * once the component is mounted and again when the filters, the search or the options change.
 *
 * - `numbers` — without `by`: each total with its label and a line per currency.
 * - `rows` — with `by`: a row per group; the raw value of a total is `cells[i].lines[j].entry`.
 */
export function useTableTotals(
  options?: MaybeRefOrGetter<TableTotalsOptions>,
): UseTableTotalsReturn {
  const totals = createTableTotals(useTableContext().state, () => toValue(options) ?? {});
  useMountedUnit(totals);
  return totals;
}
