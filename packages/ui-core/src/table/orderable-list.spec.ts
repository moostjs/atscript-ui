import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import { createOrderableList } from "./orderable-list";
import { placed, sized, stubFrames } from "../__tests__/dom-helpers";

interface Item {
  id: string;
  name: string;
}
const item = (id: string, name = id): Item => ({ id, name });

function setup(chosen: string[], ids = ["d", "b", "a", "c"], disabled?: string[]) {
  const items = shallowRef(ids.map((id) => item(id)));
  const model = ref(chosen);
  const list = createOrderableList<Item>({
    items: () => items.value,
    valueOf: (i) => i.id,
    labelOf: (i) => i.name,
    model,
    disabled: () => disabled,
  });
  const order = () => list.shown.value.map((i) => i.value).join("");
  return { items, model, list, order };
}

function over(index: number, clientY: number) {
  const target = placed(document.createElement("div"), 0, 20);
  return [index, { target, clientY } as unknown as DragEvent] as const;
}

describe("createOrderableList", () => {
  it("is empty before its start, then lists the chosen first and the rest by name", () => {
    const { list, order, model } = setup(["c", "gone", "b"]);
    expect(order()).toBe("");
    list.start();
    expect(order()).toBe("cbad");
    expect(list.selected.value).toEqual(["c", "b"]);
    expect(model.value).toEqual(["c", "gone", "b"]);
  });

  it("selecting moves nothing and writes the model in the order of the list", () => {
    const { list, order, model } = setup(["c"]);
    list.start();
    list.selected.value = ["d", "c", "a"];
    list.commit();
    expect(order()).toBe("cabd");
    expect(model.value).toEqual(["c", "a", "d"]);
  });

  it("moves an item by buttons, past the next one that is shown", () => {
    const { list, order, model } = setup(["a", "b", "c", "d"]);
    list.start();
    list.moveTo(3, 0);
    expect(order()).toBe("dabc");
    list.moveTo(0, 4);
    expect(order()).toBe("abcd");
    list.moveBy(0, -1);
    expect(order()).toBe("abcd");
    list.moveBy(0, 1);
    expect(model.value).toEqual(["b", "a", "c", "d"]);

    const found = setup(["ax", "b", "cx"], ["ax", "b", "cx"]);
    found.list.start();
    found.list.search.value = "X";
    expect(found.order()).toBe("axcx");
    found.list.moveBy(0, 1);
    expect(found.model.value).toEqual(["b", "cx", "ax"]);
  });

  it("drops a dragged item before or after the one under the pointer", () => {
    const { list, order } = setup(["a", "b", "c", "d"]);
    list.start();
    const drag = (from: number, ...to: Parameters<typeof over>) => {
      list.onDragStart(from, {} as DragEvent);
      list.onDragOver(...over(...to));
      list.onDrop();
      return order();
    };
    expect(drag(0, 2, 5)).toBe("bacd");
    expect(drag(0, 3, 15)).toBe("acdb");
    expect(drag(3, 0, 5)).toBe("bacd");
    expect([list.dragIndex.value, list.dropIndex.value]).toEqual([-1, -1]);
    list.onDragStart(0, {} as DragEvent);
    list.onDragEnd();
    expect(list.dragIndex.value).toBe(-1);
  });

  it("moves nothing when something from outside the list is dropped", () => {
    const { list, order, model } = setup(["a", "b", "c", "d"]);
    list.start();
    list.onDragOver(...over(1, 5));
    list.onDrop();
    expect(order()).toBe("abcd");
    expect(model.value).toEqual(["a", "b", "c", "d"]);
    expect(list.dropIndex.value).toBe(-1);
  });

  it("selects and deselects what is shown, but not what is locked", () => {
    const { list, model } = setup(["ax", "b"], ["ax", "b", "cx"], ["ax"]);
    list.start();
    list.search.value = "x";
    list.selectAll();
    expect(model.value).toEqual(["ax", "b", "cx"]);
    list.deselectAll();
    expect(model.value).toEqual(["ax", "b"]);
    expect([list.isDisabled("ax"), list.isDisabled("b")]).toEqual([true, false]);
  });

  it("follows its model when that is written from elsewhere", async () => {
    const { list, order, model } = setup(["c", "a"]);
    list.start();
    list.moveBy(1, 1);
    expect(order()).toBe("cbad");
    model.value = [];
    await nextTick();
    // Deselected where they are,
    expect([order(), list.selected.value]).toEqual(["cbad", []]);
    list.selected.value = ["b"];
    list.commit();
    await nextTick();
    // and not written back.
    expect(model.value).toEqual(["b"]);
    expect(order()).toBe("cbad");
    model.value = ["a", "b", "gone"];
    await nextTick();
    expect([order(), list.selected.value]).toEqual(["abcd", ["a", "b"]]);
  });

  it("takes new items while started; a stop and start keeps the order", async () => {
    const { items, list, order } = setup(["a"], ["a", "b", "c"]);
    const stop = list.start();
    list.moveTo(2, 0);
    stop();
    items.value = [...items.value];
    await nextTick();
    expect(order()).toBe("cab");
    list.start()();
    expect(order()).toBe("abc");
    list.moveTo(2, 0);
    list.start();
    expect(order()).toBe("cab");
    items.value = [item("a"), item("z")];
    await nextTick();
    expect(order()).toBe("az");
  });
});

