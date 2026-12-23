import {
  useLayoutEffect,
  useMemo,
  useRef,
  type ComponentPropsWithRef,
  type FocusEvent,
  type ReactNode,
} from "react";
import { useSame } from "@atscript/react-form/internal";
import { cx } from "../class-names";
import {
  useAsCellComponents,
  useAsTableGrid,
  useAsTableLayout,
  useAsTableProps,
  useAsTableRows,
  type AsGrid,
  type AsRow,
  type UseAsSelectionBannerReturn,
  type UseAsTableGridOptions,
} from "../hooks";
import { isInside } from "../events";
import { mayHaveState } from "./internal/own-cells";
import { hasNoFocus } from "./internal/as-popover";
import {
  SelectionBanner,
  TableColumns,
  TableHead,
  TableOverlay,
  TableStatus,
  type AsTableEmptyState,
  type AsTableErrorState,
} from "./internal/table-parts";
import { STOCK, TableRow, type CellRenderers } from "./internal/table-row";
import { useColumnCheck } from "./internal/use-column-check";
import type { AsCells, AsHeaders, AsSelectCellState, AsSelectHeaderState } from "./types";

/** What `<AsTable>` and `<AsWindowTable>` render in place of ours. */
export interface AsTableRenderProps {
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

export interface AsTableProps extends UseAsTableGridOptions, AsTableRenderProps {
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
  const grid = useAsTableGrid(options);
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

const NO_CELLS: AsCells = {};

/** How the cells are rendered: the same object while columns and components are. */
export function useCellRenderers(
  grid: AsGrid,
  { cells, renderSelectCell }: Pick<AsTableRenderProps, "cells" | "renderSelectCell">,
): CellRenderers {
  const { columns } = useAsTableLayout(grid);
  const components = useAsCellComponents(columns);
  const custom = useSame(cells) ?? NO_CELLS;
  useColumnCheck("cells", custom, columns);
  const ownSelect = !!renderSelectCell;
  return useMemo(
    () => ({
      columns,
      custom,
      components,
      withText: ({ path }) => !custom[path] && STOCK.has(components[path]!),
      keyed: ownSelect || columns.some((column) => mayHaveState(column, custom, components)),
    }),
    [columns, custom, components, ownSelect],
  );
}

/**
 * The props of a `<tbody>` whose rows may go and take the focus with them: the body has it then,
 * so the keys go on working. For rows that are `keyed`; others stay and show something else.
 */
export function useBodyWithFocus<P extends ComponentPropsWithRef<"tbody">>(
  props: P,
  keyed: boolean,
): P {
  /** The body, while the focus is in it. */
  const focused = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (keyed && focused.current && hasNoFocus()) focused.current.focus({ preventScroll: true });
  });
  return {
    ...props,
    onFocus(event: FocusEvent<HTMLElement>) {
      if (isInside(event)) focused.current = event.currentTarget;
    },
    // Not told for an element that is taken away.
    onBlur(event: FocusEvent<HTMLElement>) {
      if (!event.currentTarget.contains(event.relatedTarget)) focused.current = null;
    },
  };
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
