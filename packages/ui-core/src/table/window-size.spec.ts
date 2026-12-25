import { describe, expect, it } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import { createWindowSize, type WindowRowLimits } from "./window-size";
import { startTableState } from "../__tests__/table-helpers";

const metrics = { fits: 12, rowHeightPx: 30, chromePx: 40, messagePx: 0 };

function setup(limits: WindowRowLimits = {}) {
  const { state } = startTableState({ blockQuery: true });
  state.totalCount.value = 100;
  const container = document.createElement("div");
  const extraHeight = ref(0);
  const size = createWindowSize(state, {
    container: shallowRef(container),
    limits: () => limits,
    extraHeight,
  });
  return { state, container, extraHeight, size };
}

describe("createWindowSize", () => {
  it("takes the rows that fit, and sets no height without a limit", () => {
    const { state, container, size } = setup();
    size.onMetrics(metrics);
    expect(state.viewportRowCount.value).toBe(12);
    expect([container.style.minHeight, container.style.maxHeight]).toEqual(["", ""]);
  });

  it.each([
    [{ minRows: 15 }, 15, "490px", ""],
    [{ maxRows: 5 }, 5, "", "190px"],
    [{ rows: 8, minRows: 1, maxRows: 2 }, 8, "280px", "280px"],
  ])("limits them: %o", (limits, rows, min, height) => {
    const { state, container, size } = setup(limits);
    size.onMetrics(metrics);
    expect(state.viewportRowCount.value).toBe(rows);
    const { minHeight, maxHeight, flexBasis } = container.style;
    expect([minHeight, container.style.height, flexBasis]).toEqual([min, height, height]);
    // Never taller than a box with a height.
    expect(maxHeight).toBe(height && `min(${height}, 100%)`);
  });

  it("`maxRows` is a maximum: with fewer rows it is as high as they are", () => {
    const { state, container, size } = setup({ maxRows: 5 });
    const heightWith = (count: number) => {
      state.totalCount.value = count;
      size.onMetrics(metrics);
      return container.style.height;
    };
    expect([3, 4, 50].map(heightWith)).toEqual(["130px", "160px", "190px"]);
    heightWith(3);
    expect(container.style.maxHeight).toBe("min(130px, 100%)");
  });

  it.each<[WindowRowLimits, string]>([
    [{ minRows: 2, maxRows: 5 }, "100px"],
    [{ rows: 4 }, "160px"],
  ])("%o with one row keeps the rows asked for", (limits, height) => {
    const { state, container, size } = setup(limits);
    state.totalCount.value = 1;
    size.onMetrics(metrics);
    expect(container.style.height).toBe(height);
  });

  it("without rows it is as high as the message in their place, up to the maximum", () => {
    const { state, container, size } = setup({ maxRows: 5 });
    state.totalCount.value = 0;
    size.onMetrics({ ...metrics, messagePx: 100 });
    expect(container.style.height).toBe("140px");
    size.onMetrics({ ...metrics, messagePx: 900 });
    expect(container.style.height).toBe("190px");
  });

  // WHY: a table that shrinks for the wait and grows with the answer moves the page twice.
  it("has the height of all rows until the first answer, then that of the last one", () => {
    const { state, container, size } = setup({ maxRows: 5 });
    const heightNow = () => {
      size.onMetrics(metrics);
      return container.style.height;
    };
    state.totalCount.value = 0;
    state.querying.value = true;
    expect(heightNow()).toBe("190px");
    state.totalCount.value = 2;
    state.querying.value = false;
    expect(heightNow()).toBe("100px");
    state.totalCount.value = 0;
    state.querying.value = true;
    expect(heightNow()).toBe("100px");
  });

  it("moves the window back into the data when more rows fit", () => {
    const { state, size } = setup();
    state.topIndex.value = 95;
    size.onMetrics(metrics);
    expect(state.topIndex.value).toBe(88);
  });

  it("follows the height of what is above the table, while started", async () => {
    const { container, extraHeight, size } = setup({ rows: 10 });
    size.onMetrics(metrics);
    const stop = size.start();
    extraHeight.value = 50;
    await nextTick();
    expect(container.style.minHeight).toBe("390px");
    stop();
    extraHeight.value = 0;
    await nextTick();
    expect(container.style.minHeight).toBe("390px");
    size.start();
    expect(container.style.minHeight).toBe("340px");
  });
});
