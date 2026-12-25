import type { Ref, Unit } from "../reactivity";
import { clampTopIndex } from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";
import type { WindowMetrics } from "./window-viewport";
import { createWatcher } from "../units";

/** How many rows tall the app wants a window table. */
export interface WindowRowLimits {
  /** Exactly this many; wins over the other two. */
  rows?: number;
  minRows?: number;
  maxRows?: number;
}

export interface WindowSizeOptions {
  /** The element around the header, the rows and what is above them. */
  container: Ref<HTMLElement | null>;
  limits: () => WindowRowLimits;
  /** Height of what the container holds beside the table (the selection banner). */
  extraHeight: Ref<number>;
}

/**
 * The size of a window table: `onMetrics` takes what `createWindowViewport` measured, limits it,
 * and sets the rows in view and the container's height.
 */
export function createWindowSize(
  state: ReactiveTableState,
  opts: WindowSizeOptions,
): Unit & { onMetrics: (metrics: WindowMetrics) => void } {
  let last: WindowMetrics | undefined;

  function limits(): { min?: number; max?: number } {
    const { rows, minRows, maxRows } = opts.limits();
    return { min: rows ?? minRows, max: rows ?? maxRows };
  }

  function applySize() {
    const container = opts.container.value;
    if (!container || !last) return;
    const { rowHeightPx, chromePx } = last;
    const { min, max } = limits();
    const px = (rows: number) => `${rows * rowHeightPx + chromePx + opts.extraHeight.value}px`;
    const { style } = container;
    style.minHeight = min === undefined ? "" : px(min);
    // The height for all of `max`, so that a box without one of its own gets it: there the table is
    // as tall as its rows, which it renders by its height. A lower box makes it lower.
    style.height = style.flexBasis = max === undefined ? "" : px(max);
    style.maxHeight = max === undefined ? "" : `min(${px(max)}, 100%)`;
  }

  const heightWatcher = createWatcher(opts.extraHeight, applySize);
  return {
    onMetrics(metrics) {
      const { min, max } = limits();
      let rows = metrics.fits;
      if (min !== undefined && rows < min) rows = min;
      if (max !== undefined && rows > max) rows = max;
      state.viewportRowCount.value = rows;
      const top = clampTopIndex(state.topIndex.value, state.totalCount.value, rows);
      if (top !== state.topIndex.value) state.topIndex.value = top;
      last = metrics;
      applySize();
    },
    start: () => heightWatcher.start(),
  };
}
