import {
  memo,
  useId,
  type ComponentType,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ChartPoint, ChartType, TableChartOptions } from "@atscript/ui-core/table";
import { cx } from "../class-names";
import {
  useAsChartShown,
  useAsTableMaps,
  useTableChart,
  useTableState,
  type UseTableChartReturn,
} from "../hooks";
import { AsChartBars } from "./defaults/as-chart-bars";
import { AsChartColumns } from "./defaults/as-chart-columns";
import { AsChartLine } from "./defaults/as-chart-line";
import { AsChartPie } from "./defaults/as-chart-pie";
import { ChartTitle } from "./internal/chart-title";
import { FailedText } from "./internal/load-error";
import { Custom } from "./internal/custom";
import { useKeptFocus } from "./internal/kept-focus";
import { BusyNote } from "./internal/busy-note";
import { OfflineNote } from "./internal/offline-note";
import { SearchNote } from "./internal/search-note";
import type { AsChartDrawingProps } from "./types";

/** What `renderHead` gets. */
export interface AsChartHeadState extends Pick<
  UseTableChartReturn,
  | "title"
  | "moreText"
  | "trend"
  | "refs"
  | "ref"
  | "setRef"
  | "byChoices"
  | "totalChoices"
  | "setBy"
  | "setTotal"
> {
  /** The point under the pointer or with the focus, else the chosen one if there is only one. */
  shown: ChartPoint | null;
  /** For the element with the title, which gives the chart its name. */
  id: string;
  /** For the element with `trend.label`, which describes the chart. Missing without a trend. */
  trendId: string | undefined;
}

const DRAWINGS: Record<ChartType, ComponentType<AsChartDrawingProps>> = {
  bars: AsChartBars,
  columns: AsChartColumns,
  line: AsChartLine,
  donut: AsChartPie,
  pie: AsChartPie,
};

export interface AsChartProps
  extends TableChartOptions, Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** The drawing of this chart, in place of ours. `controls.chart` is that of all charts. */
  children?: ((drawing: AsChartDrawingProps) => ReactNode) | undefined;
  /** Controls of your own in the head, beside the title and the currencies. */
  renderTools?: (() => ReactNode) | undefined;
  /** The content of the head: title, the point pointed at, the switch between currencies. */
  renderHead?: ((head: AsChartHeadState) => ReactNode) | undefined;
  /** In place of the text when nothing matches. */
  renderEmpty?: (() => ReactNode) | undefined;
}

/**
 * A total by a field: columns or a line for a period, bars, a donut or a pie for values. A click
 * filters the table by a point, a second one takes the filter away. What cannot be drawn truly, such
 * as a donut of averages, is drawn as bars or columns. Inside `<AsTableRoot>` with a `grouping`:
 *
 * ```tsx
 * <AsChart by="soldAt" total="revenue" />
 * <AsChart by={{ field: "soldAt", period: "month" }} total="revenue" type="line" trend />
 * <AsChart by="stars" total="reviews" sort="group" />
 * <AsChart by="country" total="revenue" type="donut" />
 * <AsChart byChoices={["soldAt", "country"]} totalChoices={["revenue", "quantity"]} />
 * ```
 *
 * A user who may not see the field or the total gets no chart. Other attributes (`id`, `className`,
 * `data-…`) go to its `<figure>`. For a chart of your own: `useTableChart`.
 */
export function AsChart(props: AsChartProps) {
  const { by, total, sort, type, trend: hasTrend, limit, label, ...more } = props;
  const { byChoices, totalChoices, onByChange, onTotalChange, name, ...others } = more;
  const { children, renderTools, renderHead, renderEmpty, className, ...rest } = others;
  const asked = { by, total, sort, type, trend: hasTrend, limit, label, name };
  const chart = useTableChart({ ...asked, byChoices, totalChoices, onByChange, onTotalChange });
  const { shown, show } = useAsChartShown(chart.points);
  const { trend, loading, outdated } = chart;
  const isKnown = useTableState((state) => !!state.grouping);
  /** Before the table knows its fields the one asked for: the chart is as high as it will be. */
  const drawnType = (!isKnown && type) || chart.type;
  const id = useId();
  const trendId = trend && `${id}-trend`;
  const root = useKeptFocus();
  const { chart: Own } = useAsTableMaps().controls ?? {};
  const isOwn = !!children || !!Own;
  if (chart.hasNothing) return null;
  return (
    <figure
      ref={root}
      {...rest}
      className={cx("as-chart as-card", className)}
      aria-labelledby={id}
      aria-busy={(loading && !outdated) || undefined}
    >
      <figcaption className="as-chart-head">
        {renderHead ? (
          <Custom render={renderHead} state={{ ...headOf(chart), shown, id, trendId }} />
        ) : (
          <Head
            id={id}
            trendId={trendId}
            chart={chart}
            shown={shown}
            // Our donut has the value in its hole.
            hasValue={isOwn || drawnType !== "donut"}
            renderTools={renderTools}
          />
        )}
      </figcaption>
      {chart.offlineNote && <OfflineNote note={chart.offlineNote} />}
      {!chart.offlineNote && chart.busyNote && <BusyNote note={chart.busyNote} />}
      <Body
        chart={chart}
        drawnType={drawnType}
        labelledby={id}
        trendId={trendId}
        show={show}
        // Only a ring of ours needs it: the others are not rendered again for each point.
        shown={isOwn || DRAWINGS[chart.type] === AsChartPie ? shown : null}
        drawing={children}
        // With other fields to choose the height is always one.
        isFixed={!!byChoices?.length}
        renderEmpty={renderEmpty}
      />
    </figure>
  );
}

