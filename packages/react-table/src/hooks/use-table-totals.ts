import { useState, type SyntheticEvent } from "react";
import { saysSame, useSame, type OrUndefined } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createGroupLinks,
  createTableGroups,
  createTableTotals,
  queryFnOfGroup,
  type LinkOfGroup,
  type SearchNote,
  type SingleRow,
  type SingleRowsOptions,
  type TableGroupsOptions,
  type TableGroupsOrSingleRow,
  type TableGroupsRow,
  type TableTotalsOptions,
  type TotalCell,
  type TotalHeader,
  type TotalInfo,
  type TotalNumber,
  type TotalsRow,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import type { GroupingTotal, SelectionQuery } from "@atscript/ui-table";
import { asCoreEvent, type AsTableEvent } from "../events";
import { useCore, useCoreState } from "./context";
import { createKeepSame } from "./keep-same";
import { useView } from "./plain";
import { ROWS_OF, type AsTableHandle } from "./table-types";
import { useStatusOf, type UseAsTableStatusReturn } from "./use-as-grid";
import { useLatest } from "./use-latest";
import { useTable, type RowsOptions } from "./use-table";

/** What a place on the page shows of a table with totals: without `by` the totals of all its rows. */
export interface UseTableTotalsOptions extends OrUndefined<TableTotalsOptions> {}

export interface UseTableTotalsReturn {
  /**
   * Without `by`: each total with its number, one line per currency or unit; "–" for no value at
   * all. No lines before the first numbers.
   */
  numbers: TotalNumber[];
  /** The totals, in the order of the cells of a row. */
  totals: TotalInfo[];
  /** One per group, each the same object while it says the same. Without `by` one for all rows. */
  rows: TotalsRow[];
  /** Also before the first numbers. Not during a silent refresh. */
  loading: boolean;
  /** The numbers there are will be replaced: newer ones are on their way. */
  outdated: boolean;
  /** Why there are no numbers; `refresh` asks again. */
  error: Error | null;
  /** There are groups behind the last one. */
  more: boolean;
  /**
   * The rows are searched, and the server has no totals for that. `"says"`: say so here, and offer
   * `clearSearch`; `"quiet"`: another part of the page does, such as the tiles or a chart.
   */
  searchNote: SearchNote | undefined;
  /**
   * "Offline, data from 14:05" while there is no connection and the page shows older data. Only the
   * first part of a page has it, the others have an empty text.
   */
  offlineNote: string;
  /**
   * "The server is busy, waiting…" once these numbers have waited two seconds for a server that is
   * asked too often. Of the parts of a page that wait only one has it, the others have an empty text.
   */
  busyNote: string;
  /** Takes the search text away, and leaves the filters. */
  clearSearch: () => void;
  refresh: () => void;
}

/**
 * Totals of the table's rows, with its filters and its search: a few numbers, or with `by` one
 * result per group, such as for a chart. One request, which hooks that ask for the same share. The
 * table needs a `grouping`; `{}` is enough.
 *
 * ```tsx
 * const { rows } = useTableTotals({
 *   by: "country",
 *   totals: [{ fn: "sum", field: "revenue" }],
 * });
 * ```
 */
export function useTableTotals(
  options: UseTableTotalsOptions = {},
  table?: AsTableHandle,
): UseTableTotalsReturn {
  const state = useCoreState("useTableTotals", table);
  const totals = useUnit(
    (live) => {
      const unit = createTableTotals(state, () => live.options as TableTotalsOptions);
      const keepNumbers = createKeepSame<TotalNumber>(keyOf, {
        same: { lines: saysSame, roomLines: saysSame },
      });
      const keepTotals = createKeepSame<TotalInfo>(keyOf);
      const keepRows = createKeepSame<TotalsRow>(keyOf, {
        same: { path: saysSame, cells: saysSame },
      });
      return {
        ...unit,
        numbers: computed(() => keepNumbers(unit.numbers.value)),
        totals: computed(() => keepTotals(unit.totals.value)),
        rows: computed(() => keepRows(unit.rows.value)),
      };
    },
    { options: useSame(options) },
    [state],
  );
  return useView(totals);
}

