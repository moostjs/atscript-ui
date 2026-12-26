import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shallowRef } from "vue";
import type { ChartPoint, ChartType } from "./chart";
import { chartNames, createChartList, createChartShown } from "./chart-list";

const pointOf = (key: string, over: Partial<ChartPoint> = {}): ChartPoint => ({
  key,
  value: key,
  text: key,
  label: "1",
  size: 1,
  start: 0,
  share: 100,
  isChosen: false,
  isRest: false,
  isEmptyGroup: false,
  canChoose: true,
  part: null,
  partText: "",
  entry: undefined,
  ...over,
});

let stops: (() => void)[] = [];
let isFocusVisible = true;
beforeEach(() => {
  isFocusVisible = true;
  const own = Element.prototype as { matches: (this: Element, selector: string) => boolean };
  const { matches } = own;
  vi.spyOn(own, "matches").mockImplementation(function (this: Element, selector) {
    return selector === ":focus-visible" ? isFocusVisible : matches.call(this, selector);
  });
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** A list as the markup has it, 100 px wide from 50. */
function setup(type: ChartType, start: ChartPoint[]) {
  const element = document.createElement("div");
  document.body.append(element);
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ left: 50, width: 100 } as DOMRect);
  const list = shallowRef<HTMLElement | null>(element);
  const points = shallowRef(start);
  const currency = shallowRef<string | undefined>("EUR");
  const choose = vi.fn();
  const { shown, show } = createChartShown(() => points.value);
  const unit = createChartList({
    list,
    points: () => points.value,
    type: () => type,
    currency: () => currency.value,
    choose: (point) => choose(point.key),
    show,
  });
  const nodes = new Map<string, HTMLElement>();
  /** Keyed, as the frameworks do it. */
  function render(next = points.value) {
    points.value = next;
    for (const [key, node] of nodes) {
      if (next.some((point) => point.key === key)) continue;
      node.remove();
      nodes.delete(key);
    }
    for (const { key } of next) {
      let node = nodes.get(key);
      if (!node) {
        node = document.createElement("button");
        node.setAttribute("role", "option");
        node.innerHTML = "<span></span>";
        nodes.set(key, node);
        element.append(node);
      }
    }
  }
  render();
  const on = <K extends keyof typeof unit>(event: string, name: K) =>
    element.addEventListener(event, unit[name] as unknown as EventListener);
  on("click", "onClick");
  on("keydown", "onKeydown");
  on("focusin", "onFocusin");
  on("focusout", "onFocusout");
  on("pointerdown", "onPointerdown");
  on("pointermove", "onPointermove");
  on("pointerup", "onPointerup");
  on("pointercancel", "onPointercancel");
  on("pointerleave", "onPointerleave");
  stops.push(unit.start());
  const fire = (key: string, type: string, init: PointerEventInit = {}) =>
    nodes
      .get(key)!
      .firstElementChild!.dispatchEvent(
        new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, ...init }),
      );
  const press = (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
    document.activeElement!.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const focused = () => [...nodes].find(([, node]) => node === document.activeElement)?.[0];
  const name = () => shown.value?.key;
  return { ...unit, element, nodes, points, currency, choose, render, fire, press, focused, name };
}

