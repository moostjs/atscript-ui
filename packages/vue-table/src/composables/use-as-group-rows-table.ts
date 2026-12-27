import { queryFnOfGroup, type TableOptions } from "@atscript/ui-core/table";
import type { DisplayColumnDef, SelectionQuery } from "@atscript/ui-table";
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue";
import { useTableContext, type TableContext, type TableSource } from "./use-table-state";

/** The props of the `<AsTableRoot>` that {@link useAsGroupRowsTable} is for. */
export interface GroupRowsTableProps
  extends
    Pick<TableSource, "url" | "metaKey" | "resolveHref">,
    Pick<TableOptions, "clientFactory" | "queryFn">,
    Pick<TableContext, "controls" | "types" | "components" | "formTypes" | "formComponents"> {
  displayColumns: DisplayColumnDef[] | undefined;
  alwaysSelected: string[] | undefined;
  weekStart: number | undefined;
  /** The table around it: its main action, `rowActions` and listeners count for these rows. */
  rowsOf: TableContext["state"];
  forceFilters: SelectionQuery["filter"];
  forceSorters: TableContext["state"]["forceSorters"]["value"];
  columnNames: string[];
  columnWidths: TableContext["state"]["columnWidths"]["value"];
  sorters: TableContext["state"]["sorters"]["value"];
  "onUpdate:columnNames": (value: string[]) => void;
  "onUpdate:columnWidths": (value: GroupRowsTableProps["columnWidths"]) => void;
  "onUpdate:sorters": (value: GroupRowsTableProps["sorters"]) => void;
}

/**
 * The single rows of a group as a table of their own, for a dialog or a page part of your own inside
 * the table with the groups: `rows` is `filterOf(row)` of {@link useTableGroups}.
 *
 * ```vue
 * <AsTableRoot v-bind="useAsGroupRowsTable(() => props.filter)"><AsWindowTable /></AsTableRoot>
 * ```
 *
 * It has the endpoint, the client and the components of the table with the groups, but neither its
 * address nor its saved views. It shares its columns, their widths and the sorters: changed here,
 * they stay so there. The `rowActions` of the table with the groups count here, too, and so do its
 * listeners `main-action` and `action`; an action here loads the totals again. Another filter asks
 * for other rows. The search of the group is a part of each request, not the search text of the new table: whether there
 * is one is read once, so give `<AsTableRoot>` the key of the group.
 */
export function useAsGroupRowsTable(
  rows: MaybeRefOrGetter<SelectionQuery>,
): ComputedRef<GroupRowsTableProps> {
  const { state, source, controls, types, components, formTypes, formComponents } =
    useTableContext();
  if (!source) {
    throw new Error("[atscript-ui] useAsGroupRowsTable needs a table over a URL around it.");
  }
  // As they are now: from here on they are those of the new table.
  const initial = {
    url: source.url,
    metaKey: source.metaKey,
    rowsOf: state,
    clientFactory: state.clientFactory,
    displayColumns: source.displayColumns && [...source.displayColumns],
    resolveHref: source.resolveHref,
    alwaysSelected: toValue(source.alwaysSelected),
    weekStart: toValue(source.weekStart),
    forceSorters: state.forceSorters.value,
    queryFn: queryFnOfGroup(state, () => toValue(rows)),
    controls,
    types,
    components,
    formTypes,
    formComponents,
    "onUpdate:columnNames": (value: string[]) => (state.columnNames.value = value),
    "onUpdate:columnWidths": (value: GroupRowsTableProps["columnWidths"]) =>
      (state.columnWidths.value = value),
    "onUpdate:sorters": (value: GroupRowsTableProps["sorters"]) => (state.sorters.value = value),
  };
  return computed(() => ({
    ...initial,
    columnNames: state.columnNames.value,
    columnWidths: state.columnWidths.value,
    sorters: state.sorters.value,
    forceFilters: toValue(rows).filter,
  }));
}
