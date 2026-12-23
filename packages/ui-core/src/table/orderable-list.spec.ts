import { describe, expect, it } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import { createOrderableList } from "./orderable-list";
import { placed } from "../__tests__/dom-helpers";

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
