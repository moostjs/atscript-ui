import {
  memo,
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import {
  shimmerDelay,
  tallOf,
  type FailedGroupsRow,
  type GroupRow,
  type GroupWay,
  type MoreGroupsRow,
  type TotalCell,
  type TotalHeader,
  type TotalLine,
} from "@atscript/ui-core/table";
import type { SelectionQuery } from "@atscript/ui-table";
import { cx } from "../../class-names";
import type { AsLevelList, UseTableGroupsReturn } from "../../hooks";
import { Custom } from "./custom";
import type { GroupFocus } from "./group-focus";
import { SearchNote } from "./search-note";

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
  /** Where the page with its rows is, when a click on its name leads to one. */
  href: string | undefined;
  /** What a click on its name does. */
  open: () => void;
}

const levelStyle = (level: number) => ({ "--as-group-level": level }) as CSSProperties;

interface TotalLabelProps extends Pick<TotalHeader, "label" | "fn"> {
  /** Of the name alone. */
  ref?: Ref<HTMLSpanElement>;
}

/** The label of a total, which can be cut, and its function unless it is the usual one. */
export const TotalLabel = ({ label, fn, ref }: TotalLabelProps) => (
  <>
    <span ref={ref} className="as-th-label-name" data-as-name="">
      {label}
    </span>
    {fn && (
      <>
        {" "}
        <span className="as-th-label-fn">{fn}</span>
      </>
    )}
  </>
);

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
  /** Follows the link to the page with its rows. */
  onFollow: (row: GroupRow, event: MouseEvent) => void;
  opens: GroupWay["opens"];
  /** Of that page. */
  href: string | undefined;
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
            state={{
              row,
              text,
              filter: filterOf(row),
              href: props.href,
              open: () => props.onOpenRows(row),
            }}
          />
        ) : (
          <GroupLabel {...props} />
        )}
      </th>
      <Cells row={row} cells={row.cells} totals={totals} renderTotal={renderTotal} />
      {/* Below the button that brings the usual totals. */}
      {row.cells.length === 0 && <td />}
    </tr>
  );
});

function GroupLabel(props: GroupRowViewProps) {
  const { row, opens, href, focus, renderGroup, onToggle, onOpenRows } = props;
  const { t } = useAsLocale();
  const { key, canOpen, open, loading, text, parents } = row;
  const isLink = !canOpen && opens === "page";
  const icon = !canOpen
    ? opens && (isLink ? "i-as-arrow-right" : "i-as-rows")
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
          isLink && "as-analytical-table-group-link",
        )}
      >
        {parents && <span className="as-sr-only">{`${parents} / `}</span>}
        {renderGroup ? <Custom render={renderGroup} state={{ row, text }} /> : text}
      </span>
      {!canOpen && opens && <span className="as-sr-only">{`, ${t("UI_GROUP_SHOW_ROWS")}`}</span>}
    </>
  );
  if (!canOpen && !opens) return <div className="as-analytical-table-group-label">{label}</div>;
  if (isLink) {
    return (
      <a
        ref={(link) => focus.register(key, link)}
        className="as-analytical-table-group-label"
        href={href}
        onClick={(event) => props.onFollow(row, event)}
      >
        {label}
      </a>
    );
  }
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

interface FailedTextProps {
  error: Error;
  text: string;
  /** Without it nothing can be asked again. */
  onRetry: (() => void) | undefined;
}

/** What could not be loaded, and a button that asks again. */
export function FailedText(props: FailedTextProps) {
  const { t } = useAsLocale();
  return (
    <>
      <span className="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
      <span className="as-analytical-table-note-text" title={props.error.message}>
        {props.text}
      </span>
      {props.onRetry && (
        <button type="button" className="as-analytical-table-note-btn" onClick={props.onRetry}>
          {t("UI_GROUP_TRY_AGAIN")}
        </button>
      )}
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
    <tfoot className="as-analytical-table-total" data-tall={tallOf(total)}>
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

/** In place of the groups while no level is chosen: the first ones there are. */
export function NoLevels({ span, levels, onAdd }: NoLevelsProps) {
  const { t } = useAsLocale();
  return (
    <tr>
      <td colSpan={span} className="as-analytical-table-note-cell">
        <div className="as-analytical-table-note">
          <span className="as-analytical-table-note-text">{t("UI_GROUP_NO_LEVELS")}</span>
          {levels.addable.slice(0, 3).map(({ field, label }) => (
            <button
              key={field}
              type="button"
              className="as-grouping-btn"
              onClick={() => onAdd(field)}
            >
              <span className="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
              <span className="as-grouping-btn-label">{label}</span>
            </button>
          ))}
        </div>
      </td>
    </tr>
  );
}

interface NoLevelsProps extends Pick<NoteProps, "span"> {
  levels: AsLevelList;
  onAdd: (field: string) => void;
}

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

/** In place of the groups while the rows are searched and the server has no totals for that. */
export function NoSearch({ note, onClear }: ComponentProps<typeof SearchNote>) {
  const { t } = useAsLocale();
  if (note === "quiet") {
    return (
      <div className="as-table-empty">
        <SearchNote note={note} onClear={onClear} />
      </div>
    );
  }
  return (
    <div className="as-table-empty" role="status">
      <div className="as-vh-empty">
        <span className="as-vh-empty-icon i-as-search" aria-hidden="true" />
        <p className="as-vh-empty-title">{t("UI_GROUP_NO_SEARCH")}</p>
        <button type="button" className="as-vh-empty-clear" onClick={onClear}>
          {t("UI_GROUP_CLEAR_SEARCH")}
        </button>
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
