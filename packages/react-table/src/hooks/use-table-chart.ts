import type {
  ComponentPropsWithRef,
  ComponentPropsWithoutRef,
  MouseEventHandler,
  PointerEventHandler,
} from "react";
import type { PeriodUnit } from "@atscript/ui";
import { saysSame, useSame } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createChartList,
  createChartShown,
  createTableChart,
  type ChartChoice,
  type ChartPoint,
  type ChartRef,
  type ChartTick,
  type ChartTrend,
  type ChartType,
  type ChartWhole,
  type SearchNote,
  type TableChartOptions,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import { asCoreEvent } from "../events";
import { useCoreState } from "./context";
import { createKeepSame, keptRef } from "./keep-same";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";
import { useElement } from "./use-element";

export interface UseTableChartReturn {
  /** What is drawn, which can be another one than asked for. It changes together with the points. */
  type: ChartType;
  /** In the order to draw them. Each is the same object while it says the same. */
  points: ChartPoint[];
  /**
   * So many points to keep the height of, for bars below each other: the most there were since this
   * total by this field is shown. With a filter elsewhere there may be fewer, and nothing moves.
   */
  pointCount: number;
  /** The straight line nearest to the periods; missing without `trend`, and for fewer than three. */
  trend: ChartTrend | undefined;
  /** All points together. Missing where they are no parts of a whole: averages, amounts below zero. */
  whole: ChartWhole | undefined;
  /** Round numbers, zero among them, for columns and a line. The axis of bars ends at the longest. */
  ticks: ChartTick[];
  /** The place of zero in percent of the axis, from the left or from below. */
  zero: number;
  /** Filters the table by a point; the one that is chosen already is taken back. */
  choose: (point: Pick<ChartPoint, "key">) => void;
  /** Takes the choice back. */
  clear: () => void;
  /** The filter of the table chooses values of this chart, also some without a point. */
  hasChoice: boolean;
  /** The currencies or units there are, those of the most rows first; empty for a plain number. */
  refs: ChartRef[];
  /** The one that is shown: amounts of two currencies never share a chart. */
  ref: string | undefined;
  setRef: (value: string) => void;
  /** The label of the field that holds the currency or unit. */
  refLabel: string;
  /**
   * The fields of `byChoices` that this user may see, for a menu of your own. None is chosen while
   * the chart has a `by` that is not among them.
   */
  byChoices: ChartChoice[];
  /** The same for `totalChoices`. */
  totalChoices: ChartChoice[];
  /** Shows the total by another field: the `key` of one of `byChoices`. The filters stay. */
  setBy: (key: string) => void;
  /** Shows another total: the `key` of one of `totalChoices`. */
  setTotal: (key: string) => void;
  /** "Revenue by country", "Revenue by week". Empty until the table knows its fields. */
  title: string;
  /** The period in use, which can be longer than the one asked for. */
  period: PeriodUnit | undefined;
  /** There are older periods than the first one here, or with `sort: "group"` groups before it. */
  more: boolean;
  /** The same in words, to stand beside the title: "only the last 12". */
  moreText: string | undefined;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: boolean;
  /** The points there are will be replaced: newer ones are on their way. */
  outdated: boolean;
  /** Why there are no points; `refresh` asks again. */
  error: Error | null;
  /** It has loaded, and no row matches. */
  isEmpty: boolean;
  /** There is nothing to draw: this user may not see `by` or `total`, or no total is chosen. */
  hasNothing: boolean;
  /**
   * The rows are searched, and the server has no totals for that. `"says"`: say so here, and offer
   * `clearSearch`; `"quiet"`: another part of the page does.
   */
  searchNote: SearchNote | undefined;
  /**
   * "Offline, data from 14:05" while there is no connection and the page shows older data. Only the
   * first part of a page has it, the others have an empty text.
   */
  offlineNote: string;
  /**
   * "The server is busy, waiting…" once these numbers have waited two seconds for a server that is
   * asked too often. Of the parts of a page that wait only one has it, the others have an empty text.
   */
  busyNote: string;
  /** Takes the search text away, and leaves the filters. */
  clearSearch: () => void;
  refresh: () => void;
}

const keyOf = ({ key }: { key: string }) => key;
const valueOf = ({ value }: { value: unknown }) => value;

/**
 * All of a chart but its elements: one total by one field, with the filters of the table. Its
 * points have finished texts and their place in percent, and `choose` filters the page by one. Draw
 * them with your own elements, or hand them to a chart library. The table needs a `grouping`; `{}`
 * is enough.
 *
 * ```tsx
 * const { points, choose } = useTableChart({ by: "country", total: "revenue" });
 * ```
 */
