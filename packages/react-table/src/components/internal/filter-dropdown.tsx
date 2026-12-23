import type { CSSProperties } from "react";
import type { ColumnDef } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import type { UseAsPickerReturn } from "@atscript/react-form";
import { columnWidthStyle } from "@atscript/ui-core/table";
import { getCellValue, textAround } from "@atscript/ui-table";
import { useAsCellComponents, useAsControls, type AsRow, type useAsFilterField } from "../../hooks";
import { AsTableHeaderCell } from "../defaults/as-table-header-cell";
import type { AsTableHeaderCellProps } from "../types";

export interface FilterDropdownProps {
  column: ColumnDef;
  field: ReturnType<typeof useAsFilterField>;
  list: UseAsPickerReturn<AsRow>;
}

const VIEWPORT: CSSProperties = {
  position: "relative",
  flex: 1,
  overflow: "auto",
  scrollbarWidth: "none",
};

const nothing = () => {};
/** The header says what the columns are, and does nothing. */
const NO_MENU: Omit<AsTableHeaderCellProps, "column"> = {
  sortDirection: null,
  filters: undefined,
  columnMenu: { sort: false, filters: false, hide: false },
  widthEntry: undefined,
  onSort: nothing,
  onHide: nothing,
  onFilter: nothing,
  onFiltersOff: nothing,
  onResetWidth: nothing,
};

/**
 * What is below a filter field: the column's values as a table whose rows are the options, and the
 * buttons under it. None of them is a tab stop: F4 is "See all", Ctrl or Cmd with Backspace is
 * "Reset", and Tab goes on to the next field.
 */
export function FilterDropdown({ column, field, list }: FilterDropdownProps) {
  const { t } = useAsLocale();
  const { columns, shown, querying, queryError, chips, count, countLabel } = field;
  const components = useAsCellComponents(columns);
  const { headerCell: Header } = useAsControls({ headerCell: AsTableHeaderCell });
  const { ref, ...listProps } = list.listProps;
  return (
    <>
      <div tabIndex={-1} style={VIEWPORT}>
        <div className="as-filter-field-dropdown-body">
          <div ref={ref} className="as-table-scroll-container" data-virtual-scroll="" tabIndex={-1}>
            <table className="as-table as-table-sticky as-table-stretch" role="presentation">
              <colgroup>
                <col className="as-col-select" />
                {columns.map((c) => (
                  <col key={c.path} data-column-path={c.path} style={columnWidthStyle({}, c)} />
                ))}
                <col className="as-col-filler" />
              </colgroup>
              <thead>
                <tr>
                  <th className="as-th-select" />
                  {columns.map((c) => (
                    <th key={c.path} data-column-path={c.path} style={columnWidthStyle({}, c)}>
                      <Header column={c} {...NO_MENU} />
                    </th>
                  ))}
                  <th className="as-th-filler" />
                </tr>
              </thead>
              <tbody {...listProps} aria-label={column.label}>
                {!queryError &&
                  shown.map((row, index) => {
                    const option = list.getOptionProps(row, index);
                    return (
                      <tr key={option.id} {...option}>
                        <td className="as-td-select">
                          <span className="as-table-checkbox">
                            {field.isPicked(row) && (
                              <span className="as-table-checkbox-tick" aria-hidden="true" />
                            )}
                          </span>
                        </td>
                        {columns.map((c) => {
                          const Cell = components[c.path]!;
                          const value = getCellValue(row, c.path);
                          return (
                            <Cell key={c.path} row={row} value={value} column={c} cellProps={{}} />
                          );
                        })}
                        <td className="as-td-filler" />
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            {queryError && <Failed error={queryError} />}
          </div>
          {querying && (
            <div className="as-table-query-overlay">
              <span className="as-table-query-overlay-icon" aria-hidden="true" />
            </div>
          )}
        </div>
        {!queryError && !querying && shown.length === 0 && <Empty search={field.search} />}
      </div>
      {(chips.length > 0 || count > 10) && (
        <div
          className="as-filter-field-dropdown-footer"
          // The focus stays in the input, also when the press takes its button away.
          onMouseDown={(event) => event.preventDefault()}
        >
          {chips.length > 0 && (
            <button type="button" tabIndex={-1} onClick={field.clear}>
              <span>{t("UI_RESET")}</span>
            </button>
          )}
          {count > 10 && (
            <button type="button" tabIndex={-1} onClick={field.openDialog}>
              <span>{t("UI_FILTER_SEE_ALL", { count: countLabel })}</span>
              <span className="as-kbd">F4</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

const Failed = ({ error }: { error: Error }) => {
  const { t } = useAsLocale();
  return (
    <div className="as-table-error">
      <div className="as-vh-empty">
        <span className="as-vh-error-icon i-as-warning" aria-hidden="true" />
        <p className="as-vh-empty-title">{t("UI_TABLE_LOAD_FAILED")}</p>
        <p className="as-vh-empty-body">{error.message}</p>
      </div>
    </div>
  );
};

function Empty({ search }: { search: string }) {
  const { t } = useAsLocale();
  const [before, words, after] = textAround(t, "UI_TABLE_NO_MATCH_SEARCH", "term", {
    term: search,
  });
  return (
    <div className="as-vh-empty">
      <span className="as-vh-empty-icon i-as-search" aria-hidden="true" />
      <p className="as-vh-empty-title">{t("UI_TABLE_NO_MATCHING")}</p>
      <p className="as-vh-empty-body">
        {search ? (
          <>
            {before}
            {words && <span className="as-vh-empty-code">&quot;{words}&quot;</span>}
            {after}
          </>
        ) : (
          t("UI_TABLE_NO_ENTRIES")
        )}
      </p>
    </div>
  );
}
