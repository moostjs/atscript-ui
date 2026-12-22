import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createTableScroll } from "./table-scroll";
import { mockColumn, rows, startTableState } from "../__tests__/table-helpers";
import { placed, sized, stubResizeObserver } from "../__tests__/dom-helpers";

const HEAD = 40;
const TOTAL = 100;

let sizes: ReturnType<typeof stubResizeObserver>;
beforeEach(() => {
  sizes = stubResizeObserver();
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function setup(rowHeight?: number) {
  const container = sized(document.createElement("div"), {
    clientHeight: HEAD + 200,
    scrollHeight: HEAD + TOTAL * 20,
  });
  const head = sized(document.createElement("thead"), { offsetHeight: HEAD });
  container.append(head);
  document.body.append(container);
  const { state } = startTableState({ blockQuery: true });
  state.results.value = rows(0, TOTAL);
  state.totalCount.value = TOTAL;
  const columns = shallowRef([mockColumn("name")]);
  const scroll = createTableScroll(state, {
    container: shallowRef(container),
    virtualRowHeight: () => rowHeight,
    rowCount: () => TOTAL,
    columns: () => columns.value,
  });
  return { container, head, state, columns, scroll };
}

describe("createTableScroll", () => {
  it.each([
    ["down to a row below", 0, 30, 31 * 20 + HEAD - (HEAD + 200)],
    ["up to a row above", 1000, 10, 200],
    ["not for a row in view", 100, 7, 100],
    ["to the very end for the last row", 0, TOTAL - 1, HEAD + TOTAL * 20 - (HEAD + 200)],
    ["to the very start for the first", 300, 0, 0],
  ])("scrolls a virtual table %s", async (_, from, index, to) => {
    const { container, state, scroll } = setup(20);
    container.scrollTop = from;
    scroll.start();
    state.setActive(index);
    await nextTick();
    expect(container.scrollTop).toBe(to);
  });

  it("scrolls to the rendered row otherwise, clear of the sticky header", async () => {
    const { container, state, scroll } = setup();
    placed(container, 100, HEAD + 200);
    const row = placed(document.createElement("div"), 350, 20);
    row.id = state.rowId(5);
    document.body.append(row);
    scroll.start();
    state.setActive(5);
    await nextTick();
    expect(container.scrollTop).toBe(30);
    row.id = state.rowId(6);
    placed(row, 130, 20);
    state.setActive(6);
    await nextTick();
    expect(container.scrollTop).toBe(20);
  });

  it("counts the rows in view, and again after a resize or new columns", async () => {
    const { container, head, state, columns, scroll } = setup(20);
    scroll.start();
    await nextTick();
    expect(state.navViewportRowCount.value).toBe(10);
    sized(container, { clientHeight: HEAD + 100 });
    sizes.resize(container);
    expect(state.navViewportRowCount.value).toBe(5);
    sized(head, { offsetHeight: HEAD + 40 });
    columns.value = [];
    await nextTick();
    await nextTick();
    expect(state.navViewportRowCount.value).toBe(3);
  });

  it("does nothing before its start nor after its stop, and starts again", async () => {
    const { container, state, scroll } = setup(20);
    state.setActive(50);
    await nextTick();
    expect(container.scrollTop).toBe(0);
    scroll.start()();
    expect(sizes.observed.size).toBe(0);
    container.scrollTop = 0;
    state.setActive(60);
    await nextTick();
    expect(container.scrollTop).toBe(0);
    scroll.start();
    expect(sizes.observed.size).toBe(1);
    await nextTick();
    expect(container.scrollTop).toBe(61 * 20 - 200);
  });
});
