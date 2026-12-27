import { describe, expect, it } from "vitest";
import { chartScale } from "./chart-scale";
import {
  chartLine,
  chartSlices,
  chartTrend,
  partText,
  sumOfValues,
  type ChartShapePoint,
} from "./chart-shapes";

/** Points as a chart gives them, on the axis of columns. */
function pointsOf(sizes: (number | null)[], over: Partial<ChartShapePoint> = {}) {
  const scale = chartScale(sizes);
  return sizes.map((size, i) => ({ key: `${i}`, size, ...scale.barOf(size), ...over }));
}
const numbersIn = (path: string) => (path.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);

/** The same numbers for the same start. */
function createRandom(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

describe("a line", () => {
  it("goes from value to value, y from the top", () => {
    expect(chartLine(pointsOf([0, 50, 100, -100]))).toEqual({
      path: "M12.5 50L37.5 25L62.5 0L87.5 100",
      pieces: [
        [
          { key: "0", x: 12.5, y: 50 },
          { key: "1", x: 37.5, y: 25 },
          { key: "2", x: 62.5, y: 0 },
          { key: "3", x: 87.5, y: 100 },
        ],
      ],
      dots: expect.objectContaining({ length: 4 }),
      hasAllDots: true,
    });
  });

  it("stops at a gap; a point between two gaps is a dot", () => {
    const { path, pieces, dots } = chartLine(pointsOf([1, 2, null, 3, null, 4, 5]));
    expect(pieces.map((piece) => piece.map(({ key }) => key))).toEqual([
      ["0", "1"],
      ["3"],
      ["5", "6"],
    ]);
    expect(path.split("M")).toHaveLength(3);
    expect(dots.filter((dot) => dot.isSingle).map((dot) => dot.key)).toEqual(["3"]);
  });

  it("does not lead to the rows without a period", () => {
    const [a, b, c] = pointsOf([1, 2, 3]);
    for (const kind of ["isEmptyGroup", "isNoPeriod"] as const) {
      expect(chartLine([a!, b!, { ...c!, [kind]: true }]).pieces).toHaveLength(2);
    }
    const { pieces, dots } = chartLine([a!, b!, { ...c!, isEmptyGroup: true }]);
    expect(pieces.map((piece) => piece.length)).toEqual([2, 1]);
    expect(dots.map((dot) => dot.isSingle)).toEqual([false, false, true]);
  });

  it("of nothing, and dots for up to 24 points", () => {
    expect(chartLine([])).toEqual({ path: "", pieces: [], dots: [], hasAllDots: true });
    expect(chartLine(pointsOf([null, null])).dots).toEqual([]);
    expect(chartLine(pointsOf(Array.from({ length: 25 }, () => 1))).hasAllDots).toBe(false);
  });
});

describe("a trend", () => {
  it("is the line of least squares, as calculated by hand", () => {
    const next = createRandom(11);
    for (let run = 0; run < 500; run++) {
      const sizes = Array.from({ length: 3 + (run % 20) }, () =>
        next() < 0.1 ? null : (next() - 0.3) * 1000,
      );
      const isLeftOut = ({ key }: { key: string }) => run % 3 === 0 && key === "2";
      const points = pointsOf(sizes);
      const counted = points.flatMap((p, x) =>
        p.size === null || isLeftOut(p) ? [] : [{ x, y: p.size }],
      );
      const trend = chartTrend(points, isLeftOut);
      if (counted.length < 3) {
        expect(trend).toBeUndefined();
        continue;
      }
      const n = counted.length;
      const sum = (of: (one: { x: number; y: number }) => number) =>
        counted.reduce((all, one) => all + of(one), 0);
      const perStep =
        (n * sum(({ x, y }) => x * y) - sum(({ x }) => x) * sum(({ y }) => y)) /
        (n * sum(({ x }) => x * x) - sum(({ x }) => x) ** 2);
      const start = (sum(({ y }) => y) - perStep * sum(({ x }) => x)) / n;
      expect(trend!.perStep).toBeCloseTo(perStep, 6);
      // Both ends are on that line, wherever it is cut.
      const { placeOf } = chartScale(sizes);
      for (const end of [trend!.from, trend!.to]) {
        const step = (end.x / 100) * points.length - 0.5;
        expect(100 - end.y).toBeCloseTo(placeOf(start + perStep * step), 1);
        expect(end.y >= 0 && end.y <= 100 && end.x >= 0 && end.x <= 100).toBe(true);
      }
    }
  });

  it("is cut where it leaves the drawing", () => {
    const { from, to } = chartTrend(pointsOf([0, 0, 0, 0, 10]))!;
    // It begins below zero.
    expect(from.y).toBe(100);
    expect(from.x).toBeGreaterThan(10);
    expect(to.x).toBe(90);
  });

  it("of equal values is level from end to end, also at an edge", () => {
    for (const size of [10, 0.1, 33.33, 1e15, -5]) {
      const y = size < 0 ? 100 : 0;
      for (let count = 4; count <= 60; count++) {
        const points = Array.from({ length: count }, (_, i) => ({
          key: `${i}`,
          size,
          start: 0,
          share: 100,
        }));
        const { from, to, perStep } = chartTrend(points, ({ key }) => key === "1")!;
        expect(perStep / size).toBeCloseTo(0, 12);
        expect([from, to]).toEqual([
          { x: expect.closeTo(50 / count, 3), y },
          { x: expect.closeTo(100 - 50 / count, 3), y },
        ]);
      }
    }
  });

  it("needs three values that count; the rows without a period are none", () => {
    expect(chartTrend(pointsOf([1, 2]))).toBeUndefined();
    expect(chartTrend(pointsOf([1, 2, null]))).toBeUndefined();
    expect(chartTrend(pointsOf([1, 2, 3]), ({ key }) => key === "2")).toBeUndefined();
    const [a, b, c, d] = pointsOf([1, 2, 3, 900]);
    for (const kind of ["isEmptyGroup", "isNoPeriod"] as const) {
      const points = [a!, b!, c!, { ...d!, [kind]: true }];
      expect(chartTrend(points)!.perStep).toBeCloseTo(1, 10);
      expect(chartTrend(points)!.to.x).toBe(62.5);
    }
  });

  it.each([
    [[0, 0, 0], 0],
    [[5, 5, 5], 0],
    [[1e300, 2e300, 3e300], 1e300],
    [[1e-12, 2e-12, 3e-12], 1e-12],
    [[-1, -2, -3], -1],
  ])("of %o", (sizes, perStep) => {
    const { from, to, perStep: change } = chartTrend(pointsOf(sizes))!;
    expect(perStep === 0 ? change : change / perStep).toBeCloseTo(perStep === 0 ? 0 : 1, 9);
    for (const number of [from.x, from.y, to.x, to.y]) expect(Number.isFinite(number)).toBe(true);
  });
});

describe("slices", () => {
  const partsOf = (...parts: (number | null)[]) => parts.map((part, i) => ({ key: `${i}`, part }));

  it("a quarter from the top, clockwise", () => {
    const [first, second] = chartSlices(partsOf(25, 75));
    expect(first).toEqual({ key: "0", from: 0, to: 90, path: "M50 0A50 50 0 0 1 100 50L50 50Z" });
    // More than half: two arcs.
    expect(second!.path).toBe("M100 50A50 50 0 0 1 14.6447 85.3553A50 50 0 0 1 50 0L50 50Z");
    expect(chartSlices(partsOf(25, 75), 0.6)[0]!.path).toBe(
      "M50 0A50 50 0 0 1 100 50L80 50A30 30 0 0 0 50 20Z",
    );
  });

  it("have a gap of the same width from the edge to the middle", () => {
    // Four quarters: the edges run half the gap beside the lines through the centre.
    const [pie] = chartSlices(partsOf(25, 25, 25, 25), 0, 2);
    expect(pie!.path).toBe("M51 0.01A50 50 0 0 1 99.99 49L51 49Z");
    const [ring] = chartSlices(partsOf(25, 25, 25, 25), 0.6, 2);
    expect(ring!.path).toBe("M51 0.01A50 50 0 0 1 99.99 49L79.9833 49A30 30 0 0 0 51 20.0167Z");
    // The angles say what they are without it.
    expect([ring!.from, ring!.to]).toEqual([0, 90]);
  });

  it("a slice narrower than the gap stays to be seen, and one alone has no gap", () => {
    const [large, tiny] = chartSlices(partsOf(99.9, 0.1), 0, 2);
    const [x1, , , , , , , x2] = numbersIn(tiny!.path);
    expect(x2! - x1!).toBeCloseTo((0.36 / 360) * 100 * Math.PI * 0.5, 2);
    // Its tip does not go far beyond the centre.
    const [x, y] = numbersIn(large!.path).slice(-2);
    expect(Math.hypot(x! - 50, y! - 50)).toBeLessThanOrEqual(2.001);
    for (const hole of [0, 0.6]) {
      expect(chartSlices(partsOf(100), hole, 2)).toEqual(chartSlices(partsOf(100), hole));
    }
  });

  it("one alone is a full circle, or a ring with a hole drawn the other way round", () => {
    const circle = "M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z";
    expect(chartSlices(partsOf(100))).toEqual([{ key: "0", from: 0, to: 360, path: circle }]);
    expect(chartSlices(partsOf(100), 0.5)[0]!.path).toBe(
      `${circle}M50 25A25 25 0 0 0 50 75A25 25 0 0 0 50 25Z`,
    );
  });

  it("nearly all is no empty arc", () => {
    const [large, tiny] = chartSlices(partsOf(99.9999999, 0.0000001), 0.6);
    // Its ends fall together in the numbers of the path, and the middle holds it open.
    expect(large!.path).toContain("50 100");
    expect(numbersIn(tiny!.path).every(Number.isFinite)).toBe(true);
  });

  it("close the circle one behind the other; nothing has none", () => {
    const next = createRandom(5);
    for (let run = 0; run < 500; run++) {
      const sizes = Array.from({ length: 1 + (run % 9) }, () => next() * 10 ** (next() * 12 - 6));
      const whole = sizes.reduce((a, b) => a + b, 0);
      const parts = partsOf(...sizes.map((size) => (size / whole) * 100));
      const slices = chartSlices(parts, run % 3 ? 0.6 : 0, run % 2);
      expect(slices[0]!.from).toBe(0);
      expect(slices.at(-1)!.to).toBe(360);
      for (const [i, slice] of slices.slice(1).entries()) expect(slice.from).toBe(slices[i]!.to);
      for (const { path } of slices) {
        expect(path).not.toMatch(/NaN|e-|Infinity/);
        for (const number of numbersIn(path)) expect(number >= 0 && number <= 100).toBe(true);
      }
    }
    expect(chartSlices(partsOf(0, null, 40, 60)).map((slice) => slice.key)).toEqual(["2", "3"]);
    expect(chartSlices(partsOf(0, null))).toEqual([]);
  });
});

it("the sum of exact texts is exact", () => {
  expect(sumOfValues(["0.10", "0.2", "12345678901234567890.05"])).toBe("12345678901234567890.35");
  expect(sumOfValues(["-0.05", "0.05"])).toBe("0.00");
  expect(sumOfValues(["7", "8"])).toBe("15");
  expect(sumOfValues([1, 2.5])).toBe(3.5);
  expect(sumOfValues([])).toBe(0);
});

it("the text of a part: little is not 0%, nearly all is not 100%", () => {
  const texts = [0, 0.004, 0.99, 1, 43.6, 99.4, 99.6, 99.99999999999, 100].map((part) =>
    partText(part, "en"),
  );
  expect(texts).toEqual(["0%", "<1%", "<1%", "1%", "44%", "99%", ">99%", "100%", "100%"]);
  expect(partText(44, "de").replace(/\s/g, " ")).toBe("44 %");
});
