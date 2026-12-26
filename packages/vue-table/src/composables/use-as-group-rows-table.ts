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
  forceFilters: SelectionQuery["filter"];
  forceSorters: TableContext["state"]["forceSorters"]["value"];
  columnNames: string[];
  columnWidths: TableContext["state"]["columnWidths"]["value"];
  sorters: TableContext["state"]["sorters"]["value"];
}

/**
 * The single rows of a group as a table of their own, for a dialog or a page part of your own inside
 * the table with the groups: `rows` is `filterOf(row)` of {@link useTableGroups}.
 *
 * ```vue
 * <AsTableRoot v-bind="useAsGroupRowsTable(() => props.filter)"><AsWindowTable /></AsTableRoot>
 * ```
 *
 * It has the endpoint, the client, the components, and the columns and sorters the table with the
 * groups has now; neither its address nor its saved views. Another filter asks for other rows. The
 * search of the group is a part of each request, not the search text of the new table: whether there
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
    clientFactory: state.clientFactory,
    displayColumns: source.displayColumns && [...source.displayColumns],
    resolveHref: source.resolveHref,
    alwaysSelected: toValue(source.alwaysSelected),
    weekStart: toValue(source.weekStart),
    forceSorters: state.forceSorters.value,
    columnNames: [...state.columnNames.value],
    columnWidths: { ...state.columnWidths.value },
    sorters: [...state.sorters.value],
    queryFn: queryFnOfGroup(state, () => toValue(rows)),
    controls,
    types,
    components,
    formTypes,
    formComponents,
  };
  return computed(() => ({ ...initial, forceFilters: toValue(rows).filter }));
}
