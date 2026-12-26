import { useEffect, useRef, type SyntheticEvent } from "react";
import type { PeriodUnit } from "@atscript/ui";
import type { LevelItem, TotalItem } from "@atscript/ui-core/table";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { useAsGroupingConfig, type UseAsGroupingConfigReturn } from "../../hooks";
import type { AsGroupingConfigProps } from "../types";
import { OrderableList } from "./orderable-list";

const valueOf = (item: LevelItem | TotalItem) => item.value;
const labelOf = (item: LevelItem) => item.label;
/** Searched by its function too. */
const totalLabel = (item: TotalItem) => `${item.label} ${item.fnName}`.trim();

/** The levels of the groups and the totals, to choose and to order: one list at a time. */
export function GroupingConfig({ value, onChange, part, onPartChange }: AsGroupingConfigProps) {
  const { t } = useAsLocale();
  const lists = useAsGroupingConfig({ value, onChange });
  const { levels, selectedLevels, totals, selectedTotals } = lists;
  const box = useRef<HTMLDivElement>(null);
  // Loaded after the dialog was opened: that has the focus until there is something to give it to.
  useEffect(() => {
    if (document.activeElement !== box.current?.closest("[role=dialog]")) return;
    box.current?.querySelector<HTMLElement>(".as-orderable-list-search")?.focus();
  }, []);
  const parts = [
    { name: "by", label: t("UI_GROUP_BY"), count: selectedLevels.length },
    { name: "totals", label: t("UI_GROUP_TOTALS"), count: selectedTotals.length },
  ] as const;
  return (
    <div ref={box} className="as-grouping-config">
      <div className="as-grouping-config-switch" role="group" aria-label={t("UI_TABLE_GROUPS")}>
        {parts.map(({ name, label, count }) => (
          <button
            key={name}
            type="button"
            className="as-grouping-config-switch-btn"
            aria-pressed={part === name}
            onClick={() => onPartChange(name)}
          >
            {label}{" "}
            <span
              className={cx("as-config-tab-count", part === name && "as-config-tab-count-active")}
            >
              {count}
            </span>
          </button>
        ))}
      </div>
      {part === "by" ? (
        <OrderableList
          key="by"
          label={t("UI_GROUP_BY")}
          items={levels}
          getValue={valueOf}
          getLabel={labelOf}
          value={selectedLevels}
          onChange={(next) => lists.set({ selectedLevels: next })}
          renderLabel={(item) => <Level {...item} lists={lists} />}
        />
      ) : (
        <OrderableList
          key="totals"
          label={t("UI_GROUP_TOTALS")}
          items={totals}
          getValue={valueOf}
          getLabel={totalLabel}
          keepOrder
          value={selectedTotals}
          onChange={(next) => lists.set({ selectedTotals: next })}
          renderLabel={(item) => (
            <Total {...item} total={totals.find((one) => one.value === item.value)} />
          )}
        />
      )}
    </div>
  );
}

interface TotalProps {
  label: string;
  total: TotalItem | undefined;
}

const Total = ({ label, total }: TotalProps) => (
  <div className="as-sorter-label">
    <span className="as-orderable-list-item-label" title={label}>
      {total?.label}
    </span>
    {total?.fnName && <span className="as-grouping-config-fn">{total.fnName}</span>}
  </div>
);

/** The item around it would be toggled, or moved. */
const stay = (event: SyntheticEvent) => event.stopPropagation();

interface LevelProps {
  label: string;
  value: string;
  lists: Pick<UseAsGroupingConfigReturn, "levelOf" | "periodsOf" | "periodOf" | "setPeriod">;
}

function Level({ label, value, lists }: LevelProps) {
  const { t } = useAsLocale();
  const level = lists.levelOf(value);
  const periods = lists.periodsOf(value);
  return (
    <div className="as-sorter-label">
      {level !== null && (
        <span className="as-sorter-index" title={t("UI_GROUP_LEVEL", { n: level })}>
          {level}
        </span>
      )}
      <span className="as-orderable-list-item-label" title={label}>
        {label}
      </span>
      {periods.length > 0 && (
        <select
          className="as-grouping-config-period"
          aria-label={`${t("UI_GROUP_PERIOD")}: ${label}`}
          value={lists.periodOf(value)}
          onChange={(event) => lists.setPeriod(value, event.target.value as PeriodUnit)}
          onClick={stay}
          onPointerDown={stay}
          onKeyDown={stay}
        >
          {periods.map((period) => (
            <option key={period.value} value={period.value}>
              {period.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
