import type { Ref, Unit } from "../reactivity";
import { clampTopIndex } from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";
import type { WindowMetrics } from "./window-viewport";
import { createWatcher } from "../units";

/** How many rows tall the app wants a window table. */
export interface WindowRowLimits {
  /** Exactly this many; wins over the other two. */
  rows?: number;
  /** At least this many, also when there are fewer rows. */
  minRows?: number;
  /** At most this many: with fewer rows the table is as tall as they are. */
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
  /**
   * The rows of the last answer: they stay while others are loaded, and so does the height. While
   * the first is awaited: `undefined`, the room of `maxRows`.
   */
  let total: number | undefined;

  function limits(): { min?: number; max?: number } {
    const { rows, minRows, maxRows } = opts.limits();
    return { min: rows ?? minRows, max: rows ?? maxRows };
  }

  function applySize() {
    const container = opts.container.value;
    if (!container || !last) return;
    const { rowHeightPx, chromePx, messagePx } = last;
    const { min, max } = limits();
    const px = (body: number) => `${body + chromePx + opts.extraHeight.value}px`;
    const { style } = container;
    style.minHeight = min === undefined ? "" : px(min * rowHeightPx);
    // A height, as the table renders its rows by it, and a box without one of its own has none to
    // give. A lower box makes it lower.
    let height = "";
    if (max !== undefined) {
      const body = total === 0 ? messagePx : (total ?? max) * rowHeightPx;
      height = px(Math.min(Math.max(body, (min ?? 0) * rowHeightPx), max * rowHeightPx));
    }
    style.height = style.flexBasis = height;
    style.maxHeight = height && `min(${height}, 100%)`;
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
      if (!state.loading.value) total = state.totalCount.value;
      applySize();
    },
    start: () => heightWatcher.start(),
  };
}
