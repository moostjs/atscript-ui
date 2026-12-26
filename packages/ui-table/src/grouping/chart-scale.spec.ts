import { describe, expect, it } from "vitest";
import { chartNumber, chartScale, periodSeries, tickText } from "./chart-scale";

const ticksOf = (values: (number | null)[], isWhole = false) =>
  chartScale(values, { isWhole }).ticks;

describe("the axis", () => {
  it("has zero and round ticks", () => {
    expect(ticksOf([0, 12, 47])).toEqual([0, 10, 20, 30, 40, 50]);
    expect(ticksOf([3, 7])).toEqual([0, 2, 4, 6, 8]);
    expect(ticksOf([-3, 8])).toEqual([-5, 0, 5, 10]);
    expect(ticksOf([-40, -1])).toEqual([-40, -30, -20, -10, 0]);
    expect(ticksOf([0.31])).toEqual([0, 0.1, 0.2, 0.3, 0.4]);
  });

  it("has 3 to 6 of them for any numbers, the farthest value inside", () => {
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5000; i++) {
      const size = 10 ** (next() * 40 - 20);
      const values = Array.from({ length: 1 + (i % 4) }, () => (next() - (i % 3) / 2) * size);
      const { ticks, barOf, zero } = chartScale(values);
      const where = JSON.stringify([values, ticks]);
      expect(ticks.length, where).toBeGreaterThanOrEqual(3);
      expect(ticks.length, where).toBeLessThanOrEqual(6);
      expect(ticks, where).toContain(0);
      expect(ticks[0]!, where).toBeLessThanOrEqual(Math.min(0, ...values) * (1 - 1e-9));
      for (const value of values) {
        const { start, share } = barOf(value);
        expect(start >= 0 && start + share <= 100.001, where).toBe(true);
        expect(value < 0 ? start + share : start, where).toBeCloseTo(zero, 2);
      }
    }
  });

  it("has whole ticks for whole numbers", () => {
    expect(ticksOf([1], true)).toEqual([0, 1]);
    expect(ticksOf([2], true)).toEqual([0, 1, 2]);
    expect(ticksOf([9], true)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticksOf([12], true)).toEqual([0, 5, 10, 15]);
  });

  it("bars of negative values end at zero, tiny ones have a length, no value has none", () => {
    const { barOf, zero, placeOf } = chartScale([-50, 100, 0.001, null]);
    expect([zero, placeOf(100), placeOf(-50)]).toEqual([33.3333, 100, 0]);
    expect(barOf(-50)).toEqual({ start: 0, share: 33.3333 });
    expect(barOf(100)).toEqual({ start: 33.3333, share: 66.6667 });
    expect(barOf(0.001).share).toBeGreaterThan(0);
    expect(barOf(0)).toEqual({ start: 33.3333, share: 0 });
    expect(barOf(null)).toEqual({ start: 33.3333, share: 0 });
  });

  it("without rounding ends at the farthest values", () => {
    const { ticks, zero, barOf } = chartScale([-20, 60, 13], { isExact: true });
    expect([ticks, zero]).toEqual([[], 25]);
    expect([barOf(60), barOf(-20)]).toEqual([
      { start: 25, share: 75 },
      { start: 0, share: 25 },
    ]);
    expect(chartScale([7], { isExact: true }).barOf(7)).toEqual({ start: 0, share: 100 });
  });

  it("all values zero: one tick; no value: none", () => {
    const { ticks, zero, barOf } = chartScale([0, 0, null]);
    expect([ticks, zero, barOf(0)]).toEqual([[0], 0, { start: 0, share: 0 }]);
    expect(ticksOf([null])).toEqual([]);
    expect(ticksOf([])).toEqual([]);
  });
});

describe("a tick in short", () => {
  it("in the language, with the currency or the unit", () => {
    expect(tickText(1_250_000, { currency: "EUR" }, "en")).toBe("€1.25M");
    expect(tickText(-2500, { currency: "USD" }, "en")).toBe("-$2.5K");
    expect(tickText(1_200_000, { currency: "EUR" }, "de").replace(/\s/g, " ")).toBe("1,2 Mio. €");
    expect(tickText(2500, { unit: "kg" }, "en")).toBe("2.5K kg");
    expect(tickText(0, {}, "en")).toBe("0");
    expect(tickText(0.00025, {}, "en")).toBe("0.00025");
    expect(tickText(5e13, {}, "en")).toBe("50T");
  });

  it("a text that is no currency for Intl stands beside the number", () => {
    expect(tickText(2000, { currency: "points" }, "en")).toBe("points 2K");
  });
});

it("the number of a bar: an amount in the main unit, exact texts as near as a number can be", () => {
  expect(chartNumber("12345678901234567.89", {})).toBe(12345678901234568);
  expect(chartNumber(1999, { minorDigits: 2 })).toBe(19.99);
  expect(chartNumber("1999.5", { minorDigits: 2 })).toBe(19.995);
  expect(chartNumber(null, {})).toBeNull();
  expect(chartNumber("", {})).toBeNull();
  expect(chartNumber("n/a", {})).toBeNull();
  // The latest date is no number.
  expect(chartNumber(1767225600000, undefined)).toBeNull();
});

describe("the periods without a gap", () => {
  const berlin = { timeZone: "Europe/Berlin", weekStart: 1 };

  it("weeks over a new year, by the first day of the table", () => {
    expect(periodSeries("2025-12-22", "2026-01-05", "week", berlin, 60)).toEqual([
      "2025-12-22",
      "2025-12-29",
      "2026-01-05",
    ]);
    const sunday = { ...berlin, weekStart: 7 };
    expect(periodSeries("2025-12-28", "2026-01-04", "week", sunday, 60)).toEqual([
      "2025-12-28",
      "2026-01-04",
    ]);
  });

  it("the hour that the clock leaves out in Berlin is none", () => {
    expect(periodSeries("2026-03-29T01:00", "2026-03-29T04:00", "hour", berlin, 60)).toEqual([
      "2026-03-29T01:00",
      "2026-03-29T03:00",
      "2026-03-29T04:00",
    ]);
    expect(periodSeries("2026-03-28", "2026-03-30", "day", berlin, 60)).toHaveLength(3);
  });

  it("from days to months; too many are nothing", () => {
    expect(periodSeries("2026-01-31", "2026-03-01", "month", berlin, 3)).toHaveLength(3);
    expect(periodSeries("2026-01-31", "2026-03-01", "month", berlin, 2)).toBeUndefined();
    expect(periodSeries("1970-01-02", "2999-12-31", "hour", berlin, 60)).toBeUndefined();
  });
});
