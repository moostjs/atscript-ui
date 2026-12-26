import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sized } from "../__tests__/dom-helpers";
import { followSwipe } from "./pointer-swipe";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** A control of 100 px. */
function setup(direction = "ltr") {
  const el = document.createElement("span");
  el.style.direction = direction;
  const track = sized(document.createElement("span"), { clientWidth: 100 });
  track.setAttribute("data-as-track", "");
  el.append(track);
  document.body.append(el);
  const onStep = vi.fn<(by: -1 | 1) => void>();
  const onClick = vi.fn<() => void>();
  el.addEventListener("pointerdown", (event) => followSwipe(event, onStep));
  el.addEventListener("click", onClick);
  const send = (type: string, x: number, y = 0, at = 0, pointerType = "touch") => {
    const init = { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true };
    const event = new PointerEvent(type, { ...init, pointerType, buttons: 0 });
    Object.defineProperty(event, "timeStamp", { value: at });
    el.dispatchEvent(event);
  };
  /** Slowly, unless a time is given. */
  const swipe = (dx: number, dy = 0, time = 1000) => {
    send("pointerdown", 0);
    send("pointermove", dx / 2, dy / 2);
    send("pointermove", dx, dy);
    send("pointerup", dx, dy, time);
  };
  const steps = () => {
    vi.advanceTimersByTime(160);
    const made = onStep.mock.calls.map(([by]) => by);
    onStep.mockClear();
    return made;
  };
  return { el, send, swipe, steps, onStep, onClick };
}
const shift = (el: HTMLElement) => [
  el.getAttribute("data-as-swiping"),
  el.style.getPropertyValue("--as-swipe"),
];

it("follows the finger, slides on and steps then", () => {
  const { el, send, steps, onStep, onClick } = setup();
  send("pointerdown", 0);
  send("pointermove", -8);
  expect(shift(el)).toEqual([null, ""]);
  send("pointermove", -30);
  expect(shift(el)).toEqual(["move", "-30px"]);
  send("pointermove", -300);
  expect(shift(el)).toEqual(["move", "-100px"]);
  send("pointermove", -41);
  send("pointerup", -41, 0, 1000);
  expect(shift(el)).toEqual(["snap", "-100px"]);
  // The click of this press is none.
  el.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }));
  expect([onClick.mock.calls.length, onStep.mock.calls.length]).toEqual([0, 0]);
  expect(steps()).toEqual([1]);
  expect(shift(el)).toEqual([null, ""]);
  el.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }));
  expect(onClick).toHaveBeenCalledOnce();
});

it("a short way goes back, unless it was quick", () => {
  const { swipe, steps } = setup();
  swipe(39);
  expect(steps()).toEqual([]);
  swipe(41);
  expect(steps()).toEqual([-1]);
  swipe(30, 0, 200);
  expect(steps()).toEqual([-1]);
  swipe(20, 0, 100);
  expect(steps()).toEqual([]);
});

it("on a page from right to left the finger goes the other way", () => {
  const { el, send, swipe, steps } = setup("rtl");
  send("pointerdown", 0);
  send("pointermove", 60);
  send("pointerup", 60, 0, 1000);
  expect(shift(el)).toEqual(["snap", "100px"]);
  expect(steps()).toEqual([1]);
  swipe(-60);
  expect(steps()).toEqual([-1]);
});

it("mostly up or down is the page's until the finger is lifted; a mouse does not swipe", () => {
  const { el, send, swipe, steps } = setup();
  swipe(60, 50);
  expect(steps()).toEqual([]);
  send("pointerdown", 0);
  send("pointermove", 2, 20);
  send("pointermove", 90, 20);
  expect(shift(el)).toEqual([null, ""]);
  send("pointerup", 90, 20);
  send("pointerdown", 0, 0, 0, "mouse");
  send("pointermove", 60);
  expect(shift(el)).toEqual([null, ""]);
});

it("cancelled it goes back; the next press does not wait for the last one", () => {
  const { send, swipe, steps, onStep } = setup();
  send("pointerdown", 0);
  send("pointermove", -90);
  send("pointercancel", -90);
  expect(steps()).toEqual([]);
  swipe(-60);
  swipe(-60);
  expect(onStep).toHaveBeenCalledOnce();
  expect(steps()).toEqual([1, 1]);
});

it("with reduced motion it steps at once", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const { swipe, onStep } = setup();
  swipe(-60);
  expect(onStep.mock.calls).toEqual([[1]]);
});
