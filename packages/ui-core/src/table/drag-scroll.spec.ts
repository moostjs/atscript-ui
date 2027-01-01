import { ref } from "vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDragScroll } from "./drag-scroll";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("a drag scrolls and makes no click, a press that stays makes one", async () => {
  const row = document.createElement("div");
  document.body.append(row);
  const clicked = vi.fn();
  document.body.addEventListener("click", clicked);
  const stop = createDragScroll(ref(row)).start();
  const press = (...xs: number[]) => {
    const send = (type: string, clientX: number) =>
      row.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, clientX }));
    send("pointerdown", xs[0]!);
    for (const x of xs) send("pointermove", x);
    send("pointerup", xs.at(-1)!);
    row.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    vi.runAllTimers();
  };
  press(50, 40, 20);
  expect([row.scrollLeft, clicked.mock.calls.length]).toEqual([30, 0]);
  press(50, 52);
  expect([row.scrollLeft, clicked.mock.calls.length]).toEqual([30, 1]);
  stop();
  document.body.removeEventListener("click", clicked);
});