const headOf = (chart: UseTableChartReturn) => {
  const { title, moreText, trend, refs, ref, setRef } = chart;
  const { byChoices, totalChoices, setBy, setTotal } = chart;
  return { title, moreText, trend, refs, ref, setRef, byChoices, totalChoices, setBy, setTotal };
};

interface HeadProps extends Pick<AsChartHeadState, "id" | "trendId" | "shown"> {
  chart: UseTableChartReturn;
  hasValue: boolean;
  renderTools: AsChartProps["renderTools"];
}

const Head = ({ id, trendId, shown, hasValue, renderTools, chart }: HeadProps) => {
  const { trend, refs, ref, setRef, refLabel } = chart;
  return (
    <>
      <ChartTitle chart={chart} id={id} />
      {refs.length > 1 && (
        <span className="as-segment" role="group" aria-label={refLabel}>
          {refs.map(({ value, text }) => (
            <button
              key={value}
              type="button"
              className="as-segment-btn"
              aria-pressed={value === ref}
              onClick={() => setRef(value)}
            >
              {text}
            </button>
          ))}
        </span>
      )}
      {renderTools && (
        <span className="as-chart-tools">
          <Custom render={renderTools} state={undefined} />
        </span>
      )}
      <span className="as-chart-sub">
        {trend && (
          <span className="as-chart-trend" id={trendId}>
            <span className="as-chart-trend-key" aria-hidden="true" />
            {trend.label}
          </span>
        )}
        {/* Always there: nothing moves when a point is shown. A screen reader has it from the point. */}
        {hasValue && (
          <span className="as-chart-value" aria-hidden="true">
            {shown && (
              <>
                <span className="as-chart-value-name">{`${shown.text}:`}</span>
                <span className="as-chart-value-amount">{shown.label}</span>
              </>
            )}
          </span>
        )}
      </span>
    </>
  );
};

interface BodyProps extends Omit<AsChartDrawingProps, "type"> {
  drawnType: ChartType;
  drawing: AsChartProps["children"];
  isFixed: boolean;
  renderEmpty: AsChartProps["renderEmpty"];
}

/** Memoized: what the head shows changes nothing here. */
const Body = memo(function Body(props: BodyProps) {
  const { drawing, renderEmpty, drawnType, isFixed, ...given } = props;
  const { type, pointCount, loading, outdated, error, isEmpty, refresh } = given.chart;
  const { searchNote, clearSearch } = given.chart;
  const { t } = useAsLocale();
  const { chart: Own } = useAsTableMaps().controls ?? {};
  const Drawing = Own ?? DRAWINGS[type];
  const state = { ...given, type };
  function content(): ReactNode {
    if (error) {
      return (
        <div className="as-chart-note" role="alert">
          <FailedText error={error} text={t("UI_CHART_FAILED")} onRetry={refresh} />
        </div>
      );
    }
    if (searchNote) {
      return (
        <div className="as-chart-note" role={searchNote === "says" ? "status" : undefined}>
          <SearchNote note={searchNote} onClear={clearSearch} />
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
  const isOwn = !!drawing || !!Own;
  /** Our bars take no more room than they need. */
  const rows =
    type === "bars" && !isOwn && !isFixed && pointCount
      ? ({ "--as-chart-rows": pointCount } as CSSProperties)
      : undefined;
  return (
    <div
      className={cx("as-chart-body", outdated && "as-chart-busy")}
      style={rows}
      data-type={drawnType}
      data-own={isOwn ? "" : undefined}
    >
      {content()}
    </div>
  );
});
