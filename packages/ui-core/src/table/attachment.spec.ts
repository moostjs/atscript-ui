import { afterEach, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createElementHeight } from "./attachment";

afterEach(() => vi.unstubAllGlobals());

it("createElementHeight follows the size of the element while started", async () => {
  let resize = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: (entries: unknown[]) => void) {
        resize = () => callback([{ contentRect: {} }]);
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const node = document.createElement("div");
  const size = { height: 40 };
  Object.defineProperty(node, "offsetHeight", { get: () => size.height });
  const el = shallowRef<HTMLElement | null>(node);
  const measured = createElementHeight(el);
  const { height } = measured;
  expect(height.value).toBe(0);
  let stop = measured.start();
  await nextTick();
  expect(height.value).toBe(40);
  size.height = 60;
  resize();
  expect(height.value).toBe(60);
  stop();
  expect(height.value).toBe(0);
  expect(disconnect).toHaveBeenCalledTimes(1);
  stop = measured.start();
  await nextTick();
  expect(height.value).toBe(60);
  el.value = null;
  await nextTick();
  expect(height.value).toBe(0);
  stop();
});
