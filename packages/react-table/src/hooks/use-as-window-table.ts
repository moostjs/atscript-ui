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
  type WindowSlot,
} from "@atscript/ui-core/table";
import { computed, shallowRef } from "@atscript/ui-core/reactivity";
import { DEFAULT_ROW_HEIGHT_PX } from "@atscript/ui-table";
import { useCore, useCoreState } from "./context";
import { createKeepRows } from "./keep-same";
import { asCoreEvent } from "../events";
import { gridFunctionsOf, useRowFunctions } from "./row-functions";
import { createRowKeys } from "./row-key";
import type { AsRow, AsTableHandle } from "./table-types";
import {
  createGrid,
  createRowStatus,
  measured,
  rowHooksOf,
  selectOf,
  useGridOf,
  useGridOptions,
  type AsGrid,
  type AsGridOptions,
  type AsMeasuredProps,
  type AsRowAttributes,
} from "./use-as-grid";
import { useElement } from "./use-element";
import { together } from "./use-table";

export interface UseAsWindowTableGridOptions<TRow extends Record<string, any> = AsRow>
  extends AsGridOptions<TRow>, OrUndefined<WindowRowLimits> {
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
 * without its markup. Rows are loaded as they scroll into view. Render them with `key={view.slot}`,
 * which reuses the elements, or with `key={view.key}` when a cell has state of its own.
 */
export function useAsWindowTableGrid<TRow extends Record<string, any> = AsRow>(
  given: UseAsWindowTableGridOptions<TRow> = {},
  table?: AsTableHandle,
): AsWindowGrid {
  const options = useGridOptions(given as UseAsWindowTableGridOptions);
  const core = useCore("useAsWindowTableGrid", table);
  const functions = useRowFunctions(gridFunctionsOf(options));
  const grid = useUnit(
    (live) => {
      const { state } = core;
      const outer = shallowRef<HTMLElement | null>(null);
      const above = shallowRef<HTMLElement | null>(null);
      const banner = createElementHeight(above);
      const size = createWindowSize(state, {
        container: outer,
        limits: () => live,
        extraHeight: banner.height,
      });
      const grid = createGrid(core, live, functions, true, (columns, wrapper) => {
        const pool = shallowRef<HTMLElement | null>(null);
        const viewport = createWindowViewport(state, {
          wrapper,
          pool,
          rowHeight: () => live.rowHeight ?? DEFAULT_ROW_HEIGHT_PX,
          wheelRowsPerTick: () => live.wheelRowsPerTick ?? 1,
          columns: () => columns.value,
          onMetrics: size.onMetrics,
        });
        const statusOf = createRowStatus(functions);
        const window = createWindowRows(state, {
          columns: () => columns.value,
          select: () => selectOf(live),
          hooks: () => rowHooksOf(functions, live, statusOf),
          peekRow: () => viewport.peekRow.value,
        });
        const keep = createKeepRows();
        const keysOf = createRowKeys(state);
        const viewsOf = (slots: WindowSlot[]) => {
          const keys = keysOf(slots.map(({ row, s }) => ({ row, place: s })));
          return keep(
            slots.map((slot, i) => ({
              key: keys[i]!,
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
              note: slot.note,
            })),
          );
        };
        return {
          ...window,
          selectAll: window.selectAllState,
          bodyRef: measured(pool).ref,
          press: viewport.press,
          rows: computed(() => viewsOf(window.slots.value)),
          viewsOf: ({ list }) => viewsOf(window.slotsOf(list)),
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
    [core],
  );
  // Its `rows` is a number.
  return useGridOf(grid, table, { ...options, rows: undefined }, functions);
}

export interface UseAsWindowScrollbarOptions {
  /** Smallest height of the thumb, in px. Default 24. */
  thumbMinHeight?: number | undefined;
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
  options: UseAsWindowScrollbarOptions = {},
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
