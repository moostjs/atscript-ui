import {
  AsStatusBadge,
  createDefaultCellTypes,
  useCellText,
  type AsCellComponentProps,
} from "@atscript/react-table";
import { STATUSES } from "@atscript/vue-demo/src/client/domain/tables";

/** A status in its colour, with the text the stock cells show. */
function StatusBadge({ row, column, value, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  return (
    <td {...cellProps}>
      {typeof value === "string" && value !== "" && (
        <AsStatusBadge status={STATUSES[value] ?? "neutral"}>{text}</AsStatusBadge>
      )}
    </td>
  );
}

/** Ours, and the type `users.status` names (`@ui.table.type`). */
export const types = { ...createDefaultCellTypes(), status: StatusBadge };
/** The name `tasks.status` gives (`@ui.table.component`). */
export const components = { "status-badge": StatusBadge };
