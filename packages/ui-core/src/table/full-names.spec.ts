import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followFullNames } from "./full-names";

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  document.body.innerHTML = `
    <ul><li data-as-name-box>
      <button id="grip" data-as-grip></button>
      <span id="name" data-as-name>Revenue of last year</span>
      <button id="word">Sum</button>
    </li></ul>
    <button id="chip" data-as-name-box><span id="in" data-as-name="All of it">All</span><i id="icon"></i></button>
    <button id="short" data-as-name-box><span id="fits" data-as-name>Rows</span></button>`;
  for (const id of ["name", "in"]) {
    Object.defineProperties(el(id), { scrollWidth: { value: 200 }, clientWidth: { value: 90 } });
  }
  stop = followFullNames();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

const el = (id: string) => document.getElementById(id)!;
const bubble = () => document.querySelector(".as-name-bubble")?.textContent ?? null;
let x = 0;
function send(type: string, id: string, pointerType: string, init: PointerEventInit = {}) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    clientX: x,
    pointerType,
    ...init,
  });
  el(id).dispatchEvent(event);
  return event;
}
function hover(id: string) {
  x++;
  send("pointerover", id, "mouse");
}

describe("a name that is cut off", () => {
  it("shows for a mouse that rests, on the name or on its own button", () => {
    hover("name");
    vi.advanceTimersByTime(249);
    expect(bubble()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(bubble()).toBe("Revenue of last year");
    hover("word");
    vi.advanceTimersByTime(500);
    expect(bubble()).toBeNull();
    hover("icon");
    vi.advanceTimersByTime(250);
    expect(bubble()).toBe("All of it");
    send("pointerdown", "chip", "mouse");
    expect(bubble()).toBeNull();
    // The button may be another element since the press, below a mouse that rests.
    send("pointerover", "icon", "mouse");
    vi.advanceTimersByTime(250);
    expect(bubble()).toBeNull();
    hover("fits");
    vi.advanceTimersByTime(250);
    expect(bubble()).toBeNull();
  });

  it("shows at the focus of the keyboard, for everything in its box", () => {
    const matches = vi.spyOn(Element.prototype, "matches");
    matches.mockImplementation((selector) => selector === ":focus-visible");
    el("word").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(bubble()).toBe("Revenue of last year");
    // The page moves below a mouse that rests.
    send("pointerover", "fits", "mouse");
    document.dispatchEvent(new Event("scroll"));
    expect(bubble()).toBe("Revenue of last year");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(bubble()).toBeNull();
    el("word").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    el("word").dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    expect(bubble()).toBeNull();
    matches.mockRestore();
  });

  it("shows at a long tap, which is no click then", () => {
    const onClick = vi.fn<() => void>();
    el("chip").addEventListener("click", onClick);
    const click = () =>
      el("chip").dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
      );
    send("pointerdown", "in", "touch");
    vi.advanceTimersByTime(450);
    expect(bubble()).toBe("All of it");
    expect(send("contextmenu", "in", "touch").defaultPrevented).toBe(true);
    send("pointerup", "in", "touch");
    expect(bubble()).toBeNull();
    click();
    expect(onClick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    // A short one is a click.
    send("pointerdown", "in", "touch");
    send("pointerup", "in", "touch");
    click();
    vi.advanceTimersByTime(500);
    expect([onClick.mock.calls.length, bubble()]).toEqual([1, null]);
    expect(send("contextmenu", "in", "touch").defaultPrevented).toBe(false);
  });

  it("a finger: the grip is the row, another button is not, and moving ends it", () => {
    send("pointerdown", "word", "touch");
    vi.advanceTimersByTime(450);
    expect(bubble()).toBeNull();
    send("pointerdown", "grip", "touch");
    vi.advanceTimersByTime(450);
    expect(bubble()).toBe("Revenue of last year");
    send("pointermove", "grip", "touch", { clientX: x + 10 });
    expect(bubble()).toBeNull();
    send("pointerdown", "name", "touch");
    send("pointermove", "name", "touch", { clientX: x + 10 });
    vi.advanceTimersByTime(450);
    expect(bubble()).toBeNull();
  });

  it("does not show beside the window that its button has opened", () => {
    el("chip").setAttribute("aria-haspopup", "dialog");
    el("chip").setAttribute("aria-expanded", "true");
    hover("in");
    vi.advanceTimersByTime(250);
    expect(bubble()).toBeNull();
    el("chip").setAttribute("aria-expanded", "false");
    hover("name");
    hover("in");
    vi.advanceTimersByTime(250);
    expect(bubble()).toBe("All of it");
  });

  it("is one for the page: the last who stops ends it", () => {
    const second = followFullNames();
    stop();
    stop();
    hover("name");
    vi.advanceTimersByTime(250);
    expect(document.querySelectorAll(".as-name-bubble")).toHaveLength(1);
    second();
    expect(bubble()).toBeNull();
    hover("in");
    vi.advanceTimersByTime(250);
    expect(bubble()).toBeNull();
  });
});