describe("createOrderableList, dragged by the grip", () => {
  const ROW = 20;
  afterEach(() => {
    window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  /** The list on the page, `height` px of it in view, its rows as `shown` has them. */
  function onPage(height = 200, ...options: Parameters<typeof setup>) {
    const made = setup(...options);
    const stop = made.list.start();
    const box = placed(document.createElement("div"), 0, height);
    box.setAttribute("role", "listbox");
    document.body.append(box);
    const rows = made.list.shown.value.map((_, at) => {
      const row = document.createElement("div");
      row.setAttribute("role", "option");
      row.append(document.createElement("span"));
      row.getBoundingClientRect = () => new DOMRect(0, at * ROW - box.scrollTop, 100, ROW);
      box.append(row);
      return row;
    });
    const send = (
      type: string,
      y: number,
      init: PointerEventInit = {},
      on: EventTarget = window,
    ) => {
      const event = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        isPrimary: true,
        clientX: 5,
        clientY: y,
        ...init,
      });
      on.dispatchEvent(event);
      return event;
    };
    /** Presses the grip of the row at `at`, `index` in the whole list. */
    const down = (at: number, init?: PointerEventInit, index = at) => {
      const grip = rows[at]!.firstElementChild!;
      grip.addEventListener("pointerdown", (e) => made.list.onGripDown(index, e as PointerEvent), {
        once: true,
      });
      return send("pointerdown", at * ROW + 10, init, grip);
    };
    const drag = () => [made.list.dragIndex.value, made.list.dropIndex.value];
    return { ...made, stop, box, send, down, drag };
  }
  const ALL = ["a", "b", "c", "d"];

  it("starts after a small distance and drops where the pointer is let go", () => {
    const { down, send, drag, order, model } = onPage(200, ALL);
    expect(down(0).defaultPrevented).toBe(true);
    send("pointermove", 12);
    expect(drag()).toEqual([-1, -1]);
    send("pointermove", 45);
    expect(drag()).toEqual([0, 2]);
    send("pointermove", 55);
    expect(drag()).toEqual([0, 3]);
    send("pointerup", 75);
    expect(drag()).toEqual([-1, -1]);
    expect(order()).toBe("bcda");
    expect(model.value).toEqual(["b", "c", "d", "a"]);
    down(3);
    send("pointermove", 25);
    send("pointerup", 5);
    expect(order()).toBe("abcd");
  });

  it("a press without a move changes nothing", () => {
    const { down, send, model } = onPage(200, ALL);
    const before = model.value;
    down(1);
    send("pointermove", 31);
    send("pointerup", 31);
    expect(model.value).toBe(before);
  });

  it("another button, another finger and a locked item start nothing", () => {
    const { down, send, drag } = onPage(200, ALL, ALL, ["d"]);
    for (const [at, init] of [
      [0, { button: 2 }],
      [0, { isPrimary: false }],
      [3, {}],
    ] as const) {
      expect(down(at, init).defaultPrevented).toBe(false);
      send("pointermove", 45);
      expect(drag()).toEqual([-1, -1]);
    }
  });

  it("drops nothing on a locked item and outside of the list", () => {
    const { down, send, drag, order } = onPage(200, ALL, ALL, ["d"]);
    down(0);
    send("pointermove", 45);
    send("pointermove", 65);
    expect(drag()).toEqual([0, -1]);
    send("pointerup", 65);
    expect(order()).toBe("abcd");
    for (const [clientX, y] of [
      [5, -10],
      [5, 210],
      [150, 45],
      // Below the last item.
      [5, 100],
    ] as const) {
      down(0);
      send("pointermove", 45);
      send("pointermove", y, { clientX });
      expect(drag()).toEqual([0, -1]);
      send("pointerup", y, { clientX });
      expect(drag()).toEqual([-1, -1]);
    }
    expect(order()).toBe("abcd");
  });

  it("while a search shows a part, goes past the items it hides", () => {
    const made = onPage(200, ["ax", "b", "cx", "d"], ["ax", "b", "cx", "d"]);
    made.list.search.value = "x";
    made.down(0);
    made.send("pointermove", 35);
    made.send("pointerup", 35);
    expect(made.model.value).toEqual(["b", "cx", "ax", "d"]);
  });

  it("Escape, pointercancel, a second finger and the stop end it without a change", () => {
    const made = onPage(200, ALL);
    const { down, send, drag, order } = made;
    const heard = vi.fn();
    document.addEventListener("keydown", heard);
    const escape = () => {
      const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    };
    for (const cancel of [
      escape,
      () => send("pointercancel", 45),
      () => send("pointerdown", 5, { pointerId: 2, isPrimary: false }),
      made.stop,
    ]) {
      down(0);
      send("pointermove", 45);
      // Of another pointer.
      send("pointerup", 45, { pointerId: 3 });
      send("pointercancel", 45, { pointerId: 3 });
      expect(drag()).toEqual([0, 2]);
      cancel();
      expect(drag()).toEqual([-1, -1]);
      send("pointermove", 65);
      send("pointerup", 65);
      expect(drag()).toEqual([-1, -1]);
    }
    expect(order()).toBe("abcd");
    expect(heard).not.toHaveBeenCalled();
    document.removeEventListener("keydown", heard);
  });

  it("the click of the release reaches nothing, the next one does", async () => {
    const { down, send, box } = onPage(200, ALL);
    const clicked = vi.fn();
    box.addEventListener("click", clicked);
    const click = () => box.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    down(0);
    send("pointermove", 45);
    send("pointerup", 45);
    click();
    expect(clicked).not.toHaveBeenCalled();
    await new Promise((done) => setTimeout(done));
    click();
    expect(clicked).toHaveBeenCalledOnce();
  });

  // WHY: on a busy page the next press can come before the timer that ends the first one.
  it.each(["a drop", "Escape"])("after %s the next press has its click at once", (end) => {
    const { down, send, box } = onPage(200, ALL);
    const clicked = vi.fn();
    box.addEventListener("click", clicked);
    const click = () => box.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    down(0);
    send("pointermove", 45);
    if (end === "Escape") window.dispatchEvent(new KeyboardEvent("keydown", { key: end }));
    // A second finger is no new press.
    send("pointerdown", 45, { pointerId: 2, isPrimary: false });
    send("pointerup", 45);
    click();
    expect(clicked).not.toHaveBeenCalled();
    down(1);
    send("pointerup", 30);
    click();
    expect(clicked).toHaveBeenCalledOnce();
  });

  it("the menu of a long press stays away while the grip is held", () => {
    const { down, send, box } = onPage(200, ALL);
    const menu = () => {
      const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      box.dispatchEvent(event);
      return event.defaultPrevented;
    };
    down(0);
    expect(menu()).toBe(true);
    send("pointerup", 10);
    expect(menu()).toBe(false);
  });

  it("scrolls near an edge, towards which the pointer went, and drops at what came there", () => {
    const { waiting } = stubFrames();
    let now = 0;
    const frames = (count: number) => {
      for (let i = 0; i < count; i++) {
        const due = [...waiting.values()];
        waiting.clear();
        for (const run of due) run((now += 16));
      }
    };
    const many = [..."abcdefghij"];
    const { box, down, send, drag, order } = onPage(100, many, many);
    sized(box, { scrollHeight: 200, clientHeight: 100 });

    // Taken from the lowest row in view upwards: nothing scrolls.
    down(4);
    send("pointermove", 82);
    frames(5);
    expect(box.scrollTop).toBe(0);
    send("pointercancel", 82);

    down(0);
    send("pointermove", 50);
    expect(waiting.size).toBe(0);
    send("pointermove", 90);
    frames(3);
    const slow = box.scrollTop;
    expect(slow).toBeGreaterThan(0);
    send("pointermove", 99);
    frames(3);
    expect(box.scrollTop - slow).toBeGreaterThan(slow);
    box.scrollTop = 100;
    box.dispatchEvent(new Event("scroll"));
    expect(drag()).toEqual([0, 10]);
    send("pointerup", 99);
    expect(order()).toBe("bcdefghija");
    expect(waiting.size).toBe(0);
  });
});
