import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createChipRow } from "./chip-row";
import { sized, stubResizeObserver } from "../__tests__/dom-helpers";

let sizes: ReturnType<typeof stubResizeObserver>;
beforeEach(() => {
  sizes = stubResizeObserver();
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** A row of `width` px; each chip takes 30, "+N more" 20, the gap 10. */
function setup(count: number, width: number) {
  const texts = shallowRef(Array.from({ length: count }, (_, i) => `row ${i}`));
  const row = sized(document.createElement("div"), { clientWidth: width });
  const measure = document.createElement("div");
  measure.style.columnGap = "10px";
  // Without a document there is no computed style.
  document.body.append(measure);
  const chips = createChipRow({
    texts: () => texts.value,
    row: shallowRef(row),
    measure: shallowRef(measure),
  });
  for (let i = 0; i < chips.measured.value.length; i++) {
    measure.append(sized(document.createElement("span"), { offsetWidth: 30 }));
  }
  measure.append(sized(document.createElement("span"), { offsetWidth: 20 }));
  return { texts, row, chips };
}

describe("createChipRow", () => {
  it.each([
    [3, 110, 3, 0],
    [4, 110, 2, 2],
    [4, 20, 0, 4],
    [1, 5, 1, 0],
  ])("%i chips in %i px: %i fit, %i do not", (count, width, visible, hidden) => {
    const { chips } = setup(count, width);
    chips.start();
    expect(chips.visible.value).toHaveLength(visible);
    expect(chips.hiddenCount.value).toBe(hidden);
  });

  it("measures 50 at most and counts them all", () => {
    const { chips } = setup(1000, 110);
    chips.start();
    expect(chips.measured.value).toHaveLength(50);
    expect(chips.hiddenCount.value).toBe(998);
  });

  it("follows the row's width and the texts while started", async () => {
    const { texts, row, chips } = setup(4, 110);
    const stop = chips.start();
    sized(row, { clientWidth: 1000 });
    sizes.resize(row);
    expect(chips.hiddenCount.value).toBe(0);
    texts.value = ["only"];
    await nextTick();
    expect(chips.visible.value).toEqual(["only"]);
    stop();
    expect(sizes.observed.size).toBe(0);
    chips.start();
    expect(sizes.observed.size).toBe(1);
  });
});
