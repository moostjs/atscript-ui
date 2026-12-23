import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import AsWindowTable from "../components/as-window-table.vue";
import AsWindowScrollbar from "../components/internal/as-window-scrollbar.vue";
import { kbd, mockColumn, mountWithTableContext, stubRect } from "./helpers";

// happy-dom has no layout: fake the three heights `recompute()` reads. The
// wrapper box is BOX px tall, the header HEAD px, every row ROW px.
const ROW = 48;
const HEAD = 36;
const TOTAL = 100;
let box = 0;

function offsetHeight(el: HTMLElement): number {
  if (el.classList.contains("as-window-table-wrapper")) return box;
  if (el.classList.contains("as-window-row-pool")) return el.children.length * ROW;
  if (el.tagName === "TABLE") {
    const pool = el.querySelector(".as-window-row-pool");
    return HEAD + (pool?.children.length ?? 0) * ROW;
  }
  return 0;
}

const saved = {
  offset: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!,
  client: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight")!,
};

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return offsetHeight(this);
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("as-window-table-wrapper") ? box : 0;
    },
  });
});

afterEach(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", saved.offset);
  Object.defineProperty(HTMLElement.prototype, "clientHeight", saved.client);
});

/** Mount in a `boxPx` tall wrapper and let the mount-time measurement land. */
async function mountTable(boxPx: number, props: Record<string, unknown> = {}) {
  box = boxPx;
  const { wrapper, state } = mountWithTableContext(AsWindowTable, {
    columns: [mockColumn("name")],
    seedRows: Array.from({ length: TOTAL }, (_, i) => ({ id: i, name: `r${i}` })),
    props: { rowHeight: ROW, ...props },
  });
  await flushPromises();
  // Vue drops an event of the millisecond its element was rendered in, which no user is quick
  // enough to send: a click right after the mount would be lost.
  const rendered = Date.now();
  await vi.waitUntil(() => Date.now() > rendered, { interval: 1 });
  const el = wrapper.element as HTMLElement;
  const rows = () => [...el.querySelectorAll<HTMLElement>(".as-window-row-pool tr")];
  const scroller = el.querySelector(".as-window-table-wrapper") as HTMLElement;
  const pool = el.querySelector(".as-window-row-pool") as HTMLElement;
  return { wrapper, state, rows, scroller, pool };
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// 610 - 36 = 574 px for rows: 11 whole rows (528 px) and a 46 px band.
const BAND_BOX = 610;
const FITS = 11;

describe("<AsWindowTable> peek row", () => {
  it("fills the band under the last whole row with one more, clipped row", async () => {
    const { state, rows } = await mountTable(BAND_BOX);
    expect(state.viewportRowCount.value).toBe(FITS);
    expect(rows()).toHaveLength(FITS + 1);
    expect(rows().at(-1)!.getAttribute("aria-rowindex")).toBe(String(FITS + 2));
  });

  it("renders no peek row at the end of the data: the last row is fully visible", async () => {
    const { state, rows } = await mountTable(BAND_BOX);
    state.topIndex.value = TOTAL - FITS;
    await flushPromises();
    expect(rows()).toHaveLength(FITS);
    expect(rows().at(-1)!.getAttribute("aria-rowindex")).toBe(String(TOTAL + 1));
  });

  // A box sized from its rows (`rows` / `min-rows` / `max-rows`, or one with no
  // definite height) has no band; a peek row there would grow the box it is
  // measured in, one row per measurement.
  it("renders no peek row when the box holds a whole number of rows", async () => {
    const { state, rows } = await mountTable(HEAD + FITS * ROW);
    expect(state.viewportRowCount.value).toBe(FITS);
    expect(rows()).toHaveLength(FITS);
  });

  // The measured stride is rounded up: a pixel left over is rounding, not room.
  it("renders no peek row for a 1 px band", async () => {
    const { state, rows } = await mountTable(HEAD + FITS * ROW + 1);
    expect(state.viewportRowCount.value).toBe(FITS);
    expect(rows()).toHaveLength(FITS);
  });

  // Rows are keyed by slot: had the click moved the window, the second click of
  // a double-click would land on the same `<tr>` showing the NEXT row.
  it("a double-click on the peek row is that row's; the window does not move", async () => {
    const { wrapper, state, rows } = await mountTable(BAND_BOX);
    const peek = rows().at(-1)!;
    peek.click();
    await nextFrame();
    await flushPromises();
    expect(state.activeIndex.value).toBe(FITS);
    expect(state.topIndex.value).toBe(0);

    peek.click();
    peek.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    await nextFrame();
    await flushPromises();
    expect(state.topIndex.value).toBe(0);
    const dblclicks = wrapper.findComponent(AsWindowTable).emitted("row-dblclick")!;
    expect(dblclicks).toHaveLength(1);
    expect(dblclicks[0]![0]).toMatchObject({ id: FITS });
    expect(rows().at(-1)!.classList.contains("as-table-row-active")).toBe(true);
  });

  it("a multi-select double-click on the peek row toggles that row twice, never the next", async () => {
    const { state, rows } = await mountTable(BAND_BOX, { select: "multi" });
    const peek = rows().at(-1)!;
    peek.click();
    await nextFrame();
    await flushPromises();
    expect(peek.getAttribute("aria-selected")).toBe("true");
    expect(state.selectedCount.value).toBe(1);
    peek.click();
    peek.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    await nextFrame();
    await flushPromises();
    expect(state.topIndex.value).toBe(0);
    expect(state.selectedCount.value).toBe(0);
  });

  it("the wrapper never scrolls vertically", async () => {
    const { scroller } = await mountTable(BAND_BOX);
    // What the browser does when a control in the clipped row takes focus.
    scroller.scrollTop = 1;
    scroller.dispatchEvent(new Event("scroll"));
    expect(scroller.scrollTop).toBe(0);
  });

  it("ArrowDown from the last whole row moves the window one row", async () => {
    const { state, rows, pool } = await mountTable(BAND_BOX);
    // A click on the peek row leaves it where it is…
    rows().at(-1)!.click();
    await nextFrame();
    await flushPromises();
    expect(state.topIndex.value).toBe(0);
    // …the keyboard onto it brings it into view.
    pool.dispatchEvent(kbd({ key: "ArrowUp", bubbles: true }));
    await nextFrame();
    await flushPromises();
    expect([state.activeIndex.value, state.topIndex.value]).toEqual([FITS - 1, 0]);
    pool.dispatchEvent(kbd({ key: "ArrowDown", bubbles: true }));
    await nextFrame();
    await flushPromises();
    expect([state.activeIndex.value, state.topIndex.value]).toEqual([FITS, 1]);
    expect(rows().at(-2)!.classList.contains("as-table-row-active")).toBe(true);
  });

  // Tab would reach the clipped checkbox and leave focus on a hidden control.
  it("the peek row's checkbox is no Tab stop", async () => {
    const { rows } = await mountTable(BAND_BOX, { select: "multi" });
    const tabindex = () =>
      rows().map((tr) => tr.querySelector(".as-table-checkbox")!.getAttribute("tabindex"));
    expect(tabindex()).toEqual([...Array.from({ length: FITS }, () => "0"), "-1"]);
  });

  it("the scrollbar range and PageDown count whole rows only", async () => {
    const { wrapper, state, pool } = await mountTable(BAND_BOX);
    const scrollbar = wrapper.findComponent(AsWindowScrollbar);
    expect(scrollbar.props()).toMatchObject({ viewportRowCount: FITS });

    // A page jump from near the end stops at the last whole-row window.
    state.topIndex.value = TOTAL - FITS - 1;
    await flushPromises();
    const track = scrollbar.find(".as-window-scrollbar-track");
    stubRect(track.element, 0, 20, 600);
    await track.trigger("click", { clientY: 590 });
    expect(state.topIndex.value).toBe(TOTAL - FITS);

    state.topIndex.value = 0;
    state.setActive(0);
    pool.dispatchEvent(kbd({ key: "PageDown", bubbles: true }));
    expect(state.activeIndex.value).toBe(FITS - 1);
  });
});
