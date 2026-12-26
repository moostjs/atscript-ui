import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getUiTexts } from "@atscript/ui";
import { openOrders, orders, type Row } from "../__tests__/quick-view-helpers";
import { startTableState } from "../__tests__/table-helpers";
import { quickViewOf } from "./quick-view";
import { createQuickViewName, type QuickViewName } from "./quick-view-name";
import { runQuickViewWindow } from "./quick-view-window";

let isPhone = false;
let stop: (() => void) | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  isPhone = false;
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: isPhone }));
  vi.stubGlobal("innerHeight", 700);
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: 1000,
  });
});
afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const at = (el: Element, left: number, top: number, width: number, height: number) => {
  el.getBoundingClientRect = () => new DOMRect(left, top, width, height);
};

const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const key = (name: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  document.activeElement!.dispatchEvent(event);
  return event;
};

/** Two names in a box that scrolls, a button beside it, and a place for the window. */
function setup(map = {}) {
  const table = openOrders();
  const { state } = startTableState({ def: table.def, clientFactory: table.clientFactory });
  state.quickViewMap.value = { customerId: map };
  const view = quickViewOf(state, { texts: getUiTexts(), client: () => undefined });
  const column = table.def.columns.find((c) => c.path === "customerId")!;
  document.body.innerHTML = `<div id="box" style="overflow: auto"><button id="a">A</button><button id="b">B</button></div>
    <button id="beside">Beside</button><dialog tabindex="-1"><button id="x">x</button><a href="/c/1">Open</a></dialog>`;
  const el = get("dialog") as HTMLDialogElement;
  at(get("#box"), 0, 0, 900, 600);
  at(get("#a"), 100, 50, 120, 20);
  at(get("#b"), 100, 80, 120, 20);
  Object.defineProperties(el, { offsetWidth: { value: 300 }, offsetHeight: { value: 200 } });
  const row: Record<string, Row> = { a: orders[0]!, b: orders[1]! };
  const names: Record<string, QuickViewName> = {};
  for (const id of ["a", "b"]) {
    const name = createQuickViewName(view, () => ({ row: row[id]!, column }));
    names[id] = name;
    const button = get(`#${id}`);
    button.addEventListener("click", name.handlers.click);
    button.addEventListener("dblclick", name.handlers.dblclick);
    button.addEventListener("pointerenter", name.handlers.pointerenter);
    button.addEventListener("pointerleave", name.handlers.pointerleave);
  }
  const run = () => (stop = runQuickViewWindow(el, view));
  const press = (selector: string, detail = 1) =>
    get(selector).dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
  const isOpen = () => view.content.value !== null;
  return { state, view, el, run, press, isOpen, row, names };
}
const mouse = (type: string, pointerType = "mouse") =>
  Object.assign(new Event(type), { pointerType });

