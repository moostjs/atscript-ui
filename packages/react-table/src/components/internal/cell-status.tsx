import { cellDate } from "@atscript/ui-table";
import { cx } from "../../class-names";
import { useCellStatus, useCellText } from "../../hooks";
import { AsCellDate } from "../defaults/as-cell-date";
import { AsCellNumber } from "../defaults/as-cell-number";
import { AsCellUnion } from "../defaults/as-cell-union";
import { AsTableCellValue } from "../defaults/as-table-cell-value";
import type { AsCellComponent, AsCellComponentProps } from "../types";
import { markOurs } from "./own-cells";
import { StatusIcon } from "./status-icon";

/** The stock cells with one value: they can show a status, and open a quick view. */
export const WITH_ONE_VALUE: ReadonlySet<AsCellComponent> = new Set([
  AsTableCellValue,
  AsCellNumber,
  AsCellDate,
  AsCellUnion,
]);

/**
 * In place of a stock cell, for a column with a `cellStatus` function. Other columns keep their
 * cells, and pay nothing for it.
 */
export function CellStatus(props: AsCellComponentProps) {
  const { row, value, column, cellProps } = props;
  const text = useCellText(row, column);
  const info = useCellStatus(row, column);
  // A list keeps its chips, an object its button.
  if (value !== null && typeof value === "object") return <AsCellUnion {...props} />;
  const isBadge = !!column.options && text !== "";
  const date = /^(date|datetime|relative)$/.test(column.type)
    ? (cellDate(value)?.toISOString() ?? "")
    : undefined;
  const number = column.type === "number" && "as-cell-number as-cell-decimal";
  return (
    <td title={date} {...cellProps} className={cx(number, cellProps.className) || undefined}>
      {info ? (
        <span
          className={isBadge ? "as-status-badge" : "as-cell-status"}
          data-as-status={info.status}
          title={info.text}
        >
          <StatusIcon info={info} isAlone={!isBadge} />
          {text}
        </span>
      ) : (
        text
      )}
    </td>
  );
}
markOurs([CellStatus]);
