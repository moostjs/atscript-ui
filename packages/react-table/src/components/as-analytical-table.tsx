import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useLatest } from "@atscript/react-form/internal";
import { useAsLocale } from "@atscript/react-form/locale";
import { nearestGroup, type GroupRow, type TableGroupsRow } from "@atscript/ui-core/table";
import type { SelectionQuery } from "@atscript/ui-table";
import { cx } from "../class-names";
import {
  useAsFullNames,
  useAsGroupingBar,
  useAsGroupsStatus,
  useAsNotLoaded,
  useAsTableMaps,
  useTableGroups,
  useTableState,
  type UseTableGroupsOptions,
} from "../hooks";
import {
  GroupNote,
  GroupRowView,
  GroupsSkeleton,
  GroupsTotal,
  NoLevels,
  NoSearch,
  NothingToTotal,
  type AsGroupRowsState,
  type AsGroupState,
  type AsGroupTotalState,
} from "./internal/analytical-parts";
import { createGroupFocus } from "./internal/group-focus";
import { GroupingBar } from "./internal/grouping-bar";
import { GroupsHead } from "./internal/groups-head";
import { lazyPart } from "./internal/lazy-part";
import { OfflineNote } from "./internal/offline-note";
import { QueryOverlay, StatusBlock, type AsTableEmptyState } from "./internal/table-parts";
import type { AsGroupRowsDialogProps } from "./types";

const GroupRowsDialog = lazyPart(
  async () => (await import("./defaults/as-group-rows-dialog")).AsGroupRowsDialog,
);

export interface AsAnalyticalTableProps extends UseTableGroupsOptions {
  /** What the table is called for a screen reader. Default: "Groups". */
  label?: string | undefined;
  /** The bar above it, where the user changes groups and totals. Default `true`. */
  bar?: boolean | undefined;
  /**
   * The rows of a group of the last level are asked for. The dialog opens too, unless
   * `controls.groupRowsDialog` is `null`.
   */
  onOpenRows?: ((row: GroupRow, filter: SelectionQuery) => void) | undefined;
  /** In place of the name of a group. */
  renderGroup?: ((group: AsGroupState) => ReactNode) | undefined;
  /** In place of one number: a cell has one for each currency. */
  renderTotal?: ((line: AsGroupTotalState) => ReactNode) | undefined;
  /** In place of the button that opens the rows of a group of the last level. */
  renderRows?: ((group: AsGroupRowsState) => ReactNode) | undefined;
  /** When nothing matches. */
  renderEmpty?: ((empty: AsTableEmptyState) => ReactNode) | undefined;
  /** For its outer element, next to our class. */
  className?: string | undefined;
}

/**
 * The totals of a table by groups that open level by level, down to the single rows. Inside
 * `<AsTableRoot>` with a `grouping`:
 *
 * ```tsx
 * <AsTableRoot url="/db/tables/sales" defaultGrouping={{ by: ["country", "channel"] }} queryRows={false}>
 *   <AsAnalyticalTable />
 * </AsTableRoot>
 * ```
 *
 * `queryRows={false}` is for a page that shows no rows beside it.
 */
