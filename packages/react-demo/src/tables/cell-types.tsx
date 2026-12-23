import {
  createDefaultCellTypes,
  useCellText,
  type AsCellComponentProps,
} from "@atscript/react-table";

const SCOPES: Record<string, string> = {
  active: "scope-good",
  delivered: "scope-good",
  shipped: "scope-good",
  done: "scope-good",
  pending: "scope-warn",
  processing: "scope-warn",
  invited: "scope-warn",
  open: "scope-warn",
  "in-progress": "scope-warn",
  suspended: "scope-error",
  cancelled: "scope-error",
};

/** A status in its colour, with the text the stock cells show. */
function StatusBadge({ row, column, value, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  return (
    <td {...cellProps}>
      {typeof value === "string" && value !== "" && (
        <span className={`as-status-badge ${SCOPES[value] ?? "scope-neutral"}`}>{text}</span>
      )}
    </td>
  );
}

/** Ours, and the type `users.status` names (`@ui.table.type`). */
export const types = { ...createDefaultCellTypes(), status: StatusBadge };
/** The name `orders.status` gives (`@ui.table.component`). */
export const components = { "status-badge": StatusBadge };
