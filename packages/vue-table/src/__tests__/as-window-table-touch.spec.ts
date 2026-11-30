import { describe, it, expect, vi } from "vitest";
import { nextTick } from "vue";
import AsWindowTable from "../components/as-window-table.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

const ROW_HEIGHT = 32;

async function mountTable() {
  const { wrapper, state } = mountWithTableContext(AsWindowTable, {
    columns: [mockColumn("name")],
    seedRows: Array.from({ length: 100 }, (_, i) => ({ id: i, name: `r${i}` })),
    props: { rowHeight: ROW_HEIGHT },
    onReady: (s) => {
      s.viewportRowCount.value = 10;
    },
  });
  await nextTick();
  const pool = wrapper.element.querySelector(".as-window-row-pool") as HTMLElement;
  return { state, pool };
}

/** A touch event at one point; happy-dom's `TouchEvent` carries no `touches`. */
function touch(type: string, x: number, y: number, cancelable = true): Event {
  const event = new Event(type, { bubbles: true, cancelable });
  Object.defineProperty(event, "touches", {
    value: type === "touchend" ? [] : [{ clientX: x, clientY: y }],
  });
  return event;
}

function drag(pool: HTMLElement, from: [number, number], moves: [number, number][]): Event[] {
  pool.dispatchEvent(touch("touchstart", ...from));
  return moves.map(([x, y]) => {
    const event = touch("touchmove", x, y);
    pool.dispatchEvent(event);
    return event;
  });
}

describe("<AsWindowTable> touch scrolling", () => {
  it("a vertical drag moves the window and is cancelled", async () => {
    const { state, pool } = await mountTable();
    const [move] = drag(pool, [100, 300], [[103, 300 - 3 * ROW_HEIGHT]]);
    expect(move!.defaultPrevented).toBe(true);
    expect(state.topIndex.value).toBe(3);
  });

  it("a sideways drag is left to the browser for the whole gesture", async () => {
    const { state, pool } = await mountTable();
    const moves = drag(
      pool,
      [200, 300],
      [
        [120, 305],
        // The finger drifts down later in the same gesture: still sideways.
        [60, 300 - 3 * ROW_HEIGHT],
      ],
    );
    expect(moves.map((m) => m.defaultPrevented)).toEqual([false, false]);
    expect(state.topIndex.value).toBe(0);
  });

  it("decides the axis on the first move past the slop", async () => {
    const { state, pool } = await mountTable();
    const moves = drag(
      pool,
      [100, 300],
      [
        // A jitter inside the slop: neither cancelled nor applied, no lock.
        [102, 299],
        [100, 300 - 2 * ROW_HEIGHT],
      ],
    );
    expect(moves.map((m) => m.defaultPrevented)).toEqual([false, true]);
    expect(state.topIndex.value).toBe(2);
  });

  it("leaves a move the browser made uncancelable alone, and still moves the rows", async () => {
    const { state, pool } = await mountTable();
    pool.dispatchEvent(touch("touchstart", 100, 300));
    const move = touch("touchmove", 100, 300 - 2 * ROW_HEIGHT, false);
    const preventDefault = vi.spyOn(move, "preventDefault");
    pool.dispatchEvent(move);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(state.topIndex.value).toBe(2);
  });

  it("every row-pool cell, skeleton rows included, allows only sideways panning", async () => {
    const { wrapper } = mountWithTableContext(AsWindowTable, {
      columns: [mockColumn("name")],
      seedRows: [{ id: 0, name: "r0" }],
      totalCount: 10,
      // No fetches: the rows past the seeded one stay skeletons.
      blockQuery: true,
      props: { rowHeight: ROW_HEIGHT, select: "multi" },
      onReady: (s) => {
        s.viewportRowCount.value = 3;
      },
    });
    await nextTick();
    const root = wrapper.element;
    expect(root.querySelectorAll(".as-window-skeleton-row").length).toBe(2);
    const cells = [...root.querySelectorAll(".as-window-row-pool td")];
    // select + name + filler, on the data row and both skeleton rows
    expect(cells.length).toBe(9);
    for (const td of cells) expect(td.getAttribute("style")).toContain("touch-action: pan-x");
    // `touch-action` does not apply to row groups, and the header keeps panning.
    for (const th of root.querySelectorAll("thead th")) {
      expect(th.getAttribute("style") ?? "").not.toContain("touch-action");
    }
  });

  it("each gesture locks its own axis", async () => {
    const { state, pool } = await mountTable();
    drag(pool, [200, 300], [[100, 300]]);
    pool.dispatchEvent(touch("touchend", 0, 0));
    const [move] = drag(pool, [100, 300], [[100, 300 - ROW_HEIGHT]]);
    expect(move!.defaultPrevented).toBe(true);
    expect(state.topIndex.value).toBe(1);
  });
});