const keyOf = ({ key }: { key: string }) => key;

export interface UseTableGroupsOptions extends OrUndefined<TableGroupsOptions> {}

export interface UseTableGroupsReturn<R extends TableGroupsOrSingleRow = TableGroupsRow> {
  /**
   * What there is to see, from the top, as a flat list: the groups, and below those of a level a
   * row that says that there are more, or that they could not be loaded. Each is the same object
   * while it says the same. Empty while there is an `error`.
   */
  rows: R[];
  /**
   * The totals over all rows, in the order of `totals`; `null` before they are loaded, with an
   * `error`, without totals and in a table without data. `isTall`: more than 4 lines.
   */
  total: { cells: TotalCell[]; isTall: boolean } | null;
  /** The totals, with how the groups are sorted by them. */
  totals: TotalHeader[];
  /** How many levels the groups have. */
  depth: number;
  /** How the groups are sorted by themselves; `undefined`: by a total. */
  groupDirection: "asc" | "desc" | undefined;
  /** The first level or the totals over all rows are on their way. Not during a silent refresh. */
  loading: boolean;
  /** The same, and there is something to show meanwhile. */
  outdated: boolean;
  /** Why these could not be loaded; `refresh` asks again. Deeper levels have a row that says so. */
  error: Error | null;
  /** Everything is loaded, and no row matches. Not where neither levels nor totals are chosen. */
  isEmpty: boolean;
  /** This user may see no field to group by and none to total: there is nothing to choose either. */
  hasNothing: boolean;
  /**
   * The rows are searched, and the server has no totals for that. `"says"`: say so here, and offer
   * `clearSearch`; `"quiet"`: another part of the page does.
   */
  searchNote: SearchNote | undefined;
  /**
   * "Offline, data from 14:05" while there is no connection and the page shows older data. Only the
   * first part of a page has it, the others have an empty text.
   */
  offlineNote: string;
  /** Takes the search text away, and leaves the filters. */
  clearSearch: () => void;
  /** For a screen reader, in an element with `role="status"`: how many groups or rows the one opened last has, or the `note`. */
  message: string;
  /**
   * `openAll` has stopped at its limit, and how to go on, until the next change; or that the server
   * is busy, while groups wait for it for more than two seconds. Else empty.
   */
  note: string;

  /** Opens or closes a group. */
  toggle: (row: TableGroupsOrSingleRow) => void;
  /**
   * Opens the loaded groups, level by level, up to 100 in one call, but not their single rows. `stopped`: it has not opened all
   * of them; another call goes on.
   */
  openAll: () => Promise<{ opened: number; stopped: boolean }>;
  closeAll: () => void;
  /**
   * Gets the groups behind those of a "more" row, or asks again for those of a "failed" one. Gives
   * the key of the first new group.
   */
  loadMore: (row: TableGroupsOrSingleRow) => Promise<string | undefined>;
  /** Loads all numbers again. Gives the key of the first group. */
  refresh: () => Promise<string | undefined>;
  /**
   * The single rows of a group: the filter (with the filters of this table), and the search and
   * search index of this table. For a table with them: `useAsGroupRowsTable`. Without a row: all of
   * them.
   */
  filterOf: (row?: TableGroupsOrSingleRow) => SelectionQuery;
  /**
   * For a click, a double click or a key on a single row (`singleRows`): what the table does with
   * the main action of a row. A click with a key on its link is the browser's.
   */
  openRow: (row: SingleRow, event: AsTableEvent) => void;
  /**
   * The link to a page of the app with the rows of a group: `<a href={link.href}
   * onClick={link.follow}>`. The group, the filters, the search and the sorters of this table are in
   * the address, and a table there that is connected with the router reads them. `undefined` where no
   * address says exactly these rows, or it would be too long.
   */
  linkOf: LinkOfGroup;
  /** Whether the groups can be sorted by `total`; if not, its header says why. */
  canSort: (total: GroupingTotal) => boolean;
  /**
   * Sorts by a total or by the groups themselves. Without a direction: a total with the largest
   * first, the groups ascending; again, the other way round.
   */
  sortBy: (what: GroupingTotal | "group", direction?: "asc" | "desc") => void;
}

