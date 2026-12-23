import { cx } from "../../class-names";
import { useCellText } from "../../hooks";
import type { AsCellComponentProps } from "../types";

/** A number with its currency, unit and decimals. */
export function AsCellNumber({ row, column, cellProps }: AsCellComponentProps) {
  return (
    <td {...cellProps} className={cx("as-cell-number as-cell-decimal", cellProps.className)}>
      {useCellText(row, column)}
    </td>
  );
}