describe("a name in a cell", () => {
  it("opens it, and closes it with the second press; the row hears nothing", () => {
    const { press, isOpen, view } = setup();
    const row = vi.fn();
    get("#box").addEventListener("click", row);
    get("#box").addEventListener("dblclick", row);
    press("#a");
    expect(view.content.value?.anchor).toBe(get("#a"));
    // The second click of a double click.
    press("#a", 2);
    get("#a").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(isOpen()).toBe(true);
    press("#b");
    expect(view.content.value?.anchor).toBe(get("#b"));
    press("#b");
    expect(isOpen()).toBe(false);
    expect(row).not.toHaveBeenCalled();
  });

  it("opens by the mouse only where a page says so, and then goes with it", () => {
    const { isOpen, view, el, run } = setup({ hover: true });
    get("#a").dispatchEvent(mouse("pointerenter", "touch"));
    vi.advanceTimersByTime(500);
    expect(isOpen()).toBe(false);
    get("#a").dispatchEvent(mouse("pointerenter"));
    vi.advanceTimersByTime(399);
    expect(isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(view.content.value?.byHover).toBe(true);
    get("#beside").focus();
    run();
    expect(document.activeElement).toBe(get("#beside"));
    // On the way into the window.
    get("#a").dispatchEvent(mouse("pointerleave"));
    vi.advanceTimersByTime(200);
    el.dispatchEvent(mouse("pointerenter"));
    vi.advanceTimersByTime(1000);
    expect(isOpen()).toBe(true);
    el.dispatchEvent(mouse("pointerleave"));
    vi.advanceTimersByTime(250);
    expect(isOpen()).toBe(false);
  });

  it("does not open by the mouse without that", () => {
    const { isOpen } = setup();
    get("#a").dispatchEvent(mouse("pointerenter"));
    vi.advanceTimersByTime(1000);
    expect(isOpen()).toBe(false);
  });

  it("a press keeps what the mouse opened, and the mouse does not take a pressed one away", () => {
    const { isOpen, view, press, el, run } = setup({ hover: true });
    get("#a").dispatchEvent(mouse("pointerenter"));
    vi.advanceTimersByTime(400);
    run();
    press("#a");
    expect(document.activeElement).toBe(el);
    get("#a").dispatchEvent(mouse("pointerleave"));
    get("#b").dispatchEvent(mouse("pointerenter"));
    vi.advanceTimersByTime(1000);
    expect(isOpen()).toBe(true);
    expect(view.content.value?.anchor).toBe(get("#a"));
  });

  it("says how the cell shows it", async () => {
    const { state, row, names } = setup();
    const read = () => names.a!.read();
    expect(read()).toBeUndefined();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(read()).toEqual({ isOpen: false, href: undefined, isQuiet: true });
    state.quickViewMap.value = { customerId: { hover: true, href: "/c/$1" } };
    expect(read()).toMatchObject({ href: undefined, isQuiet: false });
    state.quickViewMap.value = { customerId: { name: "link", href: "/c/$1" } };
    expect(read()).toMatchObject({ href: "/c/1", isQuiet: false });
    // Without an address the name opens the quick view itself.
    state.quickViewMap.value = { customerId: { name: "link" } };
    expect(read()).toMatchObject({ href: undefined, isQuiet: true });
    row.a = { ...row.a, customerId: null };
    expect(read()).toBeUndefined();
  });

  it("closes when its place gets another row, not a new version of the same", async () => {
    const { state, press, isOpen, row, names } = setup();
    names.a!.read();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    state.windowCache.value = new Map([
      [0, row.a!],
      [1, row.b!],
    ]);
    press("#a");
    expect([names.a!.read()?.isOpen, names.b!.read()?.isOpen]).toEqual([true, false]);
    names.b!.moved(true);
    const first = row.a!;
    row.a = { ...first };
    state.windowCache.value = new Map([[0, row.a]]);
    names.a!.moved();
    expect(isOpen()).toBe(true);
    // The same order, another customer.
    row.a = { ...first, customerId: 2 };
    state.windowCache.value = new Map([[0, row.a]]);
    names.a!.moved();
    expect(isOpen()).toBe(false);
    press("#a");
    row.a = row.b!;
    names.a!.moved();
    expect(isOpen()).toBe(false);
    press("#a");
    names.a!.moved(true);
    expect(isOpen()).toBe(false);
  });
});

function opened() {
  const table = setup();
  table.press("#a");
  table.run();
  return table;
}

describe("the window", () => {
  it("takes the focus itself, and gives it back when Escape closes it", () => {
    const { el, isOpen } = opened();
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    expect(document.activeElement).toBe(el);
    key("Escape");
    document.removeEventListener("keydown", outer);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(get("#a"));
    // A dialog around the table stays open.
    expect(outer).not.toHaveBeenCalled();
  });

  it("closes by a press outside, and leaves the focus where the user pressed", () => {
    const { isOpen } = opened();
    get("#x").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    get("#a").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(isOpen()).toBe(true);
    get("#beside").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(isOpen()).toBe(false);
    expect(document.activeElement).not.toBe(get("#a"));
  });

  it("Tab beyond its end closes it and goes on from the name; Shift+Tab goes to the name", () => {
    const { isOpen, press, run } = opened();
    expect(key("Tab").defaultPrevented).toBe(false);
    expect(isOpen()).toBe(true);
    get("dialog a").focus();
    expect(key("Tab").defaultPrevented).toBe(false);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(get("#a"));
    stop!();
    press("#a");
    run();
    expect(key("Tab", { shiftKey: true }).defaultPrevented).toBe(true);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(get("#a"));
  });

  it.each(["body", "#box"])("gives the focus to the name from %s around it, as in Safari", (of) => {
    const { isOpen } = opened();
    get("dialog").blur();
    get("#box").tabIndex = 0;
    if (of !== "body") get(of).focus();
    expect(document.activeElement).toBe(get(of));
    key("Escape");
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(get("#a"));
  });

  it("closes when Tab goes out before its end, as in Safari", () => {
    const { isOpen } = opened();
    key("Tab");
    get("#x").focus();
    vi.runAllTimers();
    expect(isOpen()).toBe(true);
    get("dialog").focus();
    key("Tab");
    get("#beside").focus();
    vi.runAllTimers();
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(get("#beside"));
  });

  it("stands below the name, and above it where there is no room", () => {
    const { el } = opened();
    expect([el.style.left, el.style.top]).toEqual(["86px", "76px"]);
    at(get("#a"), 890, 560, 120, 20);
    window.dispatchEvent(new Event("scroll"));
    expect([el.style.left, el.style.top]).toEqual(["692px", "354px"]);
  });

  it("closes when the name leaves the box of the table", () => {
    const { isOpen } = opened();
    at(get("#a"), 100, 590, 120, 20);
    get("#box").dispatchEvent(new Event("scroll"));
    expect(isOpen()).toBe(true);
    at(get("#a"), 100, 610, 120, 20);
    get("#box").dispatchEvent(new Event("scroll"));
    expect(isOpen()).toBe(false);
  });

  it("covers the page on a phone: a tap beside it only closes it", () => {
    isPhone = true;
    const { el, isOpen } = opened();
    expect(el.open).toBe(true);
    expect(el.style.top).toBe("");
    at(el, 0, 300, 400, 400);
    const tap = (clientY: number) =>
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 50, clientY, detail: 1 }));
    tap(350);
    expect(isOpen()).toBe(true);
    tap(100);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(get("#a"));
  });

  it("hears nothing more once it is stopped", () => {
    const { isOpen } = opened();
    stop!();
    get("#beside").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(isOpen()).toBe(true);
  });
});
