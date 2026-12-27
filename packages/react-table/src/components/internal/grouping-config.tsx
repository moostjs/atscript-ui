import { useId } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { useAsFullNames, useAsGroupingConfig, type AsGroupingSort } from "../../hooks";
import type { AsGroupingConfigProps } from "../types";
import { ChosenList } from "./chosen-list";

/** The tab "Groups and totals" of the settings: both lists over a copy of the grouping. */
export function GroupingConfig({ value, onChange }: AsGroupingConfigProps) {
  const { t } = useAsLocale();
  const lists = useAsGroupingConfig({ value, onChange });
  const id = useId();
  useAsFullNames();
  return (
    <div className="as-grouping-config">
      <section className="as-grouping-config-half" aria-labelledby={`${id}-levels`}>
        <h3 id={`${id}-levels`} className="as-grouping-config-title">
          {t("UI_GROUP_BY")}
        </h3>
        <ChosenList lists={lists} of="levels" />
        {lists.levels.rows.length > 0 && <Sort id={`${id}-sort`} sort={lists.sort} />}
      </section>
      <section className="as-grouping-config-half" aria-labelledby={`${id}-totals`}>
        <h3 id={`${id}-totals`} className="as-grouping-config-title">
          {t("UI_GROUP_TOTALS")}
        </h3>
        <ChosenList lists={lists} of="totals" />
      </section>
      <div className="as-sr-only" role="status">
        {lists.message}
      </div>
    </div>
  );
}

/** The order of the groups. */
function Sort({ id, sort }: { id: string; sort: AsGroupingSort }) {
  const { t } = useAsLocale();
  const isUp = sort.direction === "asc";
  const direction = t(isUp ? "UI_TABLE_ASCENDING" : "UI_TABLE_DESCENDING");
  return (
    <div className="as-grouping-config-sort">
      <label className="as-grouping-config-sort-label" htmlFor={id}>
        {t("UI_GROUP_SORT_GROUPS_BY")}
      </label>
      <span className="as-grouping-config-sort-choice">
        <span className="as-select-wrap">
          <select
            id={id}
            className="as-grouping-config-sort-select"
            value={sort.by}
            onChange={(event) => sort.set(event.target.value)}
          >
            {sort.choices.map(({ value, label, reason }) => (
              <option key={value} value={value} disabled={!!reason} title={reason}>
                {label}
              </option>
            ))}
          </select>
          <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
        </span>
        <button
          type="button"
          className="as-chosen-list-btn"
          aria-label={direction}
          title={direction}
          onClick={() => sort.set(sort.by, isUp ? "desc" : "asc")}
        >
          <span className={isUp ? "i-as-arrow-up" : "i-as-arrow-down"} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
