import { describe, expect, it } from "vitest";
import { planVirtualRows } from "./virtual-rows";

const items = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    index: from + i,
    start: (from + i) * 10,
    end: (from + i + 1) * 10,
  }));
const opts = (count: number) => ({ count, overscan: 5, rowHeight: 10, totalSize: count * 10 });

describe("planVirtualRows", () => {
  it("puts the height of the other rows above and below", () => {
    expect(planVirtualRows(items(20, 22), opts(100))).toEqual({
      indexes: [20, 21, 22],
      paddingTop: 200,
      paddingBottom: 770,
    });
  });

  it("has no spacer when every row is rendered, or none yet", () => {
    const all = planVirtualRows(items(0, 4), opts(5));
    expect([all.paddingTop, all.paddingBottom]).toEqual([0, 0]);
    expect(planVirtualRows([], opts(5))).toEqual({ indexes: [], paddingTop: 0, paddingBottom: 0 });
  });

  it("renders the last rows a virtualizer left out", () => {
    expect(planVirtualRows(items(0, 7), opts(10))).toEqual({
      indexes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      paddingTop: 0,
      paddingBottom: 0,
    });
  });

  it("does not take a larger gap for that", () => {
    const plan = planVirtualRows(items(0, 7), { ...opts(10), totalSize: 1000 });
    expect(plan.indexes).toHaveLength(8);
    expect(plan.paddingBottom).toBe(920);
    expect(planVirtualRows(items(0, 7), opts(20)).indexes).toHaveLength(8);
  });
});
