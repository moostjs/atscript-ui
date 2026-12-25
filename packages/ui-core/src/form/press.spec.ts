import { afterEach, describe, expect, it, vi } from "vitest";
import { listenersOn } from "../__tests__/listeners";
import { afterPress, followPresses } from "./press";

const stops: (() => void)[] = [];
const follow = () => {
  const stop = followPresses();
  stops.push(stop);
  return stop;
};
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

const fire = (type: string, init: MouseEventInit = {}) =>
  document.body.dispatchEvent(
    new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, ...init }),
  );
const task = () => new Promise((resolve) => setTimeout(resolve));

describe("afterPress", () => {
  // WHY: the message of the field that was left moved the button before its click.
  it("waits for the click, and is done before what the click does", async () => {
    follow();
    const done: string[] = [];
    document.body.addEventListener("click", () => done.push("click"), { once: true });
    fire("pointerdown", { buttons: 1 });
    fire("mousedown", { buttons: 1 });
    afterPress(() => done.push("left"));
    fire("mousemove", { buttons: 1 });
    fire("pointerup");
    fire("mouseup");
    expect(done).toEqual([]);
    fire("click");
    expect(done).toEqual(["left", "click"]);
    await task();
    expect(done).toEqual(["left", "click"]);
    afterPress(() => done.push("at once"));
    expect(done).toHaveLength(3);
  });

  it.each<[string, () => void]>([
    ["released elsewhere, with no click", () => fire("mouseup")],
    ["outside the window: the next move is without the button", () => fire("mousemove")],
    ["a scroll takes the finger", () => fire("pointercancel")],
    ["a menu opens", () => fire("contextmenu", { buttons: 1 })],
    ["the window loses the focus", () => window.dispatchEvent(new FocusEvent("blur"))],
  ])("%s: it is done then", async (_, release) => {
    follow();
    const act = vi.fn();
    fire("pointerdown", { buttons: 1 });
    afterPress(act);
    release();
    expect(act).not.toHaveBeenCalled();
    await task();
    expect(act).toHaveBeenCalledTimes(1);
  });

  it("a tap: the browser moves the focus at the `mousedown` that comes after the finger is up", async () => {
    follow();
    const act = vi.fn();
    fire("pointerdown", { buttons: 1 });
    fire("pointerup");
    await task();
    fire("mousedown", { buttons: 1 });
    afterPress(act);
    expect(act).not.toHaveBeenCalled();
    fire("mouseup");
    fire("click");
    expect(act).toHaveBeenCalledTimes(1);
  });

  it("with the keyboard, another button, or no form on the page it is done at once", () => {
    const act = vi.fn();
    fire("mousedown", { buttons: 1 });
    afterPress(act);
    follow();
    afterPress(act);
    fire("mousedown", { button: 2, buttons: 2 });
    afterPress(act);
    expect(act).toHaveBeenCalledTimes(3);
  });

  it("several forms: the last one that goes does what waits, and no listener is left", () => {
    const listeners = listenersOn(window);
    const act = vi.fn();
    const [first, second] = [follow(), follow()];
    fire("mousedown", { buttons: 1 });
    afterPress(act);
    first();
    first();
    expect(act).not.toHaveBeenCalled();
    second();
    expect(act).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });
});
