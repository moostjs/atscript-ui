import { useState, type CSSProperties } from "react";
import type { ColumnDef } from "@atscript/ui";
import { shimmerDelay } from "@atscript/ui-core/table";
import { DEFAULT_ROW_HEIGHT_PX } from "@atscript/ui-table";
import { cx } from "../class-names";
import {
  useAsTableLayout,
  useAsTableRows,
  useAsWindowTableGrid,
  useTableOfflineNote,
  type AsGrid,
  type AsRow,
  type UseAsWindowTableGridOptions,
} from "../hooks";
import type { AsTableRenderProps } from "./as-table";
import { Table, useBodyWithFocus, useCellRenderers } from "./internal/table-body";
import {
  SelectionBanner,
  TableColumns,
  TableHead,
  TableOverlay,
  TableStatus,
} from "./internal/table-parts";
import { OfflineNote } from "./internal/offline-note";
import { TableQuickView } from "./internal/table-quick-view";
import { TableRow } from "./internal/table-row";
import { WindowScrollbar } from "./internal/window-scrollbar";

export interface AsWindowTableProps<TRow extends Record<string, any> = AsRow>
  extends UseAsWindowTableGridOptions<TRow>, AsTableRenderProps {}

/**
 * A table of any length without pages: it renders the rows in view and loads them as they are
 * scrolled to. As tall as its box, or as `rows`, `minRows` and `maxRows` say. Inside
 * `<AsTableRoot>`.
 */
export function AsWindowTable<TRow extends Record<string, any> = AsRow>(
  props: AsWindowTableProps<TRow>,
) {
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
    ...options
  } = props;
  const offlineNote = useTableOfflineNote();
  const grid = useAsWindowTableGrid(options);
  return (
    <div
      {...grid.outerProps}
      className={cx("as-table-outer-wrap as-window-table-outer-wrap", className)}
    >
      <div {...grid.aboveProps} className="as-window-table-above">
        <SelectionBanner scope="loaded" render={renderSelectionBanner} />
        {offlineNote && <OfflineNote note={offlineNote} />}
      </div>
      <div className="as-window-table-scroll-area">
        <div {...grid.containerProps} className="as-window-table-wrapper">
          <Table grid={grid} className="as-table as-table-stretch">
            <TableColumns grid={grid} />
            {!headless && (
              <TableHead grid={grid} headers={headers} renderSelectHeader={renderSelectHeader} />
            )}
            <Pool
              grid={grid}
              cells={cells}
              renderSelectCell={renderSelectCell}
              height={options.rowHeight ?? DEFAULT_ROW_HEIGHT_PX}
            />
          </Table>
          <TableStatus grid={grid} renderError={renderError} renderEmpty={renderEmpty} />
        </div>
        <WindowScrollbar />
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

/**
 * On every cell: a finger pans the table sideways, never the page up or down, as an up or down
 * drag moves the window. Not on the rows, where `touch-action` does nothing.
 */
const CELL: CSSProperties = { touchAction: "pan-x" };

interface PoolProps extends Pick<AsTableRenderProps, "cells" | "renderSelectCell"> {
  grid: AsGrid;
  height: number;
}

function Pool({ grid, cells, renderSelectCell, height }: PoolProps) {
  const { columns, select, withFiller } = useAsTableLayout(grid);
  const { rows, bodyProps } = useAsTableRows(grid);
  const renderers = useCellRenderers(grid, { cells, renderSelectCell });
  const hasSelect = select !== "none";
  return (
    <tbody {...useBodyWithFocus(bodyProps, renderers.keyed)} className="as-window-row-pool">
      {rows.map((view) =>
        view.row ? (
          <TableRow
            key={renderers.keyed ? view.key : view.slot}
            grid={grid}
            view={view as typeof view & { row: AsRow }}
            renderers={renderers}
            hasSelect={hasSelect}
            withFiller={withFiller}
            renderSelectCell={renderSelectCell}
            height={height}
            className="as-window-data-row"
            cellStyle={CELL}
          />
        ) : (
          <SkeletonRow
            key={view.slot}
            columns={columns}
            height={height}
            hasSelect={hasSelect}
            withFiller={withFiller}
            failed={view.failed ?? false}
            note={view.note}
          />
        ),
      )}
    </tbody>
  );
}

interface SkeletonRowProps {
  columns: ColumnDef[];
  height: number;
  hasSelect: boolean;
  withFiller: boolean;
  failed: boolean;
  /** Why, for the first of these rows. */
  note: string | undefined;
}

/** In place of a row that is loading, or that failed to: then it does not shimmer. */
function SkeletonRow(props: SkeletonRowProps) {
  const { columns, height, hasSelect, withFiller, failed, note } = props;
  const [delay] = useState(shimmerDelay);
  return (
    <tr
      className={failed ? "as-window-empty-row" : "as-window-skeleton-row"}
      style={{ height, animationDelay: failed ? undefined : delay }}
    >
      {hasSelect && <td className="as-window-skeleton-cell" style={CELL} />}
      {columns.map((column, i) => (
        <td key={column.path} className="as-window-skeleton-cell" style={CELL}>
          {note && i === 0 && <span className="as-window-empty-note">{note}</span>}
        </td>
      ))}
      {withFiller && <td className="as-td-filler" style={CELL} />}
    </tr>
  );
}
