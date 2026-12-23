import { cx } from "../../class-names";
import { useCellText } from "../../hooks";
import type { AsCellComponentProps } from "../types";

/** A cell with its text: an option's label, a code with its name, a formatted value. */
export function AsTableCellValue({ row, column, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  const number = column.type === "number" && "as-cell-number";
  return (
    <td {...cellProps} className={cx(number, cellProps.className) || undefined}>
      {text}
    </td>
  );
}
