import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createWindowViewport } from "./window-viewport";
import { mockColumn, startTableState } from "../__tests__/table-helpers";
import { countListeners, sized, stubFrames, stubResizeObserver } from "../__tests__/dom-helpers";

const ROW = 32;
const HEAD = 40;

let frames: ReturnType<typeof stubFrames>;
let sizes: ReturnType<typeof stubResizeObserver>;
beforeEach(() => {
  frames = stubFrames();
  sizes = stubResizeObserver();
});
afterEach(() => vi.unstubAllGlobals());

/** A box of `height` px around a header and rows. */
function setup(height = HEAD + 10 * ROW, renderedRows = 0, rowHeight = ROW) {
  const wrapper = document.createElement("div");
  const table = document.createElement("table");
  const pool = document.createElement("tbody");
  for (let i = 0; i < renderedRows; i++) pool.append(document.createElement("tr"));
  table.append(pool);
  wrapper.append(table);
  sized(wrapper, { clientHeight: height, offsetHeight: height });
  sized(pool, { offsetHeight: renderedRows * ROW });
  sized(table, { offsetHeight: HEAD + renderedRows * ROW });

  const { state } = startTableState({ blockQuery: true });
  state.totalCount.value = 100;
  const onMetrics = vi.fn(({ fits }: { fits: number }) => {
    state.viewportRowCount.value = fits;
  });
  const columns = shallowRef([mockColumn("name")]);
  const viewport = createWindowViewport(state, {
    wrapper: shallowRef(wrapper),
    pool: shallowRef(pool),
    rowHeight: () => rowHeight,
    wheelRowsPerTick: () => 1,
    columns: () => columns.value,
    onMetrics,
  });
  return { wrapper, table, pool, state, viewport, onMetrics, columns };
}

function wheel(deltaY: number, deltaX = 0) {
  return new WheelEvent("wheel", { deltaY, deltaX, cancelable: true });
}

