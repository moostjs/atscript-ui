import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRowDrag } from "./row-drag";

const SIZE = 100;

/** Rows `a`, `b`, `c` of 100 px: one below the other, or side by side. */
function setup(axis: "x" | "y", direction = "ltr") {
  const list = document.createElement("ol");
  list.style.direction = direction;
  const rows = ["a", "b", "c"].map((id, i) => {
    const row = document.createElement("li");
    row.setAttribute("data-as-row", id);
    row.style.direction = direction;
    const at = (axis === "x" && direction === "rtl" ? 2 - i : i) * SIZE;
    row.getBoundingClientRect = () =>
      axis === "y" ? new DOMRect(0, at, 200, SIZE) : new DOMRect(at, 0, SIZE, 30);
    return row;
  });
  // Such as "+" behind the chips.
  list.append(...rows, document.createElement("li"));
  document.body.append(list);
  const moved = vi.fn<(id: string, target: string, position: "before" | "after") => void>();
  const drag = createRowDrag(moved);
  rows[0]!.addEventListener("pointerdown", drag.onDown);
  const send = (type: string, x: number, y: number) =>
    (type === "pointerdown" ? rows[0]! : window).dispatchEvent(
      new PointerEvent(type, {
        clientX: x,
        clientY: y,
        pointerId: 1,
        isPrimary: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  return { drag, moved, send };
}

beforeEach(() => vi.stubGlobal("requestAnimationFrame", () => 0));
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("dragging a row", () => {
  it("from top to bottom, by half of the row below the pointer", () => {
    const { drag, moved, send } = setup("y");
    send("pointerdown", 10, 50);
    send("pointermove", 10, 52);
    expect(drag.dragged.value).toBeNull();
    send("pointermove", 10, 120);
    // Before the next one it stands already.
    expect([drag.dragged.value, drag.place.value]).toEqual(["a", null]);
    send("pointermove", 10, 180);
    expect(drag.place.value).toEqual({ id: "b", position: "after" });
    send("pointermove", 10, 215);
    expect(drag.place.value).toEqual({ id: "c", position: "before" });
    // A little beside the list, then far from it.
    send("pointermove", 220, 290);
    expect(drag.place.value).toEqual({ id: "c", position: "after" });
    send("pointermove", 290, 290);
    expect(drag.place.value).toBeNull();
    send("pointerup", 10, 330);
    expect(moved.mock.calls).toEqual([["a", "c", "after"]]);
    expect([drag.dragged.value, drag.place.value]).toEqual([null, null]);
  });

  it("from left to right, and on a page from right to left", () => {
    const ltr = setup("x");
    ltr.send("pointerdown", 50, 10);
    ltr.send("pointermove", 190, 10);
    ltr.send("pointerup", 190, 10);
    expect(ltr.moved.mock.calls).toEqual([["a", "b", "after"]]);

    document.body.replaceChildren();
    // `c` `b` `a`
    const rtl = setup("x", "rtl");
    rtl.send("pointerdown", 250, 10);
    rtl.send("pointermove", 190, 10);
    expect(rtl.drag.place.value).toBeNull();
    rtl.send("pointermove", 110, 10);
    expect(rtl.drag.place.value).toEqual({ id: "b", position: "after" });
    rtl.send("pointerup", 110, 10);
    expect(rtl.moved.mock.calls).toEqual([["a", "b", "after"]]);
  });

  it("Escape ends it without a change", () => {
    const { drag, moved, send } = setup("y");
    send("pointerdown", 10, 50);
    send("pointermove", 10, 280);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    send("pointerup", 10, 280);
    expect([moved.mock.calls.length, drag.dragged.value]).toEqual([0, null]);
  });
});
