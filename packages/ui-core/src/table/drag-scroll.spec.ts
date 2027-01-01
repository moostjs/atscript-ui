import { ref } from "vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDragScroll } from "./drag-scroll";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("a press moves no focus, and a button has it with its click; an input takes the press", () => {
  const row = document.createElement("div");
  row.innerHTML = "<button>A</button><span role=button tabindex=-1>×</span><input>";
  const before = document.createElement("input");
  document.body.append(before, row);
  const [button, remove, input] = [...row.children] as HTMLElement[];
  const stop = createDragScroll(ref(row)).start();
  before.focus();
  const isKept = (target: Element, init: MouseEventInit = {}) =>
    !target.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true, ...init }),
    );
  expect([row, button!, remove!].map((part) => isKept(part))).toEqual([true, true, true]);
  expect([isKept(input!), isKept(row, { button: 1 })]).toEqual([false, false]);
  remove!.click();
  expect(document.activeElement).toBe(before);
  button!.click();
  expect(document.activeElement).toBe(button);
  stop();
  expect(isKept(row)).toBe(false);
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