const abcd = () => ["a", "b", "c", "d"].map((key) => pointOf(key));
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe("the keys", () => {
  it("one stop for Tab: the first, the chosen one, then the one with the focus last", () => {
    const { tabStop, render, nodes, currency } = setup("bars", abcd());
    expect(tabStop.value).toBe("a");
    render(abcd().map((point) => ({ ...point, isChosen: point.key === "c" })));
    expect(tabStop.value).toBe("c");
    nodes.get("b")!.focus();
    expect(tabStop.value).toBe("b");
    currency.value = "USD";
    expect(tabStop.value).toBe("c");
  });

  it("bars go up and down, columns to the sides; both stop at the ends", () => {
    const bars = setup("bars", abcd());
    bars.nodes.get("a")!.focus();
    expect([bars.press("ArrowDown"), bars.focused()]).toEqual([true, "b"]);
    expect([bars.press("ArrowRight"), bars.focused()]).toEqual([false, "b"]);
    expect([bars.press("End"), bars.press("ArrowDown"), bars.focused()]).toEqual([true, true, "d"]);
    expect([bars.press("Home", { ctrlKey: true }), bars.focused()]).toEqual([false, "d"]);
    expect([bars.press("Home"), bars.press("ArrowUp"), bars.focused()]).toEqual([true, true, "a"]);
    expect([bars.name(), bars.choose.mock.calls]).toEqual(["a", []]);

    const columns = setup("columns", abcd());
    columns.nodes.get("b")!.focus();
    expect([columns.press("ArrowDown"), columns.focused()]).toEqual([false, "b"]);
    expect([columns.press("ArrowRight"), columns.focused()]).toEqual([true, "c"]);
    expect([columns.press("ArrowLeft"), columns.focused()]).toEqual([true, "b"]);
  });

  it("new points: the focus stays with its key, else at its place", async () => {
    const { nodes, render, focused, tabStop } = setup("bars", abcd());
    nodes.get("b")!.focus();
    render(["a", "b", "x"].map((key) => pointOf(key)));
    await flush();
    expect(focused()).toBe("b");
    render(["p", "q", "r"].map((key) => pointOf(key)));
    await flush();
    expect([focused(), tabStop.value]).toEqual(["q", "q"]);
    render([pointOf("s")]);
    await flush();
    expect(focused()).toBe("s");
  });

  it("takes no focus that was elsewhere", async () => {
    const { nodes, render } = setup("bars", abcd());
    nodes.get("b")!.focus();
    nodes.get("b")!.blur();
    await flush();
    render(["p", "q"].map((key) => pointOf(key)));
    await flush();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("the point in the head", () => {
  it("under the pointer, else with visible focus, else the only chosen one", async () => {
    const { fire, name, nodes, render } = setup("bars", abcd());
    render(abcd().map((point) => ({ ...point, isChosen: point.key === "d" })));
    expect(name()).toBe("d");
    nodes.get("b")!.focus();
    expect(name()).toBe("b");
    fire("a", "pointermove", { pointerType: "mouse" });
    expect(name()).toBe("a");
    fire("a", "pointerleave", { pointerType: "mouse" });
    expect(name()).toBe("b");
    nodes.get("b")!.blur();
    await flush();
    expect(name()).toBe("d");
    isFocusVisible = false;
    nodes.get("a")!.focus();
    expect(name()).toBe("d");
    render(abcd().map((point) => ({ ...point, isChosen: point.key < "c" })));
    expect(name()).toBeUndefined();
  });
});

describe("choosing", () => {
  it("an arrow key names its point, also after a focus that the browser does not show", () => {
    isFocusVisible = false;
    const { nodes, press, name } = setup("bars", abcd());
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    nodes.get("a")!.focus();
    expect(name()).toBeUndefined();
    press("ArrowDown");
    expect(name()).toBe("b");
    expect(focus).toHaveBeenLastCalledWith({ focusVisible: true });
    // Already there.
    nodes.get("a")!.focus();
    expect(name()).toBeUndefined();
    press("Home");
    expect(name()).toBe("a");
  });

  it("a click chooses, not on the rest", () => {
    const { fire, choose, render } = setup("bars", abcd());
    render([...abcd(), pointOf("rest", { canChoose: false, isRest: true })]);
    fire("b", "click", { detail: 1 });
    fire("rest", "click", { detail: 1 });
    expect(choose.mock.calls).toEqual([["b"]]);
  });

  const touch = { pointerType: "touch" };

  it("a finger slides over the columns; lifting chooses, once", () => {
    const { fire, choose, name, tabStop } = setup("columns", abcd());
    fire("a", "pointerdown", { ...touch, clientX: 60 });
    expect(name()).toBe("a");
    // It keeps its first target.
    fire("a", "pointermove", { ...touch, clientX: 101 });
    expect(name()).toBe("c");
    fire("a", "pointermove", { ...touch, clientX: 900 });
    expect(name()).toBe("d");
    fire("a", "pointermove", { ...touch, clientX: 110 });
    fire("a", "pointerup", { ...touch, clientX: 110 });
    fire("a", "click", { detail: 1 });
    expect([choose.mock.calls, name(), tabStop.value]).toEqual([[["c"]], undefined, "c"]);
    // The next one counts, and so does a key after a finger without a click.
    fire("b", "click", { detail: 1 });
    fire("a", "pointerdown", { ...touch, clientX: 60 });
    fire("a", "pointerup", { ...touch, clientX: 60 });
    fire("d", "click", { detail: 0 });
    expect(choose.mock.calls).toEqual([["c"], ["b"], ["a"], ["d"]]);
  });

  it("the browser scrolls: nothing is chosen; a second finger does nothing", () => {
    const { fire, choose, name } = setup("columns", abcd());
    fire("a", "pointerdown", { ...touch, clientX: 60 });
    fire("a", "pointerdown", { ...touch, clientX: 140, pointerId: 2, isPrimary: false });
    fire("a", "pointerup", { ...touch, clientX: 140, pointerId: 2, isPrimary: false });
    expect(name()).toBe("a");
    fire("a", "pointercancel", touch);
    fire("a", "pointerup", { ...touch, clientX: 60 });
    expect([choose.mock.calls, name()]).toEqual([[], undefined]);
  });

  it("on bars a tap is a click", () => {
    const { fire, choose, name } = setup("bars", abcd());
    fire("b", "pointerdown", touch);
    fire("b", "pointermove", touch);
    expect(name()).toBeUndefined();
    fire("b", "pointerup", touch);
    fire("b", "click", { detail: 1 });
    expect(choose.mock.calls).toEqual([["b"]]);
  });
});

describe("the other types", () => {
  it("a line is as columns, the legend of a donut as bars", () => {
    const line = setup("line", abcd());
    line.nodes.get("a")!.focus();
    expect([line.press("ArrowRight"), line.focused()]).toEqual([true, "b"]);
    line.fire("a", "pointerdown", { pointerType: "touch", clientX: 60 });
    line.fire("a", "pointerup", { pointerType: "touch", clientX: 140 });
    expect(line.choose.mock.calls).toEqual([["d"]]);
    const donut = setup("donut", abcd());
    donut.nodes.get("a")!.focus();
    expect([donut.press("ArrowDown"), donut.press("ArrowRight"), donut.focused()]).toEqual([
      true,
      false,
      "b",
    ]);
  });

  it("the slices act as the points; a finger does not hover", () => {
    const {
      onSliceClick,
      onSlicePointermove,
      onSlicePointerleave,
      choose,
      name,
      tabStop,
      nodes,
      points,
    } = setup("donut", abcd());
    points.value = points.value.map((p) => ({ ...p, canChoose: p.key !== "d" }));
    const slice = (key: string) => {
      const path = document.createElement("i");
      path.setAttribute("data-key", key);
      return path;
    };
    onSlicePointermove({ target: slice("c"), pointerType: "touch" });
    expect(name()).toBeUndefined();
    nodes.get("a")!.focus();
    onSlicePointermove({ target: slice("c"), pointerType: "mouse" });
    expect(name()).toBe("c");
    onSlicePointermove({ target: document.body, pointerType: "mouse" });
    expect(name()).toBe("a");
    onSlicePointerleave();
    onSliceClick({ target: slice("c") });
    onSliceClick({ target: slice("d") });
    onSliceClick({ target: document.body });
    expect([choose.mock.calls, tabStop.value]).toEqual([[["c"]], "d"]);
  });
});

describe("the names below the columns", () => {
  const namesOf = (count: number, text = "May 2026") =>
    chartNames(Array.from({ length: count }, (_, i) => ({ key: `${i}`, text })));
  const ranks = (count: number) => namesOf(count).names.map(({ key, rank }) => `${key}:${rank}`);

  it("the ends always, the middle and the quarters with more room", () => {
    expect(ranks(0)).toEqual([]);
    expect(ranks(1)).toEqual(["0:1"]);
    expect(ranks(2)).toEqual(["0:1", "1:1"]);
    expect(ranks(5)).toEqual(["0:1", "1:3", "2:2", "3:3", "4:1"]);
    expect(ranks(8)).toEqual(["0:1", "4:2", "7:1"]);
    expect(ranks(12)).toEqual(["0:1", "3:3", "6:2", "8:3", "11:1"]);
  });

  it("have their place, and say when they are long", () => {
    const { names, isLong } = namesOf(4);
    expect(names.map(({ edge, at }) => [edge, at])).toEqual([
      ["start", 12.5],
      [undefined, 37.5],
      [undefined, 62.5],
      ["end", 87.5],
    ]);
    expect([isLong, namesOf(1).names[0]!.edge, namesOf(4, "September 2026!").isLong]).toEqual([
      false,
      "start",
      true,
    ]);
  });
});
