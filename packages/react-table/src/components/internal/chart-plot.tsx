import type { ReactNode } from "react";
import { chartNames, type ChartPoint, type ChartTrend } from "@atscript/ui-core/table";
import { useAsChartList, useAsFullNames } from "../../hooks";
import type { AsChartDrawingProps } from "../types";
import { percent } from "./chart-parts";

export interface ChartPlotProps extends Pick<
  AsChartDrawingProps,
  "chart" | "labelledby" | "trendId" | "show"
> {
  /** In the button of a point. */
  renderPoint: (point: ChartPoint) => ReactNode;
  /** Below the points. */
  behind?: ReactNode;
  /** Above them. */
  before?: ReactNode;
}

/** What columns and a line have in common: the axis, a button per point side by side, names below. */
export function ChartPlot(props: ChartPlotProps) {
  const { chart, labelledby, trendId, show, renderPoint, behind, before } = props;
  const { points, ticks, hasChoice } = chart;
  const { listProps, getOptionProps } = useAsChartList({
    // Also when an app draws a chart of another type with it.
    chart: { ...chart, type: "columns" },
    show,
  });
  useAsFullNames();
  const { names, isLong } = chartNames(points);
  return (
    <div className="as-chart-columns">
      <div className="as-chart-ticks" aria-hidden="true">
        {ticks.map(({ value, text, place }) => (
          <span key={value} className="as-chart-tick-text" style={percent({ place })}>
            {text}
          </span>
        ))}
      </div>
      <div className="as-chart-plot">
        {ticks.map(({ value, place }) => (
          <span
            key={value}
            className="as-chart-tick-line"
            aria-hidden="true"
            data-zero={value === 0 ? "" : undefined}
            style={percent({ place })}
          />
        ))}
        {behind}
        <div
          {...listProps}
          className="as-chart-points"
          aria-labelledby={labelledby}
          aria-describedby={trendId}
          data-chosen={hasChoice ? "" : undefined}
        >
          {points.map((point) => (
            <button
              key={point.key}
              {...getOptionProps(point)}
              className="as-chart-point as-chart-column"
              data-rest={point.isRest ? "" : undefined}
            >
              {renderPoint(point)}
            </button>
          ))}
        </div>
        {before}
      </div>
      <div className="as-chart-names" aria-hidden="true" data-long={isLong ? "" : undefined}>
        {names.map(({ key, text, rank, edge, at }) => (
          <span
            key={key}
            className="as-chart-name"
            data-as-name=""
            data-rank={rank}
            data-edge={edge}
            style={percent({ at })}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Lines over the whole plot, whatever its size. */
export const ChartLines = ({ children }: { children: ReactNode }) => (
  <svg
    className="as-chart-lines"
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    {children}
  </svg>
);

/** The `d` of a `<path>` for the trend of a chart. */
export const trendPath = ({ from, to }: ChartTrend): string =>
  `M${from.x} ${from.y}L${to.x} ${to.y}`;
