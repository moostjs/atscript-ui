import { createTableChart, type TableChart, type TableChartOptions } from "@atscript/ui-core/table";
import { toValue, type MaybeRefOrGetter } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import { useTableContext } from "./use-table-state";

/** What {@link useTableChart} gives: all of a chart but its elements. */
export type UseTableChartReturn = Omit<TableChart, "start">;

/**
 * The chart of one total by one field, over the rows of the table around it (`<AsTableRoot>` with a
 * `grouping`): `points` with their text, amount and place on the axis, to draw as you like.
 *
 * - `choose(point)` filters the table by a point, or takes that back. The chart keeps its points.
 * - `refs`, `ref`, `setRef` — the currencies or units there are, and the one that is shown.
 * - `byChoices`, `totalChoices`, `setBy(key)`, `setTotal(key)` — what the user can choose from, when
 *   the options name it, for a menu of your own.
 */
export function useTableChart(options: MaybeRefOrGetter<TableChartOptions>): UseTableChartReturn {
  const chart = createTableChart(useTableContext().state, () => toValue(options));
  useMountedUnit(chart);
  return chart;
}
