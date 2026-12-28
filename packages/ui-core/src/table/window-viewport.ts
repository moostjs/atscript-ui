import { nextTick, ref, type Ref, type Unit } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import { clampTopIndex, DEFAULT_ROW_HEIGHT_PX } from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";
import { createWatcher, startUnits } from "../units";
import { createAttachment, observeSize } from "./attachment";
import { keepRowFocus } from "./row-focus";
import { createRafBatch } from "./raf-batch";

/** What a window table's box has room for. */
export interface WindowMetrics {
  /** Whole rows that fit, without any limit of the app. */
  fits: number;
  /** Height of a rendered row. */
  rowHeightPx: number;
  /** Height the header and a horizontal scrollbar take. */
  chromePx: number;
  /** Height of what stands in the place of the rows when there are none ("no data", an error). */
  messagePx: number;
}

export interface WindowViewportOptions {
  /** The box: it scrolls sideways only. */
  wrapper: Ref<HTMLElement | null>;
  /** The `<tbody>` of the rows. */
  pool: Ref<HTMLElement | null>;
  /** Height a row is asked to have, in px. */
  rowHeight: () => number;
  /** Rows one step of the wheel moves. */
  wheelRowsPerTick: () => number;
  columns: () => readonly ColumnDef[];
  /** Receives each measurement; it sets `state.viewportRowCount` (see `createWindowSize`). */
  onMetrics: (metrics: WindowMetrics) => void;
}

export interface WindowViewport extends Unit {
  /**
   * The box has a band under its last whole row: one more row is rendered there, cut off. Rendered
   * only — `state.viewportRowCount` stays the whole rows. A box sized from its rows has no band,
   * so this row never grows the box it is measured in.
   */
  peekRow: Ref<boolean>;
  /**
   * The row under the pointer, told before its click is handled; `-1` at a key press. A press on
   * the cut-off row does not scroll: the rows are reused, so the second click of a double-click
   * would land on the next one.
   */
  press: (index: number) => void;
}

const TOUCH_AXIS_SLOP_PX = 6;

/**
 * The scrolling of a window table: only the rows in view exist, so the wheel and a touch drag
 * move `state.topIndex` instead of a scroll position. It keeps the active row in view and
 * measures how many rows fit. Start it once the elements are there.
 */
