import type { CSSProperties } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ChartPoint } from "@atscript/ui-core/table";
import { chartSlices } from "@atscript/ui-table";
import { cx } from "../../class-names";
import { useAsChartList, useAsFullNames } from "../../hooks";
import type { AsChartDrawingProps } from "../types";

/** Of the radius. */
const HOLE = 0.64;
/** The radius is 50. A real gap: nobody tells us the colour behind it. */
const GAP = 1.2;
/** The theme has so many. */
const COLORS = 8;

/**
 * The parts of a whole, as a pie or, with `type="donut"`, as a ring with the amount in its hole. The
 * legend beside it is the list box: a row per point, with its name, percent and amount.
 */
export function AsChartPie({ chart, type, labelledby, shown, show }: AsChartDrawingProps) {
  const { points, whole, hasChoice } = chart;
  const legend = useAsChartList({
    // Also when an app draws a chart of another type with it.
    chart: { ...chart, type: "pie" },
    show,
  });
  useAsFullNames();
  const { listProps, getOptionProps, onSliceClick, onSlicePointerMove, onSlicePointerLeave } =
    legend;
  const isDonut = type === "donut";
  const slices = chartSlices(points, isDonut ? HOLE : 0, GAP);
  const pointOf = new Map(points.map((point) => [point.key, point]));
  const named = points.filter((point) => !point.isRest);
  /** The same on a slice and in its row. */
  const colorOf = (point: ChartPoint) =>
    point.isRest
      ? { "data-rest": "" }
      : {
          "data-slot": Math.min(COLORS, named.indexOf(point) + 1),
          "data-only": slices.length === 1 ? "" : undefined,
        };
  return (
    <div
      className="as-chart-pie"
      data-chosen={hasChoice ? "" : undefined}
      data-many={named.length > 5 ? "" : undefined}
    >
      <div className="as-chart-ring">
        <svg
          className="as-chart-slices"
          viewBox="0 0 100 100"
          aria-hidden="true"
          onClick={onSliceClick}
          onPointerMove={onSlicePointerMove}
          onPointerLeave={onSlicePointerLeave}
        >
          {slices.map(({ key, path }) => {
            const point = pointOf.get(key)!;
            return (
              <path
                key={key}
                className="as-chart-slice as-chart-color"
                {...colorOf(point)}
                data-key={key}
                data-on={point.isChosen || key === shown?.key ? "" : undefined}
                data-fixed={point.canChoose ? undefined : ""}
                d={path}
              />
            );
          })}
        </svg>
        {isDonut && <Hole shown={shown} whole={whole?.label ?? ""} />}
      </div>
      <div
        {...listProps}
        className="as-chart-legend"
        aria-labelledby={labelledby}
        data-chosen={hasChoice ? "" : undefined}
      >
        {points.map((point) => (
          <button
            key={point.key}
            {...getOptionProps(point)}
            className="as-chart-point as-chart-legend-row"
            data-rest={point.isRest ? "" : undefined}
            data-on={point.key === shown?.key && !point.isChosen ? "" : undefined}
          >
            <span className="as-chart-swatch as-chart-color" {...colorOf(point)} />
            <span
              className={cx(
                "as-chart-legend-name",
                point.isEmptyGroup && "as-chart-bar-name-empty",
              )}
              data-as-name=""
            >
              {point.text}
            </span>
            <span className="as-chart-legend-part">{point.partText}</span>
            <span className="as-chart-legend-amount">{point.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Hole({ shown, whole }: { shown: ChartPoint | null; whole: string }) {
  const { t } = useAsLocale();
  const amount = shown ? shown.label : whole;
  return (
    <div
      className="as-chart-hole"
      aria-hidden="true"
      style={{ "--as-chart-chars": amount.length } as CSSProperties}
    >
      <span className="as-chart-hole-name">{shown ? shown.text : t("UI_GROUP_TOTAL")}</span>
      <span className="as-chart-hole-amount">{amount}</span>
    </div>
  );
}
