import type { SelectionQuery } from "@atscript/ui-table";
import type { QueryFn } from "../table-state";
import type { ReactiveTableState } from "../types";

/**
 * The query function of a table with the rows of a group (`TableGroups.filterOf`) of `state`: its
 * search is a part of each request, not the search text of that table, which "Clear filters" would
 * take away. `undefined` without a search: then the `forceFilters` say all.
 */
export function queryFnOfGroup(
  state: ReactiveTableState,
  rows: () => SelectionQuery,
): QueryFn | undefined {
  if (!rows().search) return undefined;
  return (query, page, size, ...options) => {
    const { search, index } = rows();
    const name = index ? `$search:${index}` : "$search";
    const asked = { ...query, controls: { ...query.controls, [name]: search } };
    return state.fetchPage(asked as typeof query, page, size, ...options);
  };
}
