import type { PeriodUnit, TotalFn } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { useAsGroupingConfig, type AsLevelList, type AsTotalList } from "../../hooks";
import type { AsGroupingConfigProps } from "../types";

/** The levels of the groups and the totals, to choose. */
export function GroupingConfig({ value, onChange }: AsGroupingConfigProps) {
  const { t } = useAsLocale();
  const { levels, totals, message } = useAsGroupingConfig({ value, onChange });
  return (
    <div className="as-grouping-config">
      <section aria-label={t("UI_GROUP_BY")}>
        <ol aria-label={t("UI_GROUP_BY")}>
          {levels.rows.map(({ id, label, period, periods }) => (
            <li key={id} data-as-row={id}>
              <span>{label}</span>
              {period && (
                <select
                  className="as-grouping-config-period"
                  aria-label={`${t("UI_GROUP_PERIOD")}: ${label}`}
                  value={period}
                  onChange={(event) => levels.setPeriod(id, event.target.value as PeriodUnit)}
                >
                  {periods.map((one) => (
                    <option key={one.value} value={one.value}>
                      {one.label}
                    </option>
                  ))}
                </select>
              )}
              <Remove label={label} onRemove={() => levels.remove(id)} />
            </li>
          ))}
        </ol>
        <Add label={t("UI_GROUP_ADD_LEVEL")} list={levels} />
      </section>
      <section aria-label={t("UI_GROUP_TOTALS")}>
        <ol aria-label={t("UI_GROUP_TOTALS")}>
          {totals.rows.map(({ id, label, total, fns, next }) => (
            <li key={id} data-as-row={id}>
              <span>{label}</span>
              {next && (
                <select
                  className="as-grouping-config-period"
                  aria-label={label}
                  value={total.fn}
                  onChange={(event) => totals.setFn(id, event.target.value as TotalFn)}
                >
                  {fns.map((fn) => (
                    <option key={fn.value} value={fn.value} disabled={fn.taken}>
                      {fn.label}
                    </option>
                  ))}
                </select>
              )}
              <Remove label={label} onRemove={() => totals.remove(id)} />
            </li>
          ))}
        </ol>
        <Add label={t("UI_GROUP_ADD_TOTAL")} list={totals} />
      </section>
      <span className="as-sr-only" role="status">
        {message}
      </span>
    </div>
  );
}

function Remove({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { t } = useAsLocale();
  return (
    <button
      type="button"
      className="as-grouping-btn"
      aria-label={`${t("UI_REMOVE")} ${label}`}
      onClick={onRemove}
    >
      <span className="i-as-close" aria-hidden="true" />
    </button>
  );
}

function Add({ label: name, list }: { label: string; list: AsLevelList | AsTotalList }) {
  const { t } = useAsLocale();
  return (
    <div role="group" aria-label={name}>
      {list.addable.map(({ field, label, again }) => (
        <button
          key={field}
          type="button"
          className="as-grouping-btn"
          onClick={() => list.add(field)}
        >
          {again ? `${label} ${t("UI_GROUP_AGAIN")}` : label}
        </button>
      ))}
    </div>
  );
}
