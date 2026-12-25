import type { CSSProperties, ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import type { AsGrid, AsRowView } from "../../hooks";
import type { AsSelectCellState } from "../types";

export interface SelectCellProps {
  grid: AsGrid;
  view: AsRowView;
  style?: CSSProperties;
  render: ((cell: AsSelectCellState) => ReactNode) | undefined;
}

/** The cell with the control that selects a row. */
export function SelectCell({ grid, view, style, render }: SelectCellProps) {
  const { selected, selectable, reason } = view;
  return (
    <td className="as-td-select" role="gridcell" style={style} data-reason={reason}>
      {render ? (
        render({
          row: view.row!,
          index: view.index,
          selected,
          selectable,
          reason,
          toggle: () => grid.toggleRow(view),
        })
      ) : (
        <Checkbox grid={grid} view={view} />
      )}
    </td>
  );
}

function Checkbox({ grid, view }: Pick<SelectCellProps, "grid" | "view">) {
  const { t } = useAsLocale();
  const { selected, selectable, reason } = view;
  let label = t("UI_TABLE_SELECT_ROW");
  if (!selectable) {
    label = reason
      ? t("UI_TABLE_SELECT_ROW_REASON", { reason })
      : t("UI_TABLE_SELECT_ROW_DISABLED");
  }
  return (
    <span
      {...grid.getSelectProps(view)}
      className={cx(
        "as-table-checkbox",
        selected && "as-table-checkbox-checked",
        !selectable && "as-table-checkbox-disabled",
      )}
      aria-label={label}
    >
      {selected && <span className="as-table-checkbox-tick" aria-hidden="true" />}
    </span>
  );
}
