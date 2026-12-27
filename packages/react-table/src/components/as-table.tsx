import type { ReactNode } from "react";
import { cx } from "../class-names";
import {
  useAsTableGrid,
  useAsTableLayout,
  useAsTableRows,
  useTableOfflineNote,
  type AsGrid,
  type AsRow,
  type UseAsSelectionBannerReturn,
  type UseAsTableGridOptions,
} from "../hooks";
import { Table, useBodyWithFocus, useCellRenderers } from "./internal/table-body";
import { OfflineNote } from "./internal/offline-note";
import {
  SelectionBanner,
  TableColumns,
  TableHead,
  TableOverlay,
  TableStatus,
  type AsTableEmptyState,
  type AsTableErrorState,
} from "./internal/table-parts";
import { TableQuickView, type QuickViewRenderProps } from "./internal/table-quick-view";
import { TableRow } from "./internal/table-row";
import type { AsCells, AsHeaders, AsSelectCellState, AsSelectHeaderState } from "./types";

/** What `<AsTable>` and `<AsWindowTable>` render in place of ours. */
export interface AsTableRenderProps extends QuickViewRenderProps {
  /** What goes into the cells of single columns: see `AsCells`. */
  cells?: AsCells | undefined;
  /** What goes into single header cells: see `AsHeaders`. */
  headers?: AsHeaders | undefined;
  /** In place of the checkbox of a row. */
  renderSelectCell?: ((cell: AsSelectCellState) => ReactNode) | undefined;
  /** In place of the checkbox in the header. */
  renderSelectHeader?: ((header: AsSelectHeaderState) => ReactNode) | undefined;
  renderError?: ((failure: AsTableErrorState) => ReactNode) | undefined;
  /** When nothing matches. */
  renderEmpty?: ((empty: AsTableEmptyState) => ReactNode) | undefined;
  /** In the banner that offers to select every row that matches. */
  renderSelectionBanner?: ((banner: UseAsSelectionBannerReturn) => ReactNode) | undefined;
  /** Over the table while it asks for rows, in place of the spinner. */
  loadingIndicator?: ReactNode;
  /** No header. The columns keep their widths. */
  headless?: boolean | undefined;
  /** For its outer element, next to our class. */
  className?: string | undefined;
}

export interface AsTableProps<TRow extends Record<string, any> = AsRow>
  extends UseAsTableGridOptions<TRow>, AsTableRenderProps {
  /** The header stays while the rows scroll. Default `true`. */
  stickyHeader?: boolean | undefined;
  /** Below the rows, in the box that scrolls. */
  lastRow?: ReactNode;
}

/**
 * The table around it, page by page: header, rows, selection and keyboard. Inside `<AsTableRoot>`.
 *
 * ```tsx
 * <AsTable select="multi" cells={{ status: ({ value }) => <Badge>{String(value)}</Badge> }} />
 * ```
 */
export function AsTable<TRow extends Record<string, any> = AsRow>(props: AsTableProps<TRow>) {
  const {
    cells,
    headers,
    renderSelectCell,
    renderSelectHeader,
    renderError,
    renderEmpty,
    renderSelectionBanner,
    renderQuickViewContent,
    renderQuickViewFooter,
    loadingIndicator,
    headless,
    className,
    stickyHeader = true,
    lastRow,
    ...options
  } = props;
  const offlineNote = useTableOfflineNote();
  const grid = useAsTableGrid(options);
  return (
    <div className={cx("as-table-outer-wrap", className)}>
      <SelectionBanner scope="page" render={renderSelectionBanner} />
      {offlineNote && <OfflineNote note={offlineNote} />}
      <div {...grid.containerProps} className="as-table-scroll-container" data-virtual-scroll="">
        <Table
          grid={grid}
          className={cx("as-table", stickyHeader && "as-table-sticky", "as-table-stretch")}
        >
          <TableColumns grid={grid} />
          {!headless && (
            <TableHead grid={grid} headers={headers} renderSelectHeader={renderSelectHeader} />
          )}
          <Body
            grid={grid}
            cells={cells}
            renderSelectCell={renderSelectCell}
            height={options.virtualRowHeight}
          />
        </Table>
        <TableStatus grid={grid} renderError={renderError} renderEmpty={renderEmpty} />
        {lastRow}
      </div>
      <TableOverlay>{loadingIndicator}</TableOverlay>
      {options.quickView && (
        <TableQuickView
          renderContent={renderQuickViewContent}
          renderFooter={renderQuickViewFooter}
        />
      )}
    </div>
  );
}

interface BodyProps extends Pick<AsTableRenderProps, "cells" | "renderSelectCell"> {
  grid: AsGrid;
  height: number | undefined;
}

function Body({ grid, cells, renderSelectCell, height }: BodyProps) {
  const { select, withFiller } = useAsTableLayout(grid);
  const { rows, spaceAbove, spaceBelow, bodyProps } = useAsTableRows(grid);
  const renderers = useCellRenderers(grid, { cells, renderSelectCell });
  return (
    <tbody {...useBodyWithFocus(bodyProps, renderers.keyed)}>
      {spaceAbove > 0 && <Space height={spaceAbove} />}
      {rows.map((view) => (
        <TableRow
          key={renderers.keyed ? view.key : view.index}
          grid={grid}
          view={view as typeof view & { row: AsRow }}
          renderers={renderers}
          hasSelect={select !== "none"}
          withFiller={withFiller}
          renderSelectCell={renderSelectCell}
          height={height}
        />
      ))}
      {spaceBelow > 0 && <Space height={spaceBelow} />}
    </tbody>
  );
}

const Space = ({ height }: { height: number }) => (
  <tr aria-hidden="true">
    <td style={{ height, padding: 0, border: "none" }} />
  </tr>
);
