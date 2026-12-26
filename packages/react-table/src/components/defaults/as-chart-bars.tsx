import { memo } from "react";
import { cx } from "../../class-names";
import { useAsChartList, useAsFullNames } from "../../hooks";
import { Fill, percent } from "../internal/chart-parts";
import type { AsChartDrawingProps } from "../types";

/** The points of a chart as bars below each other, each with its name and its amount. */
export const AsChartBars = ({ chart, labelledby, show }: AsChartDrawingProps) => (
  <Bars chart={chart} labelledby={labelledby} show={show} />
);

/** Memoized: the point under the pointer changes nothing here. */
const Bars = memo(function Bars({
  chart,
  labelledby,
  show,
}: Omit<AsChartDrawingProps, "shown" | "type">) {
  const { points, zero, hasChoice } = chart;
  const { listProps, getOptionProps } = useAsChartList({
    // Also when an app draws a chart of the other type with it.
    chart: { ...chart, type: "bars" },
    show,
  });
  useAsFullNames();
  return (
    <div
      {...listProps}
      className="as-chart-bars"
      aria-labelledby={labelledby}
      data-chosen={hasChoice ? "" : undefined}
      style={percent({ zero })}
    >
      {points.map((point) => (
        <button
          key={point.key}
          {...getOptionProps(point)}
          className="as-chart-point as-chart-bar"
          data-rest={point.isRest ? "" : undefined}
        >
          <span
            className={cx("as-chart-bar-name", point.isEmptyGroup && "as-chart-bar-name-empty")}
            data-as-name=""
          >
            {point.text}
          </span>
          <span className="as-chart-bar-track">
            <Fill point={point} className="as-chart-bar-fill" />
          </span>
          <span className="as-chart-bar-amount">{point.label}</span>
        </button>
      ))}
    </div>
  );
});
