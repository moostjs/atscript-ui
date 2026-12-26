import { createTableKpis, type TableKpis, type TableKpisOptions } from "@atscript/ui-core/table";
import { toValue, type MaybeRefOrGetter } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import { useTableContext } from "./use-table-state";

/** What {@link useTableKpis} gives: all of the tiles but their elements. */
export type UseTableKpisReturn = Omit<TableKpis, "start">;

/**
 * Key figures over the rows of the table around it (`<AsTableRoot>` with a `grouping`): `tiles` as
 * finished texts, each with its change and its line, to draw as you like.
 *
 * - `period` — what is compared with what, or why nothing is.
 * - `switches` — the currencies or units there are, for the tiles and all charts of the table.
 * - `kpiPointAt(line, event)` gives the month of a line below the pointer.
 */
export function useTableKpis(options: MaybeRefOrGetter<TableKpisOptions>): UseTableKpisReturn {
  const kpis = createTableKpis(useTableContext().state, () => toValue(options));
  useMountedUnit(kpis);
  return kpis;
}