/**
 * The groups of a table with totals, for elements of your own: `<AsAnalyticalTable>` without its
 * markup. A level loads when its group is opened. What the groups and totals are is the table's
 * `grouping`: change it with `table.set({ grouping })`.
 *
 * ```tsx
 * const { rows, totals, toggle } = useTableGroups();
 * ```
 *
 * With `singleRows` the groups of the last level open too, and `rows` also has the first single rows
 * of each (`kind` `"row"` and `"rows"`).
 */
export function useTableGroups(
  options: UseTableGroupsOptions & { singleRows: SingleRowsOptions | null },
  table?: AsTableHandle,
): UseTableGroupsReturn<TableGroupsOrSingleRow>;
export function useTableGroups(
  options?: UseTableGroupsOptions,
  table?: AsTableHandle,
): UseTableGroupsReturn;
export function useTableGroups(
  options: UseTableGroupsOptions = {},
  table?: AsTableHandle,
): UseTableGroupsReturn<TableGroupsOrSingleRow> {
  const state = useCoreState("useTableGroups", table);
  const { pageSize } = options;
  const singleRows = useSame(options.singleRows);
  const groups = useUnit(
    (live) => {
      const unit = createTableGroups(
        state,
        () => live as TableGroupsOptions & { singleRows: SingleRowsOptions | null },
      );
      return {
        ...unit,
        linkOf: createGroupLinks(state),
        openRow: (row: SingleRow, event: AsTableEvent) =>
          unit.openRow(
            row,
            asCoreEvent(event as SyntheticEvent<Element, KeyboardEvent | MouseEvent>),
          ),
      };
    },
    { pageSize, singleRows },
    [state],
  );
  return useView(groups, ["filterOf", "canSort"]);
}

/** What a table with totals says in place of its groups: that loading failed, or that nothing matches. */
export function useAsGroupsStatus(
  groups: Pick<UseTableGroupsReturn, "error" | "isEmpty" | "refresh">,
  table?: AsTableHandle,
): UseAsTableStatusReturn {
  const state = useCoreState("useAsGroupsStatus", table);
  return useStatusOf(state, {
    error: groups.error,
    isEmpty: groups.isEmpty,
    retry: () => void groups.refresh(),
  });
}

/**
 * The single rows of a group as a table of their own: `<AsTableRoot table={useAsGroupRowsTable(
 * groups.filterOf(row))}>`. It has the endpoint and the client of the table with the groups, and
 * neither its address nor its presets. It shares its columns, their widths and the sorters: changed
 * here, they stay so there. `rowActions`, `onMainAction` and `onAction` of the table with the groups
 * count here, too, and an action here loads the totals again. The search of the group is a part of
 * each request, not the search text of the new table. Another filter asks for other rows.
 */
export function useAsGroupRowsTable(rows: SelectionQuery, table?: AsTableHandle): AsTableHandle {
  const core = useCore("useAsGroupRowsTable", table);
  const { columnNames, columnWidths, sorters } = core.state;
  const latest = useLatest(rows);
  const [options] = useState((): RowsOptions => ({
    ...core.rowsTable?.(),
    [ROWS_OF]: core.state,
    queryFn: queryFnOfGroup(core.state, () => latest.current),
    onColumnNamesChange: (next) => (columnNames.value = next),
    onColumnWidthsChange: (next) => (columnWidths.value = next),
    onSortersChange: (next) => (sorters.value = next),
  }));
  return useTable({
    ...options,
    columnNames: useTracked(columnNames),
    columnWidths: useTracked(columnWidths),
    sorters: useTracked(sorters),
    forceFilters: rows.filter,
  });
}
