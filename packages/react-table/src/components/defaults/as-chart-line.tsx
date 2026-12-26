import { memo } from "react";
import type { ChartPoint } from "@atscript/ui-core/table";
import { chartLine } from "@atscript/ui-table";
import { percent } from "../internal/chart-parts";
import { ChartLines, ChartPlot, trendPath } from "../internal/chart-plot";
import type { AsChartDrawingProps } from "../types";

/** The points of a chart as a line, straight from one period to the next, with amounts at the left. */
export const AsChartLine = ({ chart, labelledby, trendId, show }: AsChartDrawingProps) => (
  <Line chart={chart} labelledby={labelledby} trendId={trendId} show={show} />
);

/** Memoized: the point under the pointer changes nothing here. */
const Line = memo(function Line(props: Omit<AsChartDrawingProps, "shown" | "type">) {
  const { points, trend, hasChoice } = props.chart;
  const { path, dots, hasAllDots } = chartLine(points);
  const dotOf = new Map(dots.map((dot) => [dot.key, dot]));
  const renderPoint = ({ key }: ChartPoint) => {
    const dot = dotOf.get(key);
    return (
      dot && (
        <span
          className="as-chart-dot"
          data-hidden={hasAllDots || dot.isSingle ? undefined : ""}
          style={percent({ y: dot.y })}
        />
      )
    );
  };
  return (
    <ChartPlot
      {...props}
      renderPoint={renderPoint}
      behind={
        <ChartLines>
          {trend && <path className="as-chart-trend-line" d={trendPath(trend)} />}
          {path && (
            <path className="as-chart-line" d={path} data-pale={hasChoice ? "" : undefined} />
          )}
        </ChartLines>
      }
    />
  );
});
