import { memo, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from "react";
import type { ColumnDef } from "@atscript/ui";
import { cellDate, getCellValue } from "@atscript/ui-table";
import { cx } from "../../class-names";
import {
  useAsRowCells,
  type AsCellView,
  type AsGrid,
  type AsRow,
  type AsRowView,
} from "../../hooks";
import { markOurs } from "./own-cells";
import { AsCellDate } from "../defaults/as-cell-date";
import { AsCellNumber } from "../defaults/as-cell-number";
import { AsTableCellValue } from "../defaults/as-table-cell-value";
import type { AsCellState, AsCellComponent, AsCells, AsSelectCellState } from "../types";
import { SelectCell } from "./select-cell";

/** How the cells of each column are rendered; the same object until that changes. */
export interface CellRenderers {
  columns: ColumnDef[];
  /** The app's functions for single columns (`cells`). */
  custom: AsCells;
  components: Readonly<Record<string, AsCellComponent>>;
  /** Whether the row works out the text of the column's cell: for the components in `STOCK`. */
  withText: (column: ColumnDef) => boolean;
  /** A cell is the app's: a row keeps its elements wherever it goes (`view.key`). */
  keyed: boolean;
}

/** Cells rendered as part of their row: a table has too many for a component each. */
export const STOCK: ReadonlySet<AsCellComponent> = new Set([
  AsTableCellValue,
  AsCellNumber,
  AsCellDate,
]);
markOurs(STOCK);

export interface TableRowProps {
  grid: AsGrid;
  view: AsRowView;
  renderers: CellRenderers;
  hasSelect: boolean;
  withFiller: boolean;
  renderSelectCell: ((cell: AsSelectCellState) => ReactNode) | undefined;
  /** Height of the row, in px. */
  height?: number;
  className?: string;
  /** For each cell: a window table renders them all at a fixed height. */
  cellStyle?: CSSProperties;
}

/** One row. It renders again when it says something else, or one of its texts does. */
export const TableRow = memo(function TableRow(props: TableRowProps & { view: { row: AsRow } }) {
  const { grid, view, renderers, hasSelect, withFiller, renderSelectCell, height } = props;
  const { className, cellStyle } = props;
  const { row, index } = view;
  const { columns, custom, components } = renderers;
  const cells = useAsRowCells(row, index, columns, renderers.withText);
  const rowProps = grid.getRowProps(view);
  return (
    <tr
      {...rowProps}
      className={
        cx(className, view.active && "as-table-row-active", rowProps.className, view.className) ||
        undefined
      }
      style={height ? { ...rowProps.style, height } : rowProps.style}
    >
      {hasSelect && (
        <SelectCell grid={grid} view={view} style={cellStyle} render={renderSelectCell} />
      )}
      {columns.map((column, i) => (
        <Cell
          key={column.path}
          row={row}
          column={column}
          cell={cells[i]!}
          custom={custom[column.path]}
          component={components[column.path]!}
          style={cellStyle}
        />
      ))}
      {withFiller && <td className="as-td-filler" role="gridcell" style={cellStyle} />}
    </tr>
  );
});

interface CellProps {
  row: AsRow;
  column: ColumnDef;
  cell: AsCellView;
  custom: AsCells[string];
  component: AsCellComponent;
  style: CSSProperties | undefined;
}

function Cell({ row, column, cell, custom, component: Component, style }: CellProps) {
  const { attributes } = cell;
  const cellProps: ComponentPropsWithoutRef<"td"> = {
    role: "gridcell",
    ...attributes,
    ...(style && { style: { ...attributes?.style, ...style } }),
  };
  if (custom) {
    return (
      <td {...cellProps}>
        <Custom render={custom} row={row} value={getCellValue(row, column.path)} column={column} />
      </td>
    );
  }
  if (!STOCK.has(Component)) {
    const value = getCellValue(row, column.path);
    return <Component row={row} value={value} column={column} cellProps={cellProps} />;
  }
  if (Component === AsCellDate) {
    const title = cellDate(getCellValue(row, column.path))?.toISOString() ?? "";
    return (
      <td title={title} {...cellProps}>
        {cell.text}
      </td>
    );
  }
  const stock =
    Component === AsCellNumber
      ? "as-cell-number as-cell-decimal"
      : column.type === "number" && "as-cell-number";
  return (
    <td {...cellProps} className={cx(stock, cellProps.className) || undefined}>
      {cell.text}
    </td>
  );
}

/** A component around the app's function, so that it may use hooks. */
const Custom = ({ render, ...cell }: AsCellState & { render: (cell: AsCellState) => ReactNode }) =>
  render(cell);
