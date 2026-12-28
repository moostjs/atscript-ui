import { useAsTextInput } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import {
  useAsValueHelpToolbar,
  useTableContext,
  useTableNavBridge,
  useTableSearch,
  type AsTableHandle,
} from "../../hooks";
import { AsFilters } from "../as-filters";
import { AsTableRoot } from "../as-table-root";
import { AsWindowTable } from "../as-window-table";
import type { AsTableControls } from "../types";

export interface ValueHelpTableProps {
  table: AsTableHandle;
  /** `"multi"`: with checkboxes. `"none"`: Enter or a double click picks a row. */
  select: "multi" | "none";
  /** It can be filtered by its columns, and its settings opened. */
  isDictionary: boolean;
  /** Picks the values of a text pasted into the search box; `false`: a text to search for. */
  paste?: ((text: string) => boolean) | undefined;
  /** What the last paste did. */
  note?: string | undefined;
}

/** It opens its own filter dialog and settings; there is nothing to ask or to save. */
const CONTROLS: AsTableControls = {
  confirmDialog: null,
  actionFormDialog: null,
  presetDialog: null,
};

/** A table to pick from, with its search and filters. */
export function ValueHelpTable({ table, ...props }: ValueHelpTableProps) {
  return (
    <AsTableRoot table={table} controls={CONTROLS}>
      <Picker {...props} />
    </AsTableRoot>
  );
}

function Picker({ select, isDictionary, paste, note }: Omit<ValueHelpTableProps, "table">) {
  const { t } = useAsLocale();
  const table = useTableContext();
  const toolbar = useAsValueHelpToolbar();
  const { searchable, showFilters, hasFilterFields, hasActiveFilters, recordCount } = toolbar;
  const { searchTerm, setSearchTerm } = useTableSearch();
  const bridge = useTableNavBridge();
  const text = useAsTextInput(searchTerm, setSearchTerm);
  return (
    <div className="as-filter-value-help">
      <div className="as-filter-value-help-toolbar">
        {searchable && (
          <div className="as-filter-value-help-search-wrap">
            <span className="as-filter-value-help-search-icon i-as-search" aria-hidden="true" />
            <input
              {...text.inputProps}
              type="text"
              className="as-filter-value-help-search"
              placeholder={t("UI_SEARCH_PLACEHOLDER")}
              autoComplete="off"
              onKeyDown={bridge.onKeyDown}
              onPaste={(event) => {
                if (paste?.(event.clipboardData.getData("text"))) event.preventDefault();
              }}
            />
          </div>
        )}
        <span className="as-filter-value-help-count">
          {isDictionary && searchable && hasFilterFields && (
            <button
              type="button"
              className={cx(
                "as-filter-value-help-filters-toggle",
                showFilters && "as-filter-value-help-filters-toggle-active",
              )}
              title={t(showFilters ? "UI_FILTER_HIDE_FILTERS" : "UI_FILTER_SHOW_FILTERS")}
              onClick={() => toolbar.set({ showFilters: !showFilters })}
            >
              <span className="i-as-filter" aria-hidden="true" />
            </button>
          )}
          <span className="as-filter-value-help-count-text">
            {recordCount === undefined
              ? ""
              : t(recordCount === 1 ? "UI_TABLE_RECORDS_ONE" : "UI_TABLE_RECORDS", {
                  count: recordCount,
                })}
          </span>
        </span>
      </div>
      {paste && (
        <p role="status" className="as-filter-value-help-note">
          {note}
        </p>
      )}
      {isDictionary && showFilters && (
        <div className="as-filter-value-help-filters">
          <AsFilters />
          <div className="as-spacer" />
          {hasActiveFilters && (
            <button
              type="button"
              className="as-filter-dialog-clear-all"
              onClick={table.resetFilters}
            >
              {t("UI_CLEAR_ALL")}
            </button>
          )}
        </div>
      )}
      <AsWindowTable
        select={select}
        columnMenu={{ sort: true, filters: isDictionary, hide: false }}
      />
    </div>
  );
}
