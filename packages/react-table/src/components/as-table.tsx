import { useMemo, type ReactNode } from "react";
import { cx } from "../class-names";
import {
  useAsCellComponents,
  useAsTable,
  useAsTableLayout,
  useAsTableProps,
  useAsTableRows,
  type AsGrid,
  type AsRow,
  type UseAsSelectionBannerReturn,
  type UseAsTableOptions,
} from "../hooks";
import {
  SelectionBanner,
  TableColumns,
  TableHead,
  TableOverlay,
  TableStatus,
  type AsTableEmpty,
  type AsTableError,
} from "./internal/table-parts";
import { STOCK, TableRow, type CellRenderers } from "./internal/table-row";
import { useColumnCheck } from "./internal/use-column-check";
import { useStableMap } from "./internal/use-stable-map";
import type { AsCells, AsHeaders, AsSelectCell, AsSelectHeader } from "./types";

/** What `<AsTable>` and `<AsWindowTable>` render in place of ours. */
export interface AsTableRenderProps {
  /** What goes into the cells of single columns: see `AsCells`. */
  cells?: AsCells | undefined;
  /** What goes into single header cells: see `AsHeaders`. */
  headers?: AsHeaders | undefined;
  /** In place of the checkbox of a row. */
  renderSelectCell?: ((cell: AsSelectCell) => ReactNode) | undefined;
  /** In place of the checkbox in the header. */
  renderSelectHeader?: ((header: AsSelectHeader) => ReactNode) | undefined;
  renderError?: ((failure: AsTableError) => ReactNode) | undefined;
  /** When nothing matches. */
  renderEmpty?: ((empty: AsTableEmpty) => ReactNode) | undefined;
  /** In the banner that offers to select every row that matches. */
  renderSelectionBanner?: ((banner: UseAsSelectionBannerReturn) => ReactNode) | undefined;
  /** Over the table while it asks for rows, in place of the spinner. */
  loadingIndicator?: ReactNode;
  /** No header. The columns keep their widths. */
  headless?: boolean | undefined;
  /** For its outer element, next to our class. */
  className?: string | undefined;
}

export interface AsTableProps extends UseAsTableOptions, AsTableRenderProps {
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
export function AsTable(props: AsTableProps) {
  const {
    cells,
    headers,
    renderSelectCell,
    renderSelectHeader,
    renderError,
    renderEmpty,
    renderSelectionBanner,
    loadingIndicator,
    headless,
    className,
    stickyHeader = true,
    lastRow,
    ...options
  } = props;
  const grid = useAsTable(options);
  return (
    <div className={cx("as-table-outer-wrap", className)}>
      <SelectionBanner scope="page" render={renderSelectionBanner} />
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
    </div>
  );
}

/** The `<table>`: what it says of itself changes more often than what is in it. */
export function Table(props: { grid: AsGrid; className: string; children: ReactNode }) {
  const { grid, className, children } = props;
  return (
    <table {...useAsTableProps(grid)} className={className}>
      {children}
    </table>
  );
}

/** How the cells are rendered: the same object while columns and components are. */
export function useCellRenderers(grid: AsGrid, cells: AsCells | undefined): CellRenderers {
  const { columns } = useAsTableLayout(grid);
  const components = useAsCellComponents(columns);
  const custom = useStableMap(cells);
  useColumnCheck("cells", custom, columns);
  return useMemo(
    () => ({
      columns,
      custom,
      components,
      withText: ({ path }) => !custom[path] && STOCK.has(components[path]!),
    }),
    [columns, custom, components],
  );
}

interface BodyProps extends Pick<AsTableRenderProps, "cells" | "renderSelectCell"> {
  grid: AsGrid;
  height: number | undefined;
}

function Body({ grid, cells, renderSelectCell, height }: BodyProps) {
  const { select, withFiller } = useAsTableLayout(grid);
  const { rows, spaceAbove, spaceBelow, bodyProps } = useAsTableRows(grid);
  const renderers = useCellRenderers(grid, cells);
  return (
    <tbody {...bodyProps}>
      {spaceAbove > 0 && <Space height={spaceAbove} />}
      {rows.map((view) => (
        <TableRow
          key={view.index}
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