export function AsAnalyticalTable(props: AsAnalyticalTableProps) {
  const { label, bar = true, pageSize, className } = props;
  const { renderGroup, renderTotal, renderRows, renderEmpty } = props;
  const { t } = useAsLocale();
  const notLoaded = useAsNotLoaded();
  const groups = useTableGroups({ pageSize });
  const status = useAsGroupsStatus(groups);
  const { levels, totals: totalList, message } = useAsGroupingBar();
  /** Not while it is unknown yet: then there may be some. */
  const isUngrouped = useTableState((state) => state.grouping?.by.length === 0);
  useAsFullNames();
  const { rows, total, totals, depth, loading, hasNothing, toggle, loadMore, filterOf } = groups;
  const { searchNote, offlineNote } = groups;
  const { groupRowsDialog: OwnDialog } = useAsTableMaps().controls ?? {};
  const [focus] = useState(createGroupFocus);
  const [opened, setOpened] = useState<Pick<AsGroupRowsDialogProps, "open" | "row" | "filter">>();

  const latest = useLatest({ onOpenRows: props.onOpenRows, filterOf });
  const [openRows] = useState(() => (row: GroupRow) => {
    const filter = latest.current.filterOf(row);
    latest.current.onOpenRows?.(row, filter);
    setOpened({ open: true, row, filter });
  });
  const opens = OwnDialog !== null ? "dialog" : props.onOpenRows && "app";

  function load(row: TableGroupsRow) {
    const from = document.activeElement;
    const parent = row.kind === "failed" ? row.parentKey : undefined;
    if (parent) focus.focus(parent, from);
    void loadMore(row).then((key) => parent || focus.focus(key, from));
  }
  function retry() {
    const from = document.activeElement;
    void groups.refresh().then((key) => focus.focus(key, from));
  }

  const grid = useRef<HTMLTableElement>(null);
  function addLevel(field: string) {
    flushSync(() => void levels.add(field));
    grid.current!.querySelector("button")?.focus();
  }

  // Without a total there is a column to choose some.
  const span = 1 + Math.max(1, totals.length);
  const { error } = status;
  const isFirstLoad = loading && !groups.outdated && !error;
  const isRetry = loading && !!error;
  const infos = renderTotal && totals;
  const dialog: AsGroupRowsDialogProps | undefined = opened && {
    ...opened,
    onOpenChange: (open) => setOpened({ ...opened, open }),
    // Safari does not focus a button that is clicked, so the dialog does not know where from.
    onCloseAutoFocus(event) {
      // What the app renders in place of our button has the focus back from the dialog.
      const key = nearestGroup(rows, opened.row);
      if (focus.giveBack(key, key !== opened.row.key)) event.preventDefault();
    },
  };
  return (
    <div className={cx("as-analytical-table-wrap", className)}>
      {bar && !hasNothing && (
        <GroupingBar
          depth={depth}
          onOpenAll={groups.openAll}
          onCloseAll={groups.closeAll}
          note={groups.note}
        />
      )}
      <OfflineNote note={offlineNote} />
      <div className="as-table-outer-wrap">
        <div className="as-table-scroll-container as-analytical-table-scroll">
          {hasNothing ? (
            <NothingToTotal />
          ) : (
            <table
              ref={grid}
              className="as-table as-table-stretch as-table-sticky as-analytical-table"
              aria-label={label ?? t("UI_TABLE_GROUPS")}
              aria-busy={loading || undefined}
            >
              <GroupsHead
                totals={totals}
                list={totalList}
                isUngrouped={isUngrouped}
                groupDirection={groups.groupDirection}
                sortBy={groups.sortBy}
                depth={depth}
                openAll={groups.openAll}
                closeAll={groups.closeAll}
                focus={focus}
              />
              <tbody>
                {isUngrouped && !groups.isEmpty && !error && !searchNote && levels.canAdd && (
                  <NoLevels span={span} levels={levels} onAdd={addLevel} />
                )}
                {isFirstLoad && !isUngrouped && <GroupsSkeleton span={span} />}
                {rows.map((row) =>
                  row.kind === "group" ? (
                    <GroupRowView
                      key={row.key}
                      row={row}
                      isTop={row.level === 0 && depth > 1}
                      totals={infos}
                      onToggle={toggle}
                      onOpenRows={openRows}
                      opens={opens}
                      focus={focus}
                      renderGroup={renderGroup}
                      renderTotal={renderTotal}
                      renderRows={renderRows}
                      filterOf={renderRows && filterOf}
                    />
                  ) : (
                    <GroupNote key={row.key} row={row} span={span} onLoad={load} />
                  ),
                )}
              </tbody>
              {total && <GroupsTotal total={total} totals={infos} renderTotal={renderTotal} />}
            </table>
          )}
          {searchNote && <NoSearch note={searchNote} onClear={groups.clearSearch} />}
          <StatusBlock
            status={{ ...status, retry: status.retry && retry }}
            renderEmpty={renderEmpty}
          />
        </div>
        {(groups.outdated || isRetry) && <QueryOverlay />}
      </div>
      <span className="as-sr-only" role="status">
        {groups.message}
      </span>
      {/* What a change in the bar, its panels or a header has made. */}
      <span className="as-sr-only" role="status">
        {message}
      </span>
      {dialog && OwnDialog && <OwnDialog {...dialog} />}
      {dialog && OwnDialog === undefined && (
        <GroupRowsDialog
          {...dialog}
          onFailed={(error) => {
            setOpened(undefined);
            notLoaded(error);
          }}
        />
      )}
    </div>
  );
}
