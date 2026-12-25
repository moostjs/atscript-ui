import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref, shallowRef } from "vue";
import { createWindowScrollbar } from "./window-scrollbar";
import { placed, sized, stubFrames, stubResizeObserver } from "../__tests__/dom-helpers";

let frames: ReturnType<typeof stubFrames>;
let sizes: ReturnType<typeof stubResizeObserver>;
beforeEach(() => {
  frames = stubFrames();
  sizes = stubResizeObserver();
});
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const topIndex = ref(0);
  const total = ref(200);
  const track = placed(sized(document.createElement("div"), { offsetHeight: 200 }), 0, 200);
  const bar = createWindowScrollbar({
    topIndex: () => topIndex.value,
    viewportRowCount: () => 20,
    totalCount: () => total.value,
    track: shallowRef(track),
    thumbMinHeight: () => 40,
    onTopIndexChange: (index) => (topIndex.value = index),
  });
  return { topIndex, total, track, bar };
}

function pointer(clientY: number) {
  const target = { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() };
  return {
    clientY,
    pointerId: 1,
    currentTarget: target,
    preventDefault() {},
  } as unknown as PointerEvent;
}

describe("createWindowScrollbar", () => {
  it("shows only when there is something to scroll", () => {
    const { bar, total } = setup();
    expect(bar.visible.value).toBe(true);
    total.value = 20;
    expect(bar.visible.value).toBe(false);
  });

  it("places the thumb from the track's height, which it follows while started", () => {
    const { bar, topIndex, track } = setup();
    topIndex.value = 180;
    expect(bar.thumbY.value).toBe(0);
    const stop = bar.start();
    expect([bar.thumbHeight.value, bar.thumbY.value]).toEqual([40, 160]);
    sizes.resize(track, 1000);
    expect([bar.thumbHeight.value, bar.thumbY.value]).toEqual([100, 900]);
    stop();
    expect(sizes.observed.size).toBe(0);
    bar.start();
    expect(sizes.observed.size).toBe(1);
    expect(bar.thumbY.value).toBe(160);
  });

  it("drags the thumb, one move per frame", () => {
    const { bar, topIndex } = setup();
    bar.start();
    bar.onThumbPointerMove(pointer(80));
    bar.onThumbPointerDown(pointer(10));
    bar.onThumbPointerMove(pointer(50));
    bar.onThumbPointerMove(pointer(90));
    expect(topIndex.value).toBe(0);
    frames.frame();
    expect(topIndex.value).toBe(90);
    bar.onThumbPointerMove(pointer(5000));
    frames.frame();
    expect(topIndex.value).toBe(180);
    bar.onThumbPointerEnd(pointer(5000));
    bar.onThumbPointerMove(pointer(0));
    expect(frames.waiting.size).toBe(0);
  });

  it("a pointer the browser has taken back ends the drag too", () => {
    const { bar } = setup();
    bar.start();
    bar.onThumbPointerDown(pointer(10));
    const end = pointer(10);
    (end.currentTarget as HTMLElement).releasePointerCapture = () => {
      throw new DOMException("no active pointer", "NotFoundError");
    };
    expect(() => bar.onThumbPointerEnd(end)).toThrow();
    expect(bar.dragging.value).toBe(false);
    bar.onThumbPointerMove(pointer(90));
    expect(frames.waiting.size).toBe(0);
  });

  it("a click on the track moves one viewport towards it", () => {
    const { bar, topIndex, track } = setup();
    bar.start();
    const click = (clientY: number, target: Element) =>
      bar.onTrackClick({ clientY, target } as unknown as MouseEvent);
    click(190, track);
    expect(topIndex.value).toBe(20);
    // One on the thumb comes after each drag.
    click(190, track.appendChild(document.createElement("i")));
    expect(topIndex.value).toBe(20);
    click(0, track);
    expect(topIndex.value).toBe(0);
  });

  it("a stop in a drag ends it", () => {
    const { bar, topIndex } = setup();
    const stop = bar.start();
    bar.onThumbPointerDown(pointer(0));
    bar.onThumbPointerMove(pointer(50));
    stop();
    frames.frame();
    expect(topIndex.value).toBe(0);
    expect(bar.dragging.value).toBe(false);
  });
});
