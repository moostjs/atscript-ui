import { nextTick, type Ref, type Unit } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import { DEFAULT_ROW_HEIGHT_PX } from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";
import { createWatcher, startUnits } from "../units";
import { createAttachment, observeSize } from "./attachment";
import { keepRowFocus } from "./row-focus";

export interface TableScrollOptions {
  /** The scroll box around the table; the header sticks to its top. */
  container: Ref<HTMLElement | null>;
  /** Height of a row, in px, when only the rows in view are rendered. */
  virtualRowHeight: () => number | undefined;
  /** Rows of the table, rendered or not. */
  rowCount: () => number;
  columns: () => readonly ColumnDef[];
}

// A `scrollTop` reads back fractionally off the integer written on hi-DPI screens; without slack
// the check below writes again and again, a row up, a row down.
const SCROLL_TOLERANCE = 1.5;

const headerHeight = (container: HTMLElement) =>
  container.querySelector("thead")?.offsetHeight ?? 0;

/**
 * The scroll box of a table that renders its rows into the page: it scrolls the active row into
 * view and counts the rows in view (`state.navViewportRowCount`, the step of PageUp / PageDown).
 */
export function createTableScroll(state: ReactiveTableState, opts: TableScrollOptions): Unit {
  // `scrollIntoView` ignores the sticky header, and so does the index maths of virtualizers.
  // The first and the last row pin to the ends; a write of less than a pixel is skipped. The box
  // needs `overflow-anchor: none`, or the browser moves it again when the rows re-render.
  function scrollToVirtualRow(container: HTMLElement, index: number, rowHeight: number) {
    const max = Math.max(0, container.scrollHeight - container.clientHeight);
    const head = headerHeight(container);
    const top = container.scrollTop;
    let target: number;
    if (index >= opts.rowCount() - 1) target = max;
    else if (index <= 0) target = 0;
    else {
      const rowTop = head + index * rowHeight;
      const rowBottom = rowTop + rowHeight;
      if (rowTop < top + head - SCROLL_TOLERANCE) target = rowTop - head;
      else if (rowBottom > top + container.clientHeight + SCROLL_TOLERANCE) {
        target = rowBottom - container.clientHeight;
      } else return;
    }
    target = Math.round(Math.max(0, Math.min(max, target)));
    if (Math.abs(target - top) >= 1) container.scrollTop = target;
  }

  function scrollToRow(index: number) {
    const container = opts.container.value;
    if (!container || index < 0) return;
    const rowHeight = opts.virtualRowHeight();
    if (rowHeight) {
      scrollToVirtualRow(container, index, rowHeight);
      return;
    }
    const row = document.getElementById(state.rowId(index))?.getBoundingClientRect();
    if (!row) return;
    const box = container.getBoundingClientRect();
    const top = box.top + headerHeight(container);
    if (row.top < top - SCROLL_TOLERANCE) container.scrollTop -= top - row.top;
    else if (row.bottom > box.bottom + SCROLL_TOLERANCE) {
      container.scrollTop += row.bottom - box.bottom;
    }
  }

  function countRows() {
    const container = opts.container.value;
    const rowHeight = opts.virtualRowHeight() ?? DEFAULT_ROW_HEIGHT_PX;
    if (!container || rowHeight <= 0) return;
    const usable = Math.max(0, container.clientHeight - headerHeight(container));
    const fits = Math.floor(usable / rowHeight);
    if (state.navViewportRowCount.value !== fits) state.navViewportRowCount.value = fits;
  }

  const units: Unit[] = [
    // After the render: a new row has to be there to be measured.
    createWatcher(state.activeIndex, scrollToRow, { flush: "post" }),
    createAttachment(opts.container, (node) => {
      void nextTick(countRows);
      return observeSize(node, countRows);
    }),
    createAttachment(opts.container, keepRowFocus),
    createWatcher(opts.virtualRowHeight, countRows),
    createWatcher(opts.columns, () => void nextTick(countRows)),
  ];
  return { start: () => startUnits(units) };
}
