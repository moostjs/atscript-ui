import type { ChartTrend } from "@atscript/ui-core/table";

/** The `d` of a `<path>` for the trend of a chart. */
export const trendPath = ({ from, to }: ChartTrend): string =>
  `M${from.x} ${from.y}L${to.x} ${to.y}`;
