import { isFilled } from "@atscript/ui-table";
import { cx } from "../../class-names";
import { useAsControls } from "../../hooks";
import type { AsTableHeaderCellProps } from "../types";
import { AsColumnMenu } from "./as-column-menu";

/** What is in a column's `<th>`: its name, how it is sorted and filtered, the button of its menu. */
export function AsTableHeaderCell(props: AsTableHeaderCellProps) {
  const { column, sort, filters } = props;
  const { columnMenu: Menu } = useAsControls({ columnMenu: AsColumnMenu });
  const filtered = filters?.some(isFilled) ?? false;
  return (
    <Menu {...props}>
      {({ isOpen, hasMenu }) => (
        // Without a menu it does nothing, so it is no tab stop either.
        <button
          type="button"
          className={cx("as-th-btn", column.type === "number" && "as-th-btn-number")}
          title={column.description}
          tabIndex={hasMenu ? undefined : -1}
          onDragStart={(event) => event.stopPropagation()}
        >
          <span className="as-th-label">{column.label}</span>
          <span className="as-th-indicators">
            {filtered && <span className="as-th-filter-badge i-as-filter" aria-hidden="true" />}
            {sort && (
              <span
                className={cx("as-th-sort", sort === "asc" ? "i-as-arrow-up" : "i-as-arrow-down")}
                aria-hidden="true"
              />
            )}
            {hasMenu && !sort && !filtered && (
              <span
                className={cx("as-th-chevron", isOpen ? "i-as-chevron-up" : "i-as-chevron-down")}
                aria-hidden="true"
              />
            )}
          </span>
        </button>
      )}
    </Menu>
  );
}
