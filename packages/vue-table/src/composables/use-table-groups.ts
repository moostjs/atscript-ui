import {
  createTableGroups,
  type TableGroups,
  type SingleRowsOptions,
  type TableGroupsOptions,
  type TableGroupsOrSingleRow,
  type TableGroupsRow,
} from "@atscript/ui-core/table";
import { toValue, type MaybeRefOrGetter } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import { useTableContext } from "./use-table-state";

/** What {@link useTableGroups} gives: the groups to show, and what a user can do with them. */
export type UseTableGroupsReturn<R extends TableGroupsOrSingleRow = TableGroupsRow> = Omit<
  TableGroups<R>,
  "start"
>;

/**
 * The groups of the table around it (`<AsTableRoot>` with a `grouping`) and their totals, as
 * `<AsAnalyticalTable>` shows them, for a table of your own: `rows` is a flat list, a level loads
 * when its group is opened (`toggle`). What is grouped and totalled is `state.grouping`. Loads once
 * the component is mounted. With `singleRows` the groups of the last level open too, and `rows` also
 * has the first single rows of each (`kind` `"row"` and `"rows"`).
 */
export function useTableGroups(
  options: MaybeRefOrGetter<TableGroupsOptions & { singleRows: SingleRowsOptions | null }>,
): UseTableGroupsReturn<TableGroupsOrSingleRow>;
export function useTableGroups(
  options?: MaybeRefOrGetter<TableGroupsOptions>,
): UseTableGroupsReturn;
export function useTableGroups(
  options?: MaybeRefOrGetter<TableGroupsOptions>,
): UseTableGroupsReturn<TableGroupsOrSingleRow> {
  const groups = createTableGroups(useTableContext().state, () => toValue(options) ?? {});
  useMountedUnit(groups);
  return groups;
}