export function useTableChart(
  options: TableChartOptions,
  table?: AsTableHandle,
): UseTableChartReturn {
  const state = useCoreState("useTableChart", table);
  const { onByChange, onTotalChange, ...asked } = options;
  const chart = useUnit(
    (live) => {
      const given = computed<TableChartOptions>(() => ({
        ...live.options,
        onByChange: live.hearsBy ? (by) => live.onByChange?.(by) : undefined,
        onTotalChange: live.hearsTotal ? (total) => live.onTotalChange?.(total) : undefined,
      }));
      const unit = createTableChart(state, () => given.value);
      const keepBy = createKeepSame<ChartChoice>(keyOf);
      const keepTotals = createKeepSame<ChartChoice>(keyOf);
      const keepPoints = createKeepSame<ChartPoint>(keyOf, { same: { entry: saysSame } });
      const keepTicks = createKeepSame<ChartTick>(valueOf);
      const keepRefs = createKeepSame<ChartRef>(valueOf);
      return {
        ...unit,
        points: computed(() => keepPoints(unit.points.value)),
        ticks: computed(() => keepTicks(unit.ticks.value)),
        refs: computed(() => keepRefs(unit.refs.value)),
        byChoices: computed(() => keepBy(unit.byChoices.value)),
        totalChoices: computed(() => keepTotals(unit.totalChoices.value)),
        trend: keptRef(unit.trend),
        whole: keptRef(unit.whole),
      };
    },
    {
      options: useSame<TableChartOptions>(asked),
      onByChange,
      onTotalChange,
      // New functions at each render change nothing in the chart.
      hearsBy: !!onByChange,
      hearsTotal: !!onTotalChange,
    },
    [state],
  );
  return useView(chart);
}

export interface UseAsChartShownReturn {
  /** The point under the pointer or with the focus, else the chosen one if there is only one. */
  shown: ChartPoint | null;
  /** The pointer or the focus is on this point; `null`: on none. */
  show: (point: Pick<ChartPoint, "key"> | null) => void;
}

/**
 * The point that the head of a chart names. The component renders again with each one: keep the
 * points in a memoized component of their own, which gets `show` alone.
 */
export function useAsChartShown(points: readonly ChartPoint[]): UseAsChartShownReturn {
  const shown = useUnit(
    (live) => ({ ...createChartShown(() => live.points), start: () => () => {} }),
    { points },
  );
  return useView(shown);
}

export interface UseAsChartListOptions {
  /**
   * Arrow keys go to the sides in columns and a line, else up and down; a finger slides over columns
   * and a line. With another `ref`, a currency, the Tab key starts anew.
   */
  chart: Pick<UseTableChartReturn, "points" | "type" | "ref" | "choose">;
  /** That of `useAsChartShown`, when the chart names the point under the pointer. */
  show?: UseAsChartShownReturn["show"] | undefined;
}

export interface UseAsChartListReturn {
  /** For the element with the points. It has no name: give it `aria-labelledby`. */
  listProps: ComponentPropsWithRef<"div">;
  /**
   * These three for the `<svg>` of a ring: its slices act as the points. Each needs the key of its
   * point in `data-key`.
   */
  onSliceClick: MouseEventHandler<SVGElement>;
  onSlicePointerMove: PointerEventHandler<SVGElement>;
  onSlicePointerLeave: PointerEventHandler<SVGElement>;
  /** For the `<button>` of a point. They stand in the order of `points`, with `key` as their key. */
  getOptionProps: (point: ChartPoint) => ComponentPropsWithoutRef<"button">;
}

/**
 * The points of a chart as a list box: one stop of the Tab key, arrow keys inside, and a finger
 * that slides over narrow columns and chooses where it lifts. In a donut or a pie the legend is the list.
 */
export function useAsChartList(options: UseAsChartListOptions): UseAsChartListReturn {
  const { points, type } = options.chart;
  const { ref, el } = useElement();
  const list = useUnit(
    (live: UseAsChartListOptions) =>
      createChartList({
        list: el,
        points: () => live.chart.points,
        type: () => live.chart.type,
        currency: () => live.chart.ref,
        choose: (point) => live.chart.choose(point),
        show: (point) => live.show?.(point),
      }),
    { ...options },
    [el],
  );
  const tabStop = useTracked(list.tabStop);
  const isAcross = type === "columns" || type === "line";
  const isRing = type === "donut" || type === "pie";
  return {
    listProps: {
      ref,
      role: "listbox",
      "aria-orientation": isAcross ? "horizontal" : "vertical",
      "aria-multiselectable": points.filter((point) => point.isChosen).length > 1 || undefined,
      onClick: (event) => list.onClick(asCoreEvent(event)),
      onKeyDown: (event) => list.onKeydown(asCoreEvent(event)),
      // React's two do bubble.
      onFocus: (event) => list.onFocusin(asCoreEvent(event)),
      onBlur: (event) => list.onFocusout(asCoreEvent(event)),
      onPointerDown: (event) => list.onPointerdown(asCoreEvent(event)),
      onPointerMove: (event) => list.onPointermove(asCoreEvent(event)),
      onPointerUp: (event) => list.onPointerup(asCoreEvent(event)),
      onPointerCancel: list.onPointercancel,
      onPointerLeave: list.onPointerleave,
    },
    onSliceClick: (event) => list.onSliceClick(asCoreEvent(event)),
    onSlicePointerMove: (event) => list.onSlicePointermove(asCoreEvent(event)),
    onSlicePointerLeave: list.onSlicePointerleave,
    getOptionProps: ({ key, text, label, partText, isChosen, canChoose }) => ({
      type: "button",
      role: "option",
      "aria-selected": isChosen,
      "aria-label": `${text}: ${label}${isRing && partText ? `, ${partText}` : ""}`,
      "aria-disabled": canChoose ? undefined : true,
      tabIndex: key === tabStop ? 0 : -1,
    }),
  };
}
