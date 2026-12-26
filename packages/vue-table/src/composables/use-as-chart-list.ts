import {
  createChartList,
  type ChartList,
  type ChartPoint,
  type ChartShown,
  type ChartType,
} from "@atscript/ui-core/table";
import { computed, type ComputedRef, type Ref } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import type { UseTableChartReturn } from "./use-table-chart";

export interface UseAsChartListOptions {
  /** The element with the points and nothing else that has the role `option`. */
  list: Readonly<Ref<HTMLElement | null>>;
  /** With another `type` for a drawing of the other kind. */
  chart: Pick<UseTableChartReturn, "points" | "ref" | "choose"> & {
    type: Readonly<Ref<ChartType>>;
  };
  /** That of `useAsChartShown`, when the chart names the point under the pointer. */
  show?: ChartShown["show"];
}

/** What {@link useAsChartList} gives. */
export interface UseAsChartListReturn {
  /** For the element with the points, with `v-bind`; it still needs its name. */
  listProps: ComputedRef<
    {
      role: "listbox";
      "aria-orientation": "horizontal" | "vertical";
      "aria-multiselectable": true | undefined;
    } & Omit<
      ChartList,
      "start" | "tabStop" | "onSliceClick" | "onSlicePointermove" | "onSlicePointerleave"
    >
  >;
  /** For the `<button>` of a point, with `v-bind`. The buttons are in the order of the points. */
  getOptionProps: (point: ChartPoint) => {
    type: "button";
    role: "option";
    "aria-selected": boolean;
    "aria-label": string;
    "aria-disabled": true | undefined;
    tabindex: 0 | -1;
  };
}

/**
 * Pointer, keys and focus for a drawing of your own: a list box with one stop of the Tab key, arrow
 * keys inside (up and down for bars, left and right for columns), and on columns a finger that
 * slides to the one it wants.
 */
export function useAsChartList({
  list,
  chart: { points, type, ref, choose },
  show = () => {},
}: UseAsChartListOptions): UseAsChartListReturn {
  const unit = createChartList({
    list,
    points: () => points.value,
    type: () => type.value,
    currency: () => ref.value,
    choose,
    show,
  });
  useMountedUnit(unit);
  const handlers = {
    onClick: unit.onClick,
    onKeydown: unit.onKeydown,
    onFocusin: unit.onFocusin,
    onFocusout: unit.onFocusout,
    onPointerdown: unit.onPointerdown,
    onPointermove: unit.onPointermove,
    onPointerup: unit.onPointerup,
    onPointercancel: unit.onPointercancel,
    onPointerleave: unit.onPointerleave,
  };

  return {
    listProps: computed(() => ({
      role: "listbox",
      "aria-orientation":
        type.value === "columns" || type.value === "line" ? "horizontal" : "vertical",
      "aria-multiselectable":
        points.value.filter((point) => point.isChosen).length > 1 || undefined,
      ...handlers,
    })),
    getOptionProps: (point) => ({
      type: "button",
      role: "option",
      "aria-selected": point.isChosen,
      "aria-label": `${point.text}: ${point.label}`,
      "aria-disabled": !point.canChoose || undefined,
      tabindex: point.key === unit.tabStop.value ? 0 : -1,
    }),
  };
}
