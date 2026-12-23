import { isFilled } from "@atscript/ui-table";
import { cx } from "../../class-names";
import { useAsControls } from "../../hooks";
import type { AsTableHeaderCellProps } from "../types";
import { AsColumnMenu } from "./as-column-menu";

/** What is in a column's `<th>`: its name, how it is sorted and filtered, the button of its menu. */
export function AsTableHeaderCell(props: AsTableHeaderCellProps) {
  const { column, sortDirection, columnMenu, filters, ...rest } = props;
  const { columnMenu: Menu } = useAsControls({ columnMenu: AsColumnMenu });
  const filtered = filters?.some(isFilled) ?? false;
  return (
    <Menu {...rest} column={column} order={sortDirection} filters={filters} config={columnMenu}>
      {({ open, hasMenu }) => (
        // Without a menu it does nothing, so it is no tab stop either.
        <button
          type="button"
          className="as-th-btn"
          tabIndex={hasMenu ? undefined : -1}
          onDragStart={(event) => event.stopPropagation()}
        >
          <span className="as-th-label">{column.label}</span>
          <span className="as-th-indicators">
            {filtered && <span className="as-th-filter-badge i-as-filter" aria-hidden="true" />}
            {sortDirection && (
              <span
                className={cx(
                  "as-th-sort",
                  sortDirection === "asc" ? "i-as-arrow-up" : "i-as-arrow-down",
                )}
                aria-hidden="true"
              />
            )}
            {hasMenu && !sortDirection && !filtered && (
              <span
                className={cx("as-th-chevron", open ? "i-as-chevron-up" : "i-as-chevron-down")}
                aria-hidden="true"
              />
            )}
          </span>
        </button>
      )}
    </Menu>
  );
}
