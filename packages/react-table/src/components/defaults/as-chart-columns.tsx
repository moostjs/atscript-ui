import { memo } from "react";
import type { ChartPoint } from "@atscript/ui-core/table";
import { Fill } from "../internal/chart-parts";
import { ChartLines, ChartPlot, trendPath } from "../internal/chart-plot";
import type { AsChartDrawingProps } from "../types";

/** The points of a chart as columns side by side, for periods, with round amounts at the left. */
export const AsChartColumns = ({ chart, labelledby, trendId, show }: AsChartDrawingProps) => (
  <Columns chart={chart} labelledby={labelledby} trendId={trendId} show={show} />
);

const renderPoint = (point: ChartPoint) => <Fill point={point} className="as-chart-column-fill" />;

/** Memoized: the point under the pointer changes nothing here. */
const Columns = memo(function Columns(props: Omit<AsChartDrawingProps, "shown" | "type">) {
  const { trend } = props.chart;
  const path = trend && trendPath(trend);
  return (
    <ChartPlot
      {...props}
      renderPoint={renderPoint}
      before={
        path && (
          <ChartLines>
            <path className="as-chart-trend-edge" d={path} />
            <path className="as-chart-trend-line" d={path} />
          </ChartLines>
        )
      }
    />
  );
});
