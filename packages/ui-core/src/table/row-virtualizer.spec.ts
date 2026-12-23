import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import { countListeners, sized, stubResizeObserver } from "../__tests__/dom-helpers";
import { createRowVirtualizer } from "./row-virtualizer";

let sizes: ReturnType<typeof stubResizeObserver>;
beforeEach(() => {
  sizes = stubResizeObserver();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(rows = 1000) {
  const box = sized(document.createElement("div"), { offsetHeight: 200 });
  const count = ref(rows);
  const listeners = countListeners(box);
  const virtualizer = createRowVirtualizer({
    container: shallowRef(box),
    count: () => count.value,
    rowHeight: () => 20,
    overscan: () => 2,
  });
  const range = () => {
    const { indexes } = virtualizer.plan.value;
    return [indexes[0], indexes[indexes.length - 1]];
  };
  const scroll = (top: number) => {
    box.scrollTop = top;
    box.dispatchEvent(new Event("scroll"));
  };
  return { box, count, listeners, virtualizer, range, scroll };
}

it("renders the rows in the box and a few more, between spacers for the rest", () => {
  const { virtualizer, range, scroll } = setup();
  expect(virtualizer.plan.value.indexes).toEqual([]);
  const stop = virtualizer.start();
  expect(range()).toEqual([0, 12]);
  expect(virtualizer.plan.value).toMatchObject({ paddingTop: 0, paddingBottom: 987 * 20 });
  scroll(5000);
  expect(range()).toEqual([248, 262]);
  expect(virtualizer.plan.value).toMatchObject({ paddingTop: 248 * 20, paddingBottom: 737 * 20 });
  scroll(1000 * 20 - 200);
  expect(range()).toEqual([988, 999]);
  expect(virtualizer.plan.value.paddingBottom).toBe(0);
  stop();
});

it("plans nothing new for a scroll within a row", () => {
  const { virtualizer, scroll } = setup();
  virtualizer.start();
  scroll(100);
  const { plan } = virtualizer;
  const before = plan.value;
  scroll(110);
  expect(plan.value).toBe(before);
});

it("follows the number of rows and the size of the box", () => {
  const { box, count, virtualizer, range, scroll } = setup();
  virtualizer.start();
  scroll(5000);
  count.value = 5;
  expect(range()).toEqual([4, 4]);
  scroll(0);
  expect(range()).toEqual([0, 4]);
  count.value = 0;
  expect(virtualizer.plan.value.indexes).toEqual([]);
  count.value = 1000;
  sized(box, { offsetHeight: 400 });
  sizes.resize(box);
  expect(range()).toEqual([0, 22]);
});

it("lets go of the box when it stops, and starts again", async () => {
  const { box, listeners, virtualizer, range, scroll } = setup();
  virtualizer.start()();
  await nextTick();
  expect([listeners(), sizes.observed.size]).toEqual([0, 0]);
  scroll(5000);
  virtualizer.start();
  expect(range()).toEqual([248, 262]);
  expect(sizes.observed.has(box)).toBe(true);
});
