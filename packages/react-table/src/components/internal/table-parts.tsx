import { memo, useLayoutEffect, useRef, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import {
  useAsColumnStyles,
  useAsControls,
  useAsHeaderLabel,
  useAsSelectAll,
  useAsSelectionBanner,
  useAsTableHeader,
  useAsTableLayout,
  useAsTableStatus,
  useTableState,
  type AsGrid,
  type AsHeaderCellView,
  type AsMeasuredProps,
  type UseAsSelectionBannerReturn,
  type UseAsTableHeaderReturn,
  type UseAsTableStatusReturn,
} from "../../hooks";
import { AsTableHeaderCell } from "../defaults/as-table-header-cell";
import type { AsHeaders, AsSelectHeaderState } from "../types";
import { useColumnCheck } from "./use-column-check";

/** The widths of the columns. The columns are those of the cells of a row, in the same order. */
export function TableColumns({ grid }: { grid: AsGrid }) {
  const { columns, select, withFiller } = useAsTableLayout(grid);
  const styles = useAsColumnStyles(grid);
  return (
    <colgroup>
      {select !== "none" && <col className="as-col-select" />}
      {columns.map((column, index) => (
        <col key={column.path} data-column-path={column.path} style={styles[index]} />
      ))}
      {withFiller && <col className="as-col-filler" />}
    </colgroup>
  );
}

export interface TableHeadProps {
  grid: AsGrid;
  headers: AsHeaders | undefined;
  renderSelectHeader: ((header: AsSelectHeaderState) => ReactNode) | undefined;
}

export function TableHead({ grid, headers, renderSelectHeader }: TableHeadProps) {
  const { columns, select, withFiller } = useAsTableLayout(grid);
  useColumnCheck("headers", headers, columns);
  const { cells, columnMenu, reorderable, resizable } = useAsTableHeader(grid);
  return (
    <thead>
      <tr aria-rowindex={1}>
        {select !== "none" && (
          <th className="as-th-select">
            <SelectAll grid={grid} render={renderSelectHeader} />
          </th>
        )}
        {cells.map((view) => (
          <HeaderCell
            key={view.column.path}
            grid={grid}
            view={view}
            columnMenu={columnMenu}
            reorderable={reorderable}
            resizable={resizable}
            render={headers?.[view.column.path]}
          />
        ))}
        {withFiller && <th className="as-th-filler" />}
      </tr>
    </thead>
  );
}

interface HeaderCellProps extends Omit<UseAsTableHeaderReturn, "cells"> {
  grid: AsGrid;
  view: AsHeaderCellView;
  render: AsHeaders[string];
}

function headerClass(view: AsHeaderCellView, reorderable: boolean): string | undefined {
  const { column, drop, dragging, resizing } = view;
  const names = cx(
    reorderable && "as-th-reorderable",
    dragging && "as-th-dragging",
    drop === "before" && "as-th-drop-indicator-before",
    drop === "after" && "as-th-drop-indicator-after",
    resizing && "as-th-resizing",
    column.fixed && "as-th-fixed",
  );
  return names || undefined;
}

const HeaderCell = memo(function HeaderCell(props: HeaderCellProps) {
  const { grid, view, columnMenu, reorderable, resizable, render } = props;
  const { column, sort } = view;
  const { headerCell: Content } = useAsControls({ headerCell: AsTableHeaderCell });
  const label = useAsHeaderLabel(column);
  let content: ReactNode;
  if (render) content = <Custom render={render} column={column} />;
  else if (!column.fixed) {
    content = (
      <Content
        column={column}
        sort={sort}
        filters={view.filters}
        columnMenu={columnMenu}
        width={view.width}
        {...grid.getColumnHandlers(column)}
      />
    );
  }
  return (
    <th
      {...grid.getHeaderProps(view)}
      aria-label={label}
      className={headerClass(view, reorderable)}
    >
      {content}
      {resizable && !column.fixed && <div {...grid.resizeProps} className="as-th-resize-handle" />}
    </th>
  );
});

/** A component around the app's function, so that it may use hooks. */
const Custom = ({
  render,
  column,
}: Pick<AsHeaderCellView, "column"> & { render: NonNullable<AsHeaders[string]> }) =>
  render({ column });

function SelectAll({
  grid,
  render,
}: {
  grid: AsGrid;
  render: TableHeadProps["renderSelectHeader"];
}) {
  const { controlProps, ...header } = useAsSelectAll(grid);
  const { state } = header;
  if (render) return render(header);
  if (!state) return null;
  return (
    <span
      {...controlProps}
      className={cx(
        "as-table-checkbox",
        state === "all" && "as-table-checkbox-checked",
        state === "some" && "as-table-checkbox-indeterminate",
      )}
    >
      {state === "all" && <span className="as-table-checkbox-tick" aria-hidden="true" />}
      {state === "some" && <span className="as-table-checkbox-dash" />}
    </span>
  );
}

/** What `renderError` gets. */
export interface AsTableErrorState {
  error: Error;
  retry: (() => void) | undefined;
}

/** What `renderEmpty` gets. */
export interface AsTableEmptyState {
  searchTerm: string;
  hasActiveFilters: boolean;
  clearFilters: () => void;
}

interface StatusRenders {
  renderError?: ((failure: AsTableErrorState) => ReactNode) | undefined;
  renderEmpty: ((empty: AsTableEmptyState) => ReactNode) | undefined;
}

export const TableStatus = ({ grid, ...renders }: StatusRenders & { grid: AsGrid }) => (
  <StatusBlock {...renders} status={useAsTableStatus(grid)} />
);

/** In place of the rows, or of the groups: loading failed, or nothing matches. */
export function StatusBlock({
  status,
  renderError,
  renderEmpty,
}: StatusRenders & { status: UseAsTableStatusReturn }) {
  const { t } = useAsLocale();
  const { error, retry, searchTerm, hasActiveFilters, clearFilters, noMatchText } = status;
  if (error) {
    return (
      <div className="as-table-error">
        {renderError ? (
          renderError({ error, retry })
        ) : (
          <div className="as-vh-empty">
            <span className="as-vh-error-icon i-as-warning" aria-hidden="true" />
            <p className="as-vh-empty-title">{t("UI_TABLE_LOAD_FAILED")}</p>
            <p className="as-vh-empty-body">{error.message}</p>
            {retry && (
              <button type="button" className="as-vh-empty-clear" onClick={retry}>
                <span className="i-as-refresh" aria-hidden="true" />
                {t("UI_RETRY")}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  if (status.kind !== "empty") return null;
  const [before, words, after] = noMatchText;
  return (
    <div className="as-table-empty">
      {renderEmpty ? (
        renderEmpty({ searchTerm, hasActiveFilters, clearFilters })
      ) : (
        <div className="as-vh-empty">
          <span className="as-vh-empty-icon i-as-search" aria-hidden="true" />
          <p className="as-vh-empty-title">{t("UI_TABLE_NO_MATCHING")}</p>
          <p className="as-vh-empty-body">
            {searchTerm ? (
              <>
                {before}
                {words && <span className="as-vh-empty-code">&quot;{words}&quot;</span>}
                {after}
              </>
            ) : (
              t(hasActiveFilters ? "UI_TABLE_NO_MATCH_FILTERS" : "UI_TABLE_NO_ENTRIES")
            )}
          </p>
          {(searchTerm || hasActiveFilters) && (
            <button type="button" className="as-vh-empty-clear" onClick={clearFilters}>
              <span className="i-as-refresh" aria-hidden="true" />
              {t("UI_TABLE_CLEAR_FILTERS")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Over the table while its rows are asked for. */
export function TableOverlay({ children }: { children: ReactNode | undefined }) {
  const loading = useTableState((state) => state.loading);
  return loading && <QueryOverlay>{children}</QueryOverlay>;
}

export const QueryOverlay = ({ children }: { children?: ReactNode }) => (
  <div className="as-table-query-overlay">
    {children ?? <span className="as-table-query-overlay-icon" aria-hidden="true" />}
  </div>
);

export interface SelectionBannerProps {
  scope: "page" | "loaded";
  /** For its element. */
  measure?: AsMeasuredProps;
  render: ((banner: UseAsSelectionBannerReturn) => ReactNode) | undefined;
}

/**
 * Its element stays while the table selects several rows, so that screen readers hear what comes
 * into it.
 */
export function SelectionBanner({ scope, measure, render }: SelectionBannerProps) {
  const { t } = useAsLocale();
  const banner = useAsSelectionBanner(scope);
  const { kind, live, text, totalCount } = banner;
  const button = useRef<HTMLButtonElement>(null);
  /** The table around, while a button of the banner was used that had the focus. */
  const usedIn = useRef<Element | null>(null);
  // The button is another one now, or gone: the focus must not go with it.
  useLayoutEffect(() => {
    const table = usedIn.current;
    if (!table) return;
    usedIn.current = null;
    const next =
      button.current ?? table.querySelector<HTMLElement>(".as-th-select [role=checkbox][tabindex]");
    next?.focus();
  }, [kind]);
  function keepFocus() {
    const { current } = button;
    const focused = !!current && current === document.activeElement;
    usedIn.current = focused ? current.closest(".as-table-outer-wrap") : null;
  }
  const selectAllMatching = () => {
    keepFocus();
    banner.selectAllMatching();
  };
  const clearSelection = () => {
    keepFocus();
    banner.clearSelection();
  };
  if (!live) return null;
  const offer = kind === "offer";
  return (
    <div
      {...measure}
      role="status"
      aria-live="polite"
      className={kind ? "as-selection-banner" : "as-sr-only"}
      data-kind={kind}
    >
      {kind && render && (
        <CustomBanner
          {...banner}
          render={render}
          selectAllMatching={selectAllMatching}
          clearSelection={clearSelection}
        />
      )}
      {kind && !render && (
        <>
          <span className="as-selection-banner-text">{text}</span>
          <button
            key={kind}
            ref={button}
            type="button"
            className="as-selection-banner-btn"
            data-select-all-matching={offer ? "" : undefined}
            data-clear-selection={offer ? undefined : ""}
            onClick={offer ? selectAllMatching : clearSelection}
          >
            {offer
              ? t("UI_TABLE_SELECT_ALL_MATCHING", { count: totalCount })
              : t("UI_CLEAR_SELECTION")}
          </button>
        </>
      )}
    </div>
  );
}

function CustomBanner({
  render,
  ...banner
}: UseAsSelectionBannerReturn & { render: NonNullable<SelectionBannerProps["render"]> }) {
  return render(banner);
}
