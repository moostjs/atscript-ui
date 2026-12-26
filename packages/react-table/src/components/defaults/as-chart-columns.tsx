import { memo } from "react";
import { chartNames } from "@atscript/ui-core/table";
import { useAsChartList } from "../../hooks";
import { Fill, percent } from "../internal/chart-parts";
import type { AsChartDrawingProps } from "../types";

/** The points of a chart as columns side by side, for periods, with round amounts at the left. */
export const AsChartColumns = ({ chart, labelledby, show }: AsChartDrawingProps) => (
  <Columns chart={chart} labelledby={labelledby} show={show} />
);

/** Memoized: the point under the pointer changes nothing here. */
const Columns = memo(function Columns({
  chart,
  labelledby,
  show,
}: Omit<AsChartDrawingProps, "shown" | "type">) {
  const { points, ticks, hasChoice } = chart;
  const { listProps, getOptionProps } = useAsChartList({
    // Also when an app draws a chart of the other type with it.
    chart: { ...chart, type: "columns" },
    show,
  });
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
        <div
          {...listProps}
          className="as-chart-points"
          aria-labelledby={labelledby}
          data-chosen={hasChoice ? "" : undefined}
        >
          {points.map((point) => (
            <button
              key={point.key}
              {...getOptionProps(point)}
              className="as-chart-point as-chart-column"
              data-rest={point.isRest ? "" : undefined}
            >
              <Fill point={point} className="as-chart-column-fill" />
            </button>
          ))}
        </div>
      </div>
      <div className="as-chart-names" aria-hidden="true" data-long={isLong ? "" : undefined}>
        {names.map(({ key, text, rank, edge, at }) => (
          <span
            key={key}
            className="as-chart-name"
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
});
