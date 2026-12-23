import type { ComponentPropsWithoutRef } from "react";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createElementHeight,
  createWindowRows,
  createWindowScrollbar,
  createWindowSize,
  createWindowViewport,
  type WindowRowLimits,
} from "@atscript/ui-core/table";
import { computed, shallowRef } from "@atscript/ui-core/reactivity";
import { DEFAULT_ROW_HEIGHT_PX } from "@atscript/ui-table";
import { useCoreState } from "./context";
import { createKeepSame } from "./keep-same";
import { asCoreEvent } from "./native-event";
import type { AsTableHandle } from "./table-handle";
import {
  createGrid,
  measured,
  selectOf,
  type AsGrid,
  type AsGridOptions,
  type AsMeasuredProps,
  type AsRowAttributes,
  type AsRowView,
} from "./use-as-grid";
import { useElement } from "./use-element";
import { together } from "./use-table";

export interface UseAsWindowTableOptions extends AsGridOptions, OrUndefined<WindowRowLimits> {
  /** Height of a row, in px. */
  rowHeight?: number | undefined;
  /** Rows one step of the wheel moves. Default 1. */
  wheelRowsPerTick?: number | undefined;
}

/** {@link AsGrid} of a window table, with what it measures. */
export interface AsWindowGrid extends AsGrid {
  /** For the element around it all. Its height is set for `rows`, `minRows` and `maxRows`. */
  outerProps: AsMeasuredProps;
  /** For an element in it above the table, whose height is not the table's, such as a banner. */
  aboveProps: AsMeasuredProps;
}

/**
 * Renders the rows in view of a table of any length, with elements of your own: `<AsWindowTable>`
 * without its markup. Rows are loaded as they scroll into view. The rows are to be rendered with
 * `key={view.slot}`: a scroll then changes what the elements show, and makes none.
 */
export function useAsWindowTable(
  options: UseAsWindowTableOptions = {},
  table?: AsTableHandle,
): AsWindowGrid {
  const state = useCoreState("useAsWindowTable", table);
  return useUnit(
    (live) => {
      const outer = shallowRef<HTMLElement | null>(null);
      const above = shallowRef<HTMLElement | null>(null);
      const banner = createElementHeight(above);
      const size = createWindowSize(state, {
        container: outer,
        limits: () => live,
        extraHeight: banner.height,
      });
      const grid = createGrid(state, live, true, (columns, wrapper) => {
        const pool = shallowRef<HTMLElement | null>(null);
        const viewport = createWindowViewport(state, {
          wrapper,
          pool,
          rowHeight: () => live.rowHeight ?? DEFAULT_ROW_HEIGHT_PX,
          wheelRowsPerTick: () => live.wheelRowsPerTick ?? 1,
          columns: () => columns.value,
          onMetrics: size.onMetrics,
        });
        const window = createWindowRows(state, {
          columns: () => columns.value,
          select: () => selectOf(live),
          hooks: () => ({ rowClass: live.rowClass, rowAttrs: live.rowAttrs as never }),
          peekRow: () => viewport.peekRow.value,
        });
        const keep = createKeepSame<AsRowView>((view) => view.slot, ["attributes"]);
        return {
          ...window,
          selectAll: window.selectAllState,
          bodyRef: measured(pool).ref,
          press: viewport.press,
          rows: computed(() =>
            keep(
              window.slots.value.map((slot) => ({
                row: slot.row,
                index: slot.abs,
                id: state.rowId(slot.abs),
                active: state.activeIndex.value === slot.abs,
                selected: slot.selected,
                selectable: slot.selectable.ok,
                reason: slot.selectable.reason,
                className: slot.cls as string | undefined,
                attributes: slot.attrs as AsRowAttributes | undefined,
                slot: slot.s,
                clipped: slot.peek,
                failed: slot.errored,
              })),
            ),
          ),
          start: () => viewport.start(),
        };
      });
      return {
        ...grid,
        outerProps: measured(outer),
        aboveProps: measured(above),
        start: () => together(size, grid, banner).start(),
      };
    },
    options,
    [state],
  );
}

export interface UseAsWindowScrollbarReturn {
  /** There is something to scroll. */
  visible: boolean;
  /** For the element the thumb moves in. */
  trackProps: ComponentPropsWithoutRef<"div"> & { ref: (element: HTMLElement | null) => void };
  thumbProps: ComponentPropsWithoutRef<"div">;
  dragging: boolean;
}

/** The scrollbar of a window table, which scrolls by rows. */
export function useAsWindowScrollbar(
  options: { thumbMinHeight?: number } = {},
  table?: AsTableHandle,
): UseAsWindowScrollbarReturn {
  const state = useCoreState("useAsWindowScrollbar", table);
  const track = useElement();
  const bar = useUnit(
    (live) =>
      createWindowScrollbar({
        topIndex: () => state.topIndex.value,
        viewportRowCount: () => state.viewportRowCount.value,
        totalCount: () => state.totalCount.value,
        thumbMinHeight: () => live.thumbMinHeight ?? 24,
        track: track.el,
        onTopIndexChange(index) {
          state.topIndex.value = index;
        },
      }),
    options,
    [state],
  );
  const dragging = useTracked(bar.dragging);
  return {
    visible: useTracked(bar.visible),
    dragging,
    trackProps: {
      ref: track.ref,
      role: "scrollbar",
      "aria-orientation": "vertical",
      "aria-valuemin": 0,
      "aria-valuemax": useTracked(bar.maxIndex),
      "aria-valuenow": useTracked(state.topIndex),
      onClick: (event) => bar.onTrackClick(asCoreEvent(event)),
    },
    thumbProps: {
      style: { height: `${useTracked(bar.thumbHeight)}px`, top: `${useTracked(bar.thumbY)}px` },
      onPointerDown: (event) => bar.onThumbPointerDown(asCoreEvent(event)),
      onPointerMove: (event) => bar.onThumbPointerMove(asCoreEvent(event)),
      onPointerUp: (event) => bar.onThumbPointerEnd(asCoreEvent(event)),
      onPointerCancel: (event) => bar.onThumbPointerEnd(asCoreEvent(event)),
    },
  };
}