describe("createWindowViewport", () => {
  it("touches neither the elements nor the state before its start", async () => {
    const { pool, state, onMetrics } = setup();
    pool.dispatchEvent(wheel(1));
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(0);
    expect(onMetrics).not.toHaveBeenCalled();
    expect(sizes.observed.size).toBe(0);
  });

  // WHY: with the metadata at hand the first query starts before the next tick, and without a
  // measurement it asks for a page instead of a block.
  it("has measured when its start returns", () => {
    const { state, viewport } = setup();
    viewport.start();
    expect(state.viewportRowCount.value).toBe(10);
  });

  // WHY: a dialog as high as its rows gets its height while they load, and must not grow with them.
  it("without rows it takes the height a row of text will have, and leaves none behind", async () => {
    const { wrapper, pool, viewport, onMetrics } = setup();
    const measured = vi
      .spyOn(HTMLTableRowElement.prototype, "getBoundingClientRect")
      .mockReturnValue({ height: 35.9 } as DOMRect);
    viewport.start();
    expect(onMetrics).toHaveBeenLastCalledWith(expect.objectContaining({ rowHeightPx: 36 }));
    expect(pool.children).toHaveLength(0);
    // Once: not at a new size of the box, nor at a scroll.
    sizes.resize(wrapper);
    pool.dispatchEvent(wheel(1));
    await nextTick();
    frames.frame();
    await nextTick();
    expect(onMetrics.mock.calls.length).toBeGreaterThan(1);
    expect(measured).toHaveBeenCalledTimes(1);
    measured.mockRestore();
  });

  // WHY: Safari draws the border between the header and the first row in the header. The box of a
  // dialog got a pixel more with the rows, a frame after it was measured.
  it("without rows the header counts as it will be above them", () => {
    const { table, pool, viewport, onMetrics } = setup();
    const rows = () => pool.children.length;
    const height = (el: HTMLElement, get: () => number) =>
      Object.defineProperty(el, "offsetHeight", { configurable: true, get });
    height(pool, () => rows() * ROW);
    height(table, () => (rows() > 0 ? HEAD + 1 : HEAD) + rows() * ROW);
    viewport.start();
    expect(onMetrics).toHaveBeenLastCalledWith(expect.objectContaining({ chromePx: HEAD + 1 }));
  });

  // WHY: with the rows that fitted into the box of before, its scrollbar came and went in one frame:
  // Safari says "ResizeObserver loop completed with undelivered notifications".
  it("takes the rows that fit into the height its measurement gives the box", () => {
    const { wrapper, state, viewport, onMetrics } = setup(HEAD);
    onMetrics.mockImplementation(({ fits }) => {
      state.viewportRowCount.value = fits;
      sized(wrapper, { clientHeight: HEAD + 10 * ROW, offsetHeight: HEAD + 10 * ROW });
    });
    viewport.start();
    expect(state.viewportRowCount.value).toBe(10);
    expect(onMetrics).toHaveBeenCalledTimes(2);
  });

  // WHY: the heights of the table and of its rows are rounded; the box shrank by a pixel with the rows.
  it("a header a pixel less is the same one, another one counts", async () => {
    const { wrapper, table, viewport, onMetrics } = setup();
    viewport.start();
    const chrome = async (offsetHeight: number) => {
      sized(table, { offsetHeight });
      sizes.resize(wrapper);
      await nextTick();
      return onMetrics.mock.lastCall;
    };
    for (const [height, chromePx] of [
      [HEAD - 1, HEAD],
      [HEAD + 1, HEAD + 1],
      [HEAD - 10, HEAD - 10],
    ] as const) {
      expect(await chrome(height)).toEqual([expect.objectContaining({ chromePx })]);
    }
  });

  it("does not measure a row where the app gives its height", () => {
    const { viewport, onMetrics } = setup(undefined, 0, 48);
    const measured = vi.spyOn(HTMLTableRowElement.prototype, "getBoundingClientRect");
    viewport.start();
    expect(onMetrics).toHaveBeenLastCalledWith(expect.objectContaining({ rowHeightPx: 48 }));
    expect(measured).not.toHaveBeenCalled();
    measured.mockRestore();
  });

  it("measures once the rows, or the message in their place, are rendered", async () => {
    const { wrapper, table, pool, state, viewport, onMetrics } = setup(undefined, 10);
    viewport.start();
    await nextTick();
    frames.frame();
    onMetrics.mockClear();
    // More than fit either way: a box sized from its rows stays as it is.
    state.totalCount.value = 200;
    await nextTick();
    frames.frame();
    expect(onMetrics).not.toHaveBeenCalled();

    const message = document.createElement("div");
    sized(message, { offsetHeight: 90 });
    state.totalCount.value = 0;
    await nextTick();
    pool.replaceChildren();
    sized(pool, { offsetHeight: 0 });
    sized(table, { offsetHeight: HEAD });
    wrapper.append(message);
    expect(onMetrics).not.toHaveBeenCalled();
    frames.frame();
    expect(onMetrics.mock.lastCall![0]).toMatchObject({ messagePx: 90, rowHeightPx: ROW });

    // Another message, after a query that brought nothing either.
    state.querying.value = true;
    await nextTick();
    sized(message, { offsetHeight: 120 });
    state.querying.value = false;
    await nextTick();
    frames.frame();
    expect(onMetrics.mock.lastCall![0]).toMatchObject({ messagePx: 120 });
  });

  // WHY: a table that got its first rows again had room for them as they are asked for, and they are
  // higher: the last one did not fit.
  it("without rows a row counts as high as they were rendered last", async () => {
    const { table, pool, state, viewport, onMetrics } = setup(HEAD + 100, 2);
    sized(pool, { offsetHeight: 100 });
    sized(table, { offsetHeight: HEAD + 100 });
    viewport.start();
    expect(onMetrics.mock.lastCall![0]).toMatchObject({ rowHeightPx: 50 });
    pool.replaceChildren();
    sized(pool, { offsetHeight: 0 });
    sized(table, { offsetHeight: HEAD });
    state.totalCount.value = 0;
    await nextTick();
    frames.frame();
    expect(onMetrics.mock.lastCall![0]).toMatchObject({ rowHeightPx: 50 });
  });

  it("measures the rows that fit, and again after a resize or new columns", async () => {
    const { wrapper, viewport, onMetrics, columns } = setup();
    viewport.start();
    await nextTick();
    expect(onMetrics.mock.calls).toEqual([
      [{ fits: 10, rowHeightPx: ROW, chromePx: HEAD, messagePx: 0 }],
    ]);
    sized(wrapper, { clientHeight: HEAD + 5 * ROW });
    sizes.resize(wrapper);
    sizes.resize(wrapper);
    await nextTick();
    expect(onMetrics).toHaveBeenCalledTimes(2);
    expect(onMetrics).toHaveBeenLastCalledWith({
      fits: 5,
      rowHeightPx: ROW,
      chromePx: HEAD + 5 * ROW,
      messagePx: 0,
    });
    columns.value = [];
    await nextTick();
    await nextTick();
    expect(onMetrics).toHaveBeenCalledTimes(3);
  });

  it("measures the rows as rendered, and shows one more in a band below the last", async () => {
    const { pool, table, viewport, onMetrics } = setup(HEAD + 10 * ROW, 4);
    sized(pool, { offsetHeight: 4 * 50 });
    sized(table, { offsetHeight: HEAD + 4 * 50 });
    viewport.start();
    await nextTick();
    expect(onMetrics).toHaveBeenLastCalledWith({
      fits: 6,
      rowHeightPx: 50,
      chromePx: HEAD,
      messagePx: 0,
    });
    expect(viewport.peekRow.value).toBe(true);
  });

  it("the wheel moves the window once per frame, within the data", async () => {
    const { pool, state, viewport } = setup();
    viewport.start();
    await nextTick();
    const events = [wheel(3), wheel(120)];
    for (const event of events) pool.dispatchEvent(event);
    expect(events.map((e) => e.defaultPrevented)).toEqual([true, true]);
    expect(state.topIndex.value).toBe(0);
    frames.frame();
    expect(state.topIndex.value).toBe(2);
    state.topIndex.value = 90;
    pool.dispatchEvent(wheel(1));
    frames.frame();
    expect(state.topIndex.value).toBe(90);
  });

  it("leaves a sideways wheel to the browser", async () => {
    const { pool, state, viewport } = setup();
    viewport.start();
    await nextTick();
    const event = wheel(5, 20);
    pool.dispatchEvent(event);
    frames.frame();
    expect(event.defaultPrevented).toBe(false);
    expect(state.topIndex.value).toBe(0);
  });

  it("keeps the active row in view, but not for a press on the cut-off row", async () => {
    const { state, viewport } = setup();
    viewport.start();
    await nextTick();
    await nextTick();
    state.setActive(10);
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(1);
    viewport.press(11);
    state.setActive(11);
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(1);
    state.setActive(0);
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(0);
  });

  // WHY: placeholders are lower than real rows, so the count changes at each step into rows that
  // are not loaded. The table went back to the clicked row each time.
  it("another number of rows does not bring back an active row the user scrolled away from", async () => {
    const { state, viewport } = setup();
    viewport.start();
    state.setActive(2);
    await nextTick();
    state.topIndex.value = 50;
    for (const rows of [14, 10]) {
      state.viewportRowCount.value = rows;
      await nextTick();
      frames.frame();
      expect(state.topIndex.value).toBe(50);
    }
    // Its next move does.
    state.setActive(3);
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(3);
  });

  it("an active row that was in view stays in it when fewer rows fit", async () => {
    const { state, viewport } = setup();
    viewport.start();
    state.viewportRowCount.value = 14;
    await nextTick();
    state.setActive(13);
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(0);
    state.viewportRowCount.value = 10;
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(4);
  });

  it("a row made active before the box is measured is scrolled to once it is", async () => {
    const { wrapper, state, viewport } = setup(0);
    viewport.start();
    state.setActive(30);
    await nextTick();
    sized(wrapper, { clientHeight: HEAD + 10 * ROW, offsetHeight: HEAD + 10 * ROW });
    sizes.resize(wrapper);
    await nextTick();
    await nextTick();
    frames.frame();
    expect(state.topIndex.value).toBe(21);
  });

  it("undoes a scroll the browser makes in the box", () => {
    const { wrapper, viewport } = setup();
    viewport.start();
    wrapper.scrollTop = 20;
    wrapper.dispatchEvent(new Event("scroll"));
    expect(wrapper.scrollTop).toBe(0);
  });

  it("a stop leaves nothing behind, and it starts again", async () => {
    const { wrapper, pool, state, viewport, onMetrics } = setup();
    const listeners = [countListeners(wrapper), countListeners(pool)];
    const stop = viewport.start();
    const started = listeners.map((count) => count());
    expect(sizes.observed.size).toBe(2);
    pool.dispatchEvent(wheel(1));
    stop();
    expect(listeners.map((count) => count())).toEqual([0, 0]);
    expect(sizes.observed.size).toBe(0);
    expect(frames.waiting.size).toBe(0);
    await nextTick();
    // The one of its start.
    expect(onMetrics).toHaveBeenCalledTimes(1);
    expect(state.viewportRowCount.value).toBe(0);

    viewport.start();
    expect(listeners.map((count) => count())).toEqual(started);
    await nextTick();
    expect(onMetrics).toHaveBeenCalledTimes(2);
    pool.dispatchEvent(wheel(1));
    frames.frame();
    expect(state.topIndex.value).toBe(1);
  });
});
