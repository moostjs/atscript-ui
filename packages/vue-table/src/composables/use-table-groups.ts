import {
  createTableGroups,
  type TableGroups,
  type TableGroupsOptions,
} from "@atscript/ui-core/table";
import { toValue, type MaybeRefOrGetter } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import { useTableContext } from "./use-table-state";

/** What {@link useTableGroups} gives: the groups to show, and what a user can do with them. */
export type UseTableGroupsReturn = Omit<TableGroups, "start">;

/**
 * The groups of the table around it (`<AsTableRoot>` with a `grouping`) and their totals, as
 * `<AsAnalyticalTable>` shows them, for a table of your own: `rows` is a flat list, a level loads
 * when its group is opened (`toggle`). What is grouped and totalled is `state.grouping`. Loads once
 * the component is mounted.
 */
export function useTableGroups(
  options?: MaybeRefOrGetter<TableGroupsOptions>,
): UseTableGroupsReturn {
  const groups = createTableGroups(useTableContext().state, () => toValue(options) ?? {});
  useMountedUnit(groups);
  return groups;
}
