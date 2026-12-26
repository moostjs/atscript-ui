import type { ComponentPropsWithRef, ComponentPropsWithoutRef } from "react";
import type { PeriodUnit } from "@atscript/ui";
import { saysSame, useSame, type OrUndefined } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createChartList,
  createChartShown,
  createTableChart,
  type ChartPoint,
  type ChartRef,
  type ChartTick,
  type ChartType,
  type TableChartOptions,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import { asCoreEvent } from "../events";
import { useCoreState } from "./context";
import { createKeepSame } from "./keep-same";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";
import { useElement } from "./use-element";

export interface UseTableChartOptions extends OrUndefined<TableChartOptions> {}

export interface UseTableChartReturn {
  /** How it is drawn. */
  type: ChartType;
  /** In the order to draw them. Each is the same object while it says the same. */
  points: ChartPoint[];
  /** Round numbers, zero among them. Bars have none: their axis ends at the longest bar. */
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
  /** "Revenue by country", "Revenue by week". Empty until the table knows its fields. */
  title: string;
  /** The period in use, which can be longer than the one asked for. */
  period: PeriodUnit | undefined;
  /** There are older periods than the first one here: too many even by the longest period. */
  more: boolean;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: boolean;
  /** The points there are will be replaced: newer ones are on their way. */
  outdated: boolean;
  /** Why there are no points; `refresh` asks again. */
  error: Error | null;
  /** It has loaded, and there is nothing to show. */
  isEmpty: boolean;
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
  options: UseTableChartOptions,
  table?: AsTableHandle,
): UseTableChartReturn {
  const state = useCoreState("useTableChart", table);
  const chart = useUnit(
    (live) => {
      const unit = createTableChart(state, () => live.options as TableChartOptions);
      const keepPoints = createKeepSame<ChartPoint>(keyOf, { same: { entry: saysSame } });
      const keepTicks = createKeepSame<ChartTick>(valueOf);
      const keepRefs = createKeepSame<ChartRef>(valueOf);
      return {
        ...unit,
        points: computed(() => keepPoints(unit.points.value)),
        ticks: computed(() => keepTicks(unit.ticks.value)),
        refs: computed(() => keepRefs(unit.refs.value)),
      };
    },
    { options: useSame(options) },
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
   * Arrow keys go up and down in bars, to the sides in columns; a finger slides over columns. With
   * another `ref`, a currency, the Tab key starts anew.
   */
  chart: Pick<UseTableChartReturn, "points" | "type" | "ref" | "choose">;
  /** That of `useAsChartShown`, when the chart names the point under the pointer. */
  show?: UseAsChartShownReturn["show"] | undefined;
}

export interface UseAsChartListReturn {
  /** For the element with the points. It has no name: give it `aria-labelledby`. */
  listProps: ComponentPropsWithRef<"div">;
  /** For the `<button>` of a point. They stand in the order of `points`, with `key` as their key. */
  getOptionProps: (point: ChartPoint) => ComponentPropsWithoutRef<"button">;
}

/**
 * The points of a chart as a list box: one stop of the Tab key, arrow keys inside, and a finger
 * that slides over narrow columns and chooses where it lifts.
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
  return {
    listProps: {
      ref,
      role: "listbox",
      "aria-orientation": type === "columns" ? "horizontal" : "vertical",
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
    getOptionProps: ({ key, text, label, isChosen, canChoose }) => ({
      type: "button",
      role: "option",
      "aria-selected": isChosen,
      "aria-label": `${text}: ${label}`,
      "aria-disabled": canChoose ? undefined : true,
      tabIndex: key === tabStop ? 0 : -1,
    }),
  };
}
