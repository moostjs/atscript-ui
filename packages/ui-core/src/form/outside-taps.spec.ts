// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { outsideTaps } from "./outside-taps";

const onClick = vi.fn();
let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `<i id="page"></i><div data-dismissable-layer><b id="popup"></b></div>`;
  document.addEventListener("click", onClick);
  stop = outsideTaps.start();
});
afterEach(() => {
  stop();
  document.removeEventListener("click", onClick);
  onClick.mockClear();
  vi.useRealTimers();
});

const at = (id: string) => document.getElementById(id)!;
function press(id: string, ...types: string[]) {
  for (const type of ["pointerdown", ...types]) {
    const init = { bubbles: true, pointerType: "touch", isPrimary: true };
    at(id).dispatchEvent(new PointerEvent(type, init));
  }
}
const clicks = () => {
  vi.advanceTimersByTime(200);
  return onClick.mock.calls.length;
};

it("a tap beside a popup that makes no click gets one, on the document", () => {
  press("page", "pointerup");
  expect(clicks()).toBe(1);
  expect(onClick.mock.calls[0]![0].target).toBe(document);
});

it("not a second one, nor for a finger that scrolls or taps in the popup", () => {
  press("page", "pointerup");
  at("page").click();
  expect(clicks()).toBe(1);
  press("page", "pointercancel", "pointerup");
  press("popup", "pointerup");
  expect(clicks()).toBe(1);
});

it("none without a popup, nor after the last stop", () => {
  const another = outsideTaps.start();
  another();
  document.querySelector("[data-dismissable-layer]")!.removeAttribute("data-dismissable-layer");
  press("page", "pointerup");
  expect(clicks()).toBe(0);
  document.body.lastElementChild!.setAttribute("data-dismissable-layer", "");
  press("page", "pointerup");
  stop();
  expect(clicks()).toBe(0);
  stop = outsideTaps.start();
});