export function createWindowViewport(
  state: ReactiveTableState,
  opts: WindowViewportOptions,
): WindowViewport {
  const peekRow = ref(false);
  const clamp = (n: number) =>
    clampTopIndex(n, state.totalCount.value, state.viewportRowCount.value);

  // A trackpad sends more than 120 wheel events a second: one move per frame.
  let pendingTop: number | null = null;
  const batch = createRafBatch<number>((next) => {
    pendingTop = null;
    if (next !== state.topIndex.value) state.topIndex.value = next;
  });
  const currentTop = () => pendingTop ?? state.topIndex.value;
  function moveTo(index: number) {
    const next = clamp(index);
    if (next === currentTop()) return;
    pendingTop = next;
    batch.schedule(next);
  }

  function onWheel(event: WheelEvent) {
    // A sideways gesture scrolls the box.
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    moveTo(currentTop() + Math.sign(event.deltaY) * opts.wheelRowsPerTick());
  }

  // A touch drag locks to one axis on its first move past the slop: a vertical one moves the
  // rows, a sideways one is left to the browser. The cells need `touch-action: pan-x`, so that
  // the browser never pans vertically from them; cancelling the move is only a fallback, skipped
  // once the browser has made the move uncancelable.
  let gesture: { x: number; y: number; top: number; axis?: "x" | "y" } | null = null;
  function onTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    if (!touch) return;
    gesture = { x: touch.clientX, y: touch.clientY, top: state.topIndex.value };
  }
  function onTouchMove(event: TouchEvent) {
    const touch = event.touches[0];
    if (touch === undefined || gesture === null) return;
    if (gesture.axis === undefined) {
      const dx = Math.abs(touch.clientX - gesture.x);
      const dy = Math.abs(touch.clientY - gesture.y);
      if (dx < TOUCH_AXIS_SLOP_PX && dy < TOUCH_AXIS_SLOP_PX) return;
      gesture.axis = dx > dy ? "x" : "y";
    }
    if (gesture.axis === "x") return;
    if (event.cancelable) event.preventDefault();
    const rowHeight = opts.rowHeight();
    if (rowHeight <= 0) return;
    state.topIndex.value = clamp(gesture.top + Math.trunc((gesture.y - touch.clientY) / rowHeight));
  }
  function onTouchEnd() {
    gesture = null;
  }

  let pressed = -1;
  /** The active row that was brought into view last. */
  let followed = -1;
  // `viewportRowCount` too: real rows can be taller than the placeholders they replace, and the
  // smaller viewport may leave out the active row (`aria-activedescendant` needs it rendered).
  // Only a row that was in view: the user may have scrolled away from it.
  const activeRow = createWatcher(
    [state.activeIndex, state.viewportRowCount],
    ([index, viewport], [, viewportBefore]) => {
      const inView = viewport + (index === pressed ? 1 : 0);
      pressed = -1;
      if (index >= 0 && viewport <= 0) return;
      const moved = index !== followed;
      followed = index;
      if (index < 0) return;
      const top = currentTop();
      if (!moved && (index < top || index >= top + viewportBefore)) return;
      if (index < top) moveTo(index);
      else if (index >= top + inView) moveTo(index - viewport + 1);
    },
  );

  /** The height rows were rendered with last, and the one asked for then: without rows it still counts. */
  let known = { asked: 0, px: 0 };

  /** The height of the header that counts. */
  let headHeight = 0;

  /**
   * The box can get its height from what is measured (see `createWindowSize`). Then the rows that fit
   * are those of the new height, at once: with the ones of before the scrollbar would come and go, and
   * the box would be another one twice in the same frame.
   */
  function measure() {
    const before = opts.wrapper.value?.clientHeight;
    measureOnce();
    if (opts.wrapper.value?.clientHeight !== before) measureOnce();
  }

  function measureOnce() {
    const wrapper = opts.wrapper.value;
    const pool = opts.pool.value;
    if (!wrapper) return;
    const wrapperClient = wrapper.clientHeight;
    const hScrollbar = Math.max(0, wrapper.offsetHeight - wrapperClient);
    // The header is what the table has beside its rows: its own `offsetHeight` can disagree with
    // the layout.
    const poolHeight = pool?.offsetHeight ?? 0;
    const asked = opts.rowHeight();
    const rowCount = pool?.children.length ?? 0;
    // Once, before the first rows: the box may get its height by it. A height that the app gives is
    // taken as it is.
    const row =
      pool && rowCount === 0 && known.asked !== asked && asked === DEFAULT_ROW_HEIGHT_PX
        ? measureTextRow(pool, asked)
        : undefined;
    const table = pool?.parentElement;
    const head = table
      ? (row?.head ?? Math.max(0, table.offsetHeight - poolHeight))
      : (wrapper.querySelector("thead")?.offsetHeight ?? 0);
    // Both are rounded: a pixel less is no other header, and the box must not shrink by it.
    if (head > headHeight || head < headHeight - 1) headHeight = head;
    const usable = Math.max(0, wrapperClient - headHeight);

    // The height of a `<tr>` is a minimum: padding and borders can grow a row past the one asked
    // for. So the rendered average counts, rounded up: a row too many would be cut off.
    const measured = rowCount > 0 && poolHeight > 0 ? Math.ceil(poolHeight / rowCount) : 0;
    if (measured) known = { asked, px: measured };
    else if (row?.px) known = { asked, px: row.px };
    const rowHeightPx = known.asked === asked ? known.px : asked;
    const fits = Math.max(0, Math.floor(usable / rowHeightPx));
    // A band of a pixel or so is rounding, not room.
    peekRow.value = usable - fits * rowHeightPx >= 2;

    opts.onMetrics({
      fits,
      rowHeightPx,
      chromePx: headHeight + hScrollbar,
      messagePx: rowCount > 0 ? 0 : heightInside(wrapper) - headHeight,
    });
  }
  // Once the rows are rendered, or the message in their place, and before the browser paints. A box
  // without a height is not laid out: it is measured when it gets one.
  const rowsMeasure = createRafBatch<void>(() => {
    if (opts.wrapper.value?.clientHeight) measure();
  });
  let started = false;
  let measuring = false;
  function scheduleMeasure() {
    if (measuring) return;
    measuring = true;
    void nextTick(() => {
      measuring = false;
      if (started) measure();
    });
  }

  const units: Unit[] = [
    activeRow,
    createAttachment(opts.wrapper, (node) => {
      // `overflow-y: hidden` still scrolls by script, and the browser does so when a control in
      // the cut-off row takes focus. Only `topIndex` moves the rows.
      const onScroll = () => {
        if (node.scrollTop !== 0) node.scrollTop = 0;
      };
      node.addEventListener("scroll", onScroll);
      const unobserve = observeSize(node, scheduleMeasure);
      return () => {
        node.removeEventListener("scroll", onScroll);
        unobserve();
      };
    }),
    createAttachment(opts.wrapper, keepRowFocus),
    createAttachment(opts.pool, (node) => {
      const listeners = new AbortController();
      const { signal } = listeners;
      // Not passive, or `preventDefault` does nothing.
      node.addEventListener("wheel", onWheel, { signal, passive: false });
      node.addEventListener("touchmove", onTouchMove, { signal, passive: false });
      node.addEventListener("touchstart", onTouchStart, { signal, passive: true });
      node.addEventListener("touchend", onTouchEnd, { signal });
      node.addEventListener("touchcancel", onTouchEnd, { signal });
      const unobserve = observeSize(node, scheduleMeasure);
      return () => {
        listeners.abort();
        unobserve();
      };
    }),
    // These change the header's height without resizing the box.
    createWatcher([opts.rowHeight, opts.columns], scheduleMeasure),
    // A box may be as high as its rows (see `createWindowSize`). Not `totalCount` itself: it changes
    // with every block a scroll loads when it is not known, and each measurement forces a layout.
    createWatcher(
      [state.loading, () => Math.min(state.totalCount.value, state.viewportRowCount.value + 1)],
      ([loading]) => {
        if (!loading) rowsMeasure.schedule();
      },
    ),
  ];

  return {
    peekRow,
    press(index) {
      pressed = index;
    },
    start() {
      started = true;
      const stop = startUnits(units);
      // A box that is laid out, now: with its metadata at hand the table's first query starts
      // before the next tick, and asks for a block only where a viewport is known.
      if (opts.wrapper.value?.clientHeight) measure();
      else scheduleMeasure();
      return () => {
        started = false;
        stop();
        batch.cancel();
        rowsMeasure.cancel();
        pendingTop = null;
        gesture = null;
        // No rows in view: nothing is loaded for a table that is not on screen.
        state.viewportRowCount.value = 0;
      };
    },
  };
}

/**
 * How high a row of text will be: the styles of the table decide, by their padding and line height.
 * And the header, which has a pixel more with rows below it in Safari: their shared border. A row is
 * put into the body, measured and taken out again, all before the browser paints.
 */
function measureTextRow(pool: HTMLElement, asked: number): { px: number; head: number } {
  const row = document.createElement("tr");
  row.style.height = `${asked}px`;
  // A line without a width.
  row.insertCell().textContent = "\u200b";
  pool.append(row);
  const { height } = row.getBoundingClientRect();
  const head = Math.max(0, pool.parentElement!.offsetHeight - pool.offsetHeight);
  row.remove();
  return { px: Math.ceil(height), head };
}

/** The height of all elements in `box`, however tall it is itself. */
function heightInside(box: HTMLElement): number {
  let height = 0;
  for (const element of box.children) height += (element as HTMLElement).offsetHeight;
  return height;
}
