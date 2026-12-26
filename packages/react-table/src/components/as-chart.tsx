import { memo, useId, useRef, type HTMLAttributes, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ChartPoint } from "@atscript/ui-core/table";
import { cx } from "../class-names";
import {
  useAsChartShown,
  useAsTableMaps,
  useTableChart,
  type UseTableChartOptions,
  type UseTableChartReturn,
} from "../hooks";
import { AsChartBars } from "./defaults/as-chart-bars";
import { AsChartColumns } from "./defaults/as-chart-columns";
import { FailedText } from "./internal/analytical-parts";
import { Custom } from "./internal/custom";
import { useRetryFocus } from "./internal/retry-focus";
import type { AsChartDrawingProps } from "./types";

/** What `renderHead` gets. */
export interface AsChartHeadState extends Pick<
  UseTableChartReturn,
  "title" | "refs" | "ref" | "setRef"
> {
  /** The point under the pointer or with the focus, else the chosen one if there is only one. */
  shown: ChartPoint | null;
  /** For the element with the title, which gives the chart its name. */
  id: string;
}

export interface AsChartProps
  extends UseTableChartOptions, Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** The drawing of this chart, in place of ours. `controls.chart` is that of all charts. */
  children?: ((drawing: AsChartDrawingProps) => ReactNode) | undefined;
  /** The content of the head: title, the point pointed at, the switch between currencies. */
  renderHead?: ((head: AsChartHeadState) => ReactNode) | undefined;
  /** In place of the text when nothing matches. */
  renderEmpty?: (() => ReactNode) | undefined;
}

/** The point that the Tab key reaches. */
const TAB_STOP = "[role=option][tabindex='0']";

/**
 * A total by a field, as bars, or as columns for a period. A click filters the table by a bar, a
 * second one takes the filter away. Inside `<AsTableRoot>` with a `grouping`:
 *
 * ```tsx
 * <AsChart by="soldAt" total="revenue" />
 * <AsChart by="country" total="revenue" />
 * ```
 *
 * Other attributes (`id`, `className`, `data-…`) go to its `<figure>`. For a chart of your own:
 * `useTableChart`.
 */
export function AsChart(props: AsChartProps) {
  const { by, total, type, limit, label, children, renderHead, renderEmpty, className, ...rest } =
    props;
  const chart = useTableChart({ by, total, type, limit, label });
  const { shown, show } = useAsChartShown(chart.points);
  const { title, refs, ref, setRef, loading, outdated } = chart;
  const id = useId();
  const figure = useRef<HTMLElement>(null);
  const retry = useRetryFocus(
    chart,
    () => figure.current?.querySelector<HTMLElement>(TAB_STOP) ?? figure.current,
  );
  const { chart: Own } = useAsTableMaps().controls ?? {};
  const isOwn = !!children || !!Own;
  return (
    <figure
      ref={figure}
      {...rest}
      className={cx("as-chart", className)}
      aria-labelledby={id}
      aria-busy={(loading && !outdated) || undefined}
    >
      <figcaption className="as-chart-head">
        {renderHead ? (
          <Custom render={renderHead} state={{ title, shown, refs, ref, setRef, id }} />
        ) : (
          <Head id={id} chart={chart} shown={shown} />
        )}
      </figcaption>
      <Body
        chart={chart}
        labelledby={id}
        show={show}
        // Ours does not need it, and is not rendered again for each point.
        shown={isOwn ? shown : null}
        drawing={children}
        renderEmpty={renderEmpty}
        onRetry={retry}
      />
    </figure>
  );
}

interface HeadProps extends Pick<AsChartHeadState, "id" | "shown"> {
  chart: UseTableChartReturn;
}

const Head = ({ id, shown, chart: { title, refs, ref, setRef, refLabel } }: HeadProps) => (
  <>
    <span className="as-chart-title" id={id}>
      {title}
    </span>
    {/* Always there: nothing moves when a point is shown. A screen reader has it from the point. */}
    <span className="as-chart-value" aria-hidden="true">
      {shown && (
        <>
          <span className="as-chart-value-name">{`${shown.text}:`}</span>
          <span className="as-chart-value-amount">{shown.label}</span>
        </>
      )}
    </span>
    {refs.length > 1 && (
      <span className="as-chart-refs" role="group" aria-label={refLabel}>
        {refs.map(({ value, text }) => (
          <button
            key={value}
            type="button"
            className="as-chart-ref"
            aria-pressed={value === ref}
            onClick={() => setRef(value)}
          >
            {text}
          </button>
        ))}
      </span>
    )}
  </>
);

interface BodyProps extends Pick<AsChartDrawingProps, "chart" | "labelledby" | "shown" | "show"> {
  drawing: AsChartProps["children"];
  renderEmpty: AsChartProps["renderEmpty"];
  onRetry: () => void;
}

/** Memoized: what the head shows changes nothing here. */
const Body = memo(function Body(props: BodyProps) {
  const { drawing, renderEmpty, onRetry, ...given } = props;
  const { type, loading, outdated, error, isEmpty } = given.chart;
  const { t } = useAsLocale();
  const { chart: Own } = useAsTableMaps().controls ?? {};
  const Drawing = Own ?? (type === "columns" ? AsChartColumns : AsChartBars);
  const state = { ...given, type };
  function content(): ReactNode {
    if (error) {
      return (
        <div className="as-chart-note" role="alert">
          <FailedText error={error} text={t("UI_CHART_FAILED")} onRetry={onRetry} />
        </div>
      );
    }
    if (loading && !outdated) return <div className="as-chart-loading" aria-hidden="true" />;
    if (isEmpty) {
      return renderEmpty ? (
        <Custom render={renderEmpty} state={undefined} />
      ) : (
        <div className="as-chart-note">{t("UI_TABLE_NO_MATCHING")}</div>
      );
    }
    if (given.chart.points.length === 0) return null;
    return drawing ? <Custom render={drawing} state={state} /> : <Drawing {...state} />;
  }
  return <div className={cx("as-chart-body", outdated && "as-chart-busy")}>{content()}</div>;
});
