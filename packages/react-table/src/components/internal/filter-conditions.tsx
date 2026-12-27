import { useState } from "react";
import type { ColumnDef } from "@atscript/ui";
import { CONDITION_ROWS, MORE_ROWS } from "@atscript/ui-core/table";
import { useAsLocale } from "@atscript/react-form/locale";
import { conditionLabel, type FilterConditionType } from "@atscript/ui-table";
import { useAsControls, type AsConditionKeys, type UseTableFilterReturn } from "../../hooks";
import { AsFilterInput } from "../defaults/as-filter-input";

export interface FilterConditionsProps {
  column: ColumnDef;
  filter: UseTableFilterReturn;
  keys: AsConditionKeys;
}

/** The conditions of a filter, each an operator and a value. */
export function FilterConditions({ column, filter, keys }: FilterConditionsProps) {
  const { t } = useAsLocale();
  const { filterInput: Input } = useAsControls({ filterInput: AsFilterInput });
  const { conditions, availableConditions, filterType, hint, shortcuts } = filter;
  const [rowLimit, setRowLimit] = useState(CONDITION_ROWS);
  if (!filterType) return null;
  const hiddenCount = conditions.length - rowLimit;
  const only = conditions.length <= 1;
  const said = hint && <p className="as-filter-hint">{hint}</p>;
  if (availableConditions.length === 0) return said;
  return (
    <>
      {said}
      {conditions.slice(0, rowLimit).map((condition, index) => (
        <div
          key={keys.keyOf(index)}
          className="as-filter-condition-row"
          onPasteCapture={(event) => {
            if (filter.paste(index, event.clipboardData.getData("text"))) event.preventDefault();
          }}
        >
          <span className="as-select-wrap">
            <select
              className="as-filter-condition-select"
              value={condition.type}
              onChange={(event) =>
                filter.updateCondition(index, {
                  type: event.target.value as FilterConditionType,
                  value: [],
                })
              }
            >
              {availableConditions.map((type) => (
                <option key={type} value={type}>
                  {conditionLabel(type, filterType, t)}
                </option>
              ))}
            </select>
            <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
          </span>
          <Input
            column={filter.column ?? column}
            condition={condition}
            filterType={filterType}
            onChange={(next) => filter.updateCondition(index, next)}
          />
          <button
            type="button"
            className="as-filter-condition-remove"
            disabled={only}
            style={only ? { visibility: "hidden" } : undefined}
            aria-label={t("UI_FILTER_REMOVE_CONDITION")}
            onClick={() => keys.remove(index)}
          >
            <span className="i-as-close" aria-hidden="true" />
          </button>
        </div>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          className="as-filter-add-condition"
          onClick={() => setRowLimit(rowLimit + MORE_ROWS)}
        >
          {t("UI_FILTER_SHOW_MORE", { count: Math.min(hiddenCount, MORE_ROWS) })}
        </button>
      )}
      <div>
        <button
          type="button"
          className="as-filter-add-condition"
          onClick={() => {
            // The new one is the last.
            setRowLimit(Math.max(rowLimit, conditions.length + 1));
            filter.addCondition();
          }}
        >
          {t("UI_FILTER_ADD_CONDITION")}
        </button>
        <p role="status" className="as-filter-note">
          {filter.pasteNote}
        </p>
      </div>
      {shortcuts.length > 0 && (
        <div className="as-filter-shortcuts">
          <span className="as-filter-shortcuts-label">{t("UI_FILTER_QUICK")}</span>
          {shortcuts.map((shortcut) => (
            <button
              key={shortcut.id}
              type="button"
              className="as-filter-shortcut-btn"
              onClick={() => keys.applyShortcut(shortcut)}
            >
              {shortcut.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
