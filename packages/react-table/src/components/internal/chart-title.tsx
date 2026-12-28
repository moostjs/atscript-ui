import { Fragment, useState } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { chartMenu } from "@atscript/ui-core/table";
import type { UseTableChartReturn } from "../../hooks";
import { GroupingMenu, GroupingMenuItem, GroupingMenuSeparator } from "./grouping-menu";

export interface ChartTitleProps {
  chart: UseTableChartReturn;
  id: string;
}

/** The title of a chart; with something to choose it is a button with the menu "By" and "Shows". */
export function ChartTitle({ chart, id }: ChartTitleProps) {
  const { t } = useAsLocale();
  /**
   * The title changes with the points, when the menu is closed for long: a screen reader hears of
   * it then. Here the title that a choice was made at.
   */
  const [before, setBefore] = useState<string>();
  const menu = chartMenu(chart, t);
  if (menu.length === 0) {
    return (
      <span className="as-chart-title" id={id}>
        <Words chart={chart} />
      </span>
    );
  }
  return (
    <span className="as-chart-title">
      <GroupingMenu
        label={t("UI_CHART_MENU")}
        button={
          <button type="button" className="as-chart-title-btn">
            <span className="as-chart-title-text" id={id}>
              <Words chart={chart} />
            </span>
            <span className="as-chart-title-chevron i-as-chevron-down" aria-hidden="true" />
          </button>
        }
      >
        {menu.map(({ label, choices, set }, i) => (
          <Fragment key={label}>
            {i > 0 && <GroupingMenuSeparator />}
            <div role="group" aria-label={label}>
              {menu.length > 1 && (
                <div className="as-column-menu-label" aria-hidden="true">
                  {label}
                </div>
              )}
              {choices.map((one) => (
                <GroupingMenuItem
                  key={one.key}
                  label={one.label}
                  detail={one.period}
                  checked={one.isChosen}
                  onSelect={() => {
                    setBefore(chart.title);
                    set(one.key);
                  }}
                />
              ))}
            </div>
          </Fragment>
        ))}
      </GroupingMenu>
      <span className="as-sr-only" role="status">
        {before !== undefined && before !== chart.title ? chart.title : ""}
      </span>
    </span>
  );
}

/** The title, and "only the last 12". */
function Words({ chart: { title, moreText } }: Pick<ChartTitleProps, "chart">) {
  if (!moreText) return title;
  return (
    <span className="as-chart-title-noted">
      {`${title} `}
      <span className="as-chart-title-note">
        <span aria-hidden="true">· </span>
        {moreText}
      </span>
    </span>
  );
}
