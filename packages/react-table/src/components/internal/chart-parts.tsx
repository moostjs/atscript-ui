import type { CSSProperties } from "react";
import type { ChartPoint } from "@atscript/ui-core/table";
import { cx } from "../../class-names";

/** `{ start: 20 }` as `--as-chart-start: 20%`. */
export const percent = (places: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(places).map(([name, value]) => [`--as-chart-${name}`, `${value}%`]),
  ) as CSSProperties;

/** The bar or column of a point; none without a value and for 0. */
export const Fill = ({ point, className }: { point: ChartPoint; className: string }) =>
  point.size ? (
    <span
      className={cx("as-chart-fill", className)}
      data-negative={point.size < 0 ? "" : undefined}
      style={percent({ start: point.start, share: point.share })}
    />
  ) : null;
