import { cellDate } from "@atscript/ui-table";
import { useCellText } from "../../hooks";
import type { AsCellComponentProps } from "../types";

/** A date in the cell locale; its tooltip has the exact time (ISO). */
export function AsCellDate({ row, value, column, cellProps }: AsCellComponentProps) {
  return (
    <td title={cellDate(value)?.toISOString() ?? ""} {...cellProps}>
      {useCellText(row, column)}
    </td>
  );
}
