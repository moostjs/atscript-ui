import { memo, useState, type CSSProperties, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import {
  shimmerDelay,
  type FailedGroupsRow,
  type GroupRow,
  type MoreGroupsRow,
  type TotalCell,
  type TotalHeader,
  type TotalLine,
} from "@atscript/ui-core/table";
import type { SelectionQuery, TTableActionInfo } from "@atscript/ui-table";
import { cx } from "../../class-names";
import type { UseTableGroupsReturn } from "../../hooks";
import { ActionItems, ROW_ACTION_CLASSES, type ActionItemsProps } from "./action-items";
import { AsMenu } from "./as-menu";
import { Custom } from "./custom";
import { HEADER, type GroupFocus } from "./group-focus";

/** What `renderGroup` gets. */
export interface AsGroupState {
  row: GroupRow;
  text: string;
}

/** What `renderTotal` gets: one line of a cell. */
export interface AsGroupTotalState extends Pick<TotalHeader, "total" | "column"> {
  /** `null` in the line with the totals over all rows. */
  row: GroupRow | null;
  /** The value as the server gave it, with its currency or unit; `undefined`: there is none. */
  entry: TotalLine["entry"];
  text: string;
}

/** What `renderRows` gets. */
export interface AsGroupRowsState extends AsGroupState {
  /** Which rows are in the group: their filter, and the search of the table. */
  filter: SelectionQuery;
  /** What our button does. */
  open: () => void;
}

const levelStyle = (level: number) => ({ "--as-group-level": level }) as CSSProperties;

export interface GroupsHeadProps extends Pick<
  UseTableGroupsReturn,
  "totals" | "groupDirection" | "sortBy"
> {
  focus: GroupFocus;
}

export const GroupsHead = memo(function GroupsHead(props: GroupsHeadProps) {
  const { totals, groupDirection, sortBy, focus } = props;
  const { t } = useAsLocale();
  return (
    <thead className="as-analytical-table-head">
      <tr>
        <th
          scope="col"
          className="as-analytical-table-group"
          aria-sort={ariaSortOf(groupDirection)}
        >
          <button
            ref={(button) => focus.register(HEADER, button)}
            type="button"
            className="as-th-btn"
            onClick={() => sortBy("group")}
          >
            <span className="as-th-label">{t("UI_GROUP_COLUMN")}</span>
            <SortIcon direction={groupDirection} />
          </button>
        </th>
        {totals.map((info) => (
          <th
            key={info.key}
            scope="col"
            className="as-analytical-table-head-number"
            aria-sort={ariaSortOf(info.direction)}
          >
            <SortButton info={info} onSort={() => sortBy(info.total)} />
          </th>
        ))}
      </tr>
    </thead>
  );
});

type Direction = TotalHeader["direction"];
const ariaSortOf = (direction: Direction) => direction && (`${direction}ending` as const);

const SortIcon = ({ direction }: { direction: Direction }) => (
  <span className="as-th-indicators">
    <span
      className={
        direction
          ? cx("as-th-sort", direction === "asc" ? "i-as-arrow-up" : "i-as-arrow-down")
          : "as-th-sort-idle i-as-sort"
      }
      aria-hidden="true"
    />
  </span>
);

/** The label of a total, with its function unless it is the usual one. */
export const TotalLabel = ({ label, fn }: Pick<TotalHeader, "label" | "fn">) => (
  <>
    {label}
    {fn && (
      <>
        {" "}
        <span className="as-th-label-fn">{fn}</span>
      </>
    )}
  </>
);

const menuItems: ActionItemsProps["menuItems"] = (groups) =>
  groups.map((actions) => actions.map((action) => ({ action, href: undefined })));
const nothing = () => {};

/** Sorts the groups by a total, or says in a menu why it cannot, as an action that is not available does. */
function SortButton({ info, onSort }: { info: TotalHeader; onSort: () => void }) {
  const { t } = useAsLocale();
  const [isOpen, setOpen] = useState(false);
  const { label, direction, reason } = info;
  const why = reason && `${info.text}, ${reason}`;
  const action = {
    name: info.key,
    label: t("UI_GROUP_SORT_BY", { field: info.text }),
    disabledReason: reason,
  } as TTableActionInfo;
  return (
    <AsMenu
      open={isOpen}
      onOpenChange={setOpen}
      className="as-row-actions-menu"
      align="end"
      off={!reason}
      trigger={
        <button
          type="button"
          className={cx("as-th-btn as-th-btn-number", reason && "as-th-btn-disabled")}
          aria-disabled={reason ? true : undefined}
          aria-label={why}
          title={why}
          onClick={reason ? undefined : onSort}
        >
          <span className="as-th-label">
            <TotalLabel label={label} fn={info.fn} />
          </span>
          <SortIcon direction={direction} />
        </button>
      }
    >
      <ActionItems
        groups={[[action]]}
        classes={ROW_ACTION_CLASSES}
        menuItems={menuItems}
        onSelect={nothing}
        onNewTab={nothing}
      />
    </AsMenu>
  );
}

type RenderTotal = ((line: AsGroupTotalState) => ReactNode) | undefined;

interface CellsProps {
  row: GroupRow | null;
  cells: TotalCell[];
  /** In the order of `cells`; only `renderTotal` needs them. */
  totals: TotalHeader[] | undefined;
  renderTotal: RenderTotal;
}

const Cells = ({ row, cells, totals, renderTotal }: CellsProps) =>
  cells.map(({ key, lines }, i) => {
    const info = totals?.[i];
    return (
      <td key={key} className="as-cell-number">
        {lines.map(({ key: line, text, entry }) => (
          <span key={line} className="as-analytical-table-line">
            {renderTotal && info ? (
              <Custom
                render={renderTotal}
                state={{ row, total: info.total, column: info.column, entry, text }}
              />
            ) : (
              text
            )}
          </span>
        ))}
      </td>
    );
  });

export interface GroupRowViewProps extends Pick<CellsProps, "totals" | "renderTotal"> {
  row: GroupRow;
  /** Of several levels it is the top one. */
  isTop: boolean;
  onToggle: (row: GroupRow) => void;
  onOpenRows: (row: GroupRow) => void;
  /** Where its rows go to: into the dialog, only to the app, or nowhere. */
  opens: "dialog" | "app" | undefined;
  focus: GroupFocus;
  renderGroup: ((group: AsGroupState) => ReactNode) | undefined;
  renderRows: ((group: AsGroupRowsState) => ReactNode) | undefined;
  /** Only `renderRows` needs it. */
  filterOf: UseTableGroupsReturn["filterOf"] | undefined;
}

/** Memoized: a group that is opened renders none of the others. */
export const GroupRowView = memo(function GroupRowView(props: GroupRowViewProps) {
  const { row, isTop, totals, renderTotal, renderRows, filterOf } = props;
  const { text } = row;
  return (
    <tr className={isTop ? "as-analytical-table-row-top" : undefined} style={levelStyle(row.level)}>
      <th scope="row" className="as-analytical-table-group">
        {renderRows && filterOf && !row.canOpen ? (
          <Custom
            render={renderRows}
            state={{ row, text, filter: filterOf(row), open: () => props.onOpenRows(row) }}
          />
        ) : (
          <GroupLabel {...props} />
        )}
      </th>
      <Cells row={row} cells={row.cells} totals={totals} renderTotal={renderTotal} />
    </tr>
  );
});

function GroupLabel(props: GroupRowViewProps) {
  const { row, opens, focus, renderGroup, onToggle, onOpenRows } = props;
  const { t } = useAsLocale();
  const { key, canOpen, open, loading, text, parents } = row;
  const icon = !canOpen
    ? opens && "i-as-rows"
    : loading
      ? "i-as-loading"
      : open
        ? "i-as-chevron-down"
        : "i-as-chevron-right";
  const label = (
    <>
      <span
        className={cx("as-analytical-table-toggle", icon)}
        aria-hidden={icon ? true : undefined}
      />
      <span
        className={cx(
          "as-analytical-table-group-text",
          row.isEmpty && "as-analytical-table-group-empty",
        )}
      >
        {parents && <span className="as-sr-only">{`${parents} / `}</span>}
        {renderGroup ? <Custom render={renderGroup} state={{ row, text }} /> : text}
      </span>
      {!canOpen && opens && <span className="as-sr-only">{`, ${t("UI_GROUP_SHOW_ROWS")}`}</span>}
    </>
  );
  if (!canOpen && !opens) return <div className="as-analytical-table-group-label">{label}</div>;
  return (
    <button
      ref={(button) => focus.register(key, button)}
      type="button"
      className="as-analytical-table-group-label"
      {...(canOpen
        ? { "aria-expanded": open, "aria-busy": loading || undefined }
        : { "aria-haspopup": opens === "dialog" ? "dialog" : undefined })}
      onClick={() => (canOpen ? onToggle(row) : onOpenRows(row))}
    >
      {label}
    </button>
  );
}

interface NoteProps {
  row: MoreGroupsRow | FailedGroupsRow;
  /** How many columns the table has. */
  span: number;
  onLoad: (row: MoreGroupsRow | FailedGroupsRow) => void;
}

/** Below the groups of a level: there are more, or they could not be loaded. */
export function GroupNote({ row, span, onLoad }: NoteProps) {
  const { t } = useAsLocale();
  const { level, parents } = row;
  return (
    <tr style={levelStyle(level)}>
      <td colSpan={span} className="as-analytical-table-note-cell">
        {row.kind === "failed" ? (
          <div className="as-analytical-table-note" role="alert">
            <FailedText error={row.error} text={t("UI_GROUP_FAILED")} onRetry={() => onLoad(row)} />
          </div>
        ) : (
          <div className="as-analytical-table-note">
            <button
              type="button"
              className="as-analytical-table-note-btn"
              aria-label={level > 0 ? t("UI_GROUP_MORE_IN", { group: parents }) : undefined}
              aria-busy={row.loading || undefined}
              onClick={() => onLoad(row)}
            >
              <span
                className={cx(
                  "as-analytical-table-toggle",
                  row.loading ? "i-as-loading" : "i-as-chevron-down",
                )}
                aria-hidden="true"
              />
              {t("UI_GROUP_MORE")}
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

/** What could not be loaded, and a button that asks again. */
export function FailedText(props: { error: Error; text: string; onRetry: () => void }) {
  const { t } = useAsLocale();
  return (
    <>
      <span className="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
      <span className="as-analytical-table-note-text" title={props.error.message}>
        {props.text}
      </span>
      <button type="button" className="as-analytical-table-note-btn" onClick={props.onRetry}>
        {t("UI_GROUP_TRY_AGAIN")}
      </button>
    </>
  );
}

export interface GroupsTotalProps extends Pick<CellsProps, "totals" | "renderTotal"> {
  total: NonNullable<UseTableGroupsReturn["total"]>;
}

export const GroupsTotal = memo(function GroupsTotal(props: GroupsTotalProps) {
  const { total, totals, renderTotal } = props;
  const { t } = useAsLocale();
  return (
    <tfoot className="as-analytical-table-total" data-tall={total.isTall ? "" : undefined}>
      <tr>
        <th scope="row" className="as-analytical-table-group">
          <div className="as-analytical-table-group-label">
            <span className="as-analytical-table-toggle" />
            <span className="as-analytical-table-group-text">{t("UI_GROUP_TOTAL")}</span>
          </div>
        </th>
        <Cells row={null} cells={total.cells} totals={totals} renderTotal={renderTotal} />
      </tr>
    </tfoot>
  );
});

/** In place of the groups, for a user who may see no field to group by and none to total. */
export function NothingToTotal() {
  const { t } = useAsLocale();
  return (
    <div className="as-table-empty">
      <div className="as-vh-empty">
        <span className="as-vh-empty-icon i-as-grouping" aria-hidden="true" />
        <p className="as-vh-empty-title">{t("UI_GROUP_NOTHING")}</p>
      </div>
    </div>
  );
}

const SKELETON_ROWS = [0, 1, 2, 3, 4];

/** Before the first groups. */
export function GroupsSkeleton({ span }: { span: number }) {
  const [animationDelay] = useState(shimmerDelay);
  return SKELETON_ROWS.map((row) => (
    // The page of a server has a delay of its own, which may stay.
    <tr
      key={row}
      className="as-window-skeleton-row"
      aria-hidden="true"
      style={{ animationDelay }}
      suppressHydrationWarning
    >
      {Array.from({ length: span }, (_, cell) => (
        <td key={cell} className="as-window-skeleton-cell">
          {"\u00A0"}
        </td>
      ))}
    </tr>
  ));
}
