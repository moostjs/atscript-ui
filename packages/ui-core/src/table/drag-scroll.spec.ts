import { ref } from "vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { touch } from "../__tests__/dom-helpers";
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

it("a finger beside the × of a chip is one beside the chips, on it the click is that of the ×", () => {
  const row = document.createElement("div");
  row.innerHTML = `<span class="chip">A<span class="as-filter-field-chip-remove"><i></i></span></span><button>B</button>`;
  document.body.append(row);
  const [chip, button] = [...row.children] as HTMLElement[];
  const remove = chip!.querySelector("span")!;
  const clicked: string[] = [];
  row.addEventListener("click", ({ target }) => clicked.push((target as Element).className));
  row.className = "row";
  button!.className = "button";
  const stop = createDragScroll(ref(row)).start();
  /** The browser has the click go to `target`, the finger was on `finger`; none for a mouse. */
  const press = (finger: Element | undefined, target: Element, detail = 1) => {
    clicked.length = 0;
    if (finger) touch(target, finger);
    else target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail });
    target.dispatchEvent(click);
    return [click.defaultPrevented, ...clicked];
  };
  const own = [false, remove.className];
  for (const finger of [chip!, row, document.body]) {
    expect(press(finger, remove)).toEqual([true, "row"]);
  }
  expect(press(remove.firstElementChild!, remove)).toEqual(own);
  expect(press(chip!, button!)).toEqual([false, "button"]);
  // A mouse after a finger, and the click of a keyboard or a screen reader.
  expect(press(undefined, remove)).toEqual(own);
  press(chip!, remove);
  clicked.length = 0;
  remove.click();
  expect(clicked).toEqual([remove.className]);
  stop();
  expect(press(chip!, remove)).toEqual(own);
});

it.each([1, -1])("a vertical wheel scrolls the row while it has more that way (%i)", (way) => {
  const row = document.createElement("div");
  document.body.append(row);
  if (way < 0) row.style.direction = "rtl";
  let left = 0;
  // The end is between two pixels, as the widths of words are.
  Object.defineProperties(row, {
    clientWidth: { value: 100 },
    scrollWidth: { value: 150 },
    scrollLeft: {
      get: () => left * way,
      set(to: number) {
        left = Math.min(Math.max(to * way, 0), 49.6);
      },
    },
  });
  const stop = createDragScroll(ref(row)).start();
  /** Where the row is then, and if the page stays. */
  const wheel = (deltaY: number, deltaX = 0) => {
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX, deltaY });
    row.dispatchEvent(event);
    return [left, event.defaultPrevented];
  };
  expect([wheel(-30), wheel(30), wheel(30), wheel(30)]).toEqual([
    [0, false],
    [30, true],
    [49, true],
    [49, false],
  ]);
  expect([wheel(-20), wheel(5, 30)]).toEqual([
    [29, true],
    [29, false],
  ]);
  // From the real end, as after a new chip.
  row.scrollLeft = 50 * way;
  expect([left, wheel(30), wheel(30)]).toEqual([49.6, [49, true], [49, false]]);
  stop();
});
