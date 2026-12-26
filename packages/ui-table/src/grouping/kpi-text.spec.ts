import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import { sparkLine } from "./chart-shapes";
import { changePercent, largeText, targetPercent } from "./kpi-text";

const REVENUE = { fn: "sum", field: "revenue" } as const;
const revenue = mockColumn("revenue", {
  type: "number",
  valueKind: "decimal",
  currencyRefField: "currency",
});
const large = (value: unknown, currency = "EUR", locale = "en-US") =>
  largeText(REVENUE, revenue, { value, refs: { currency } }, { locale });

describe("the large number", () => {
  it("no cents from 1,000 on, short from ten million on", () => {
    expect([large("148.66"), large("999.99"), large("302290.15")]).toEqual([
      "€148.66",
      "€999.99",
      "€302,290",
    ]);
    expect([large("9999999.4"), large("12345678.9"), large("-1234.5")]).toEqual([
      "€9,999,999",
      "€12.3M",
      "-€1,235",
    ]);
    expect([large("3884295", "JPY"), large("1234.5", "nothing")]).toEqual([
      "¥3,884,295",
      "nothing 1,235",
    ]);
  });
  it("cents in the main unit, a unit, a count, and nothing", () => {
    const fee = mockColumn("fee", {
      type: "number",
      valueKind: "integer",
      minor: true,
      currencyRefField: "currency",
    });
    const of = (value: unknown) =>
      largeText(
        { fn: "sum", field: "fee" },
        fee,
        { value, refs: { currency: "EUR" } },
        { locale: "en-US" },
      );
    expect([of(14866), of(30229015), of(null)]).toEqual(["€148.66", "€302,290", ""]);
    const weight = mockColumn("weight", { type: "number", valueKind: "number", unitCode: "kg" });
    expect(
      largeText({ fn: "sum", field: "weight" }, weight, { value: 1234.5 }, { locale: "en-US" }),
    ).toBe("1,235 kg");
    expect(
      largeText({ fn: "count", field: "*" }, undefined, { value: 1273 }, { locale: "en-US" }),
    ).toBe("1,273");
  });
});

it("a change in percent: with its sign, one digit below ten, and never thousands", () => {
  const text = (change: number, locale = "en-US") =>
    changePercent(change, locale).replace("−", "-");
  expect([0.032, -0.0004, -0.0012, 0.0994, 0.0996, -0.23, 0].map((c) => text(c))).toEqual([
    "+3.2%",
    // Rounded, it is nothing.
    "0.0%",
    "-0.1%",
    "+9.9%",
    "+10%",
    "-23%",
    "0.0%",
  ]);
  expect([9.99, 9.996, 500, -500].map((c) => text(c))).toEqual([
    "+999%",
    ">+999%",
    ">+999%",
    "<-999%",
  ]);
  // Something is left: no "-100%", however little it is.
  expect([-0.994, -0.9951, -0.99999, -1].map((c) => text(c))).toEqual([
    "-99%",
    "<-99%",
    "<-99%",
    "-100%",
  ]);
  expect(text(0.032, "de").replace(/\s/u, " ")).toBe("+3,2 %");
});

it("a part of a target: 100% is the target, and nothing else", () => {
  const texts = [0.96, 0.999, 1, 1.001, 1.21, 0.001].map((part) => targetPercent(part, "en-US"));
  expect(texts).toEqual(["96%", ">99%", "100%", ">100%", "121%", "<1%"]);
});

describe("the small line", () => {
  it("over the whole width, and down to zero", () => {
    const line = sparkLine([50, 100, 0])!;
    expect(line.path).toBe("M1 54L50 8L99 100");
    expect(line.area).toBe("M1 100L1 54L50 8L99 100L99 100Z");
    expect(line.places).toEqual([
      { x: 1, y: 54 },
      { x: 50, y: 8 },
      { x: 99, y: 100 },
    ]);
  });
  it("a gap stays a gap, and a value between two of them is a point", () => {
    const line = sparkLine([null, 5, null, 10, 10])!;
    expect(line.path).toBe("M25.5 54L25.5 54M74.5 8L99 8");
    expect(line.places.map((place) => place?.y ?? null)).toEqual([null, 54, null, 8, 8]);
  });
  it("below zero, all zero, and too little for a line", () => {
    expect(sparkLine([-10, 10])!.area).toBe("M1 54L1 100L99 8L99 54Z");
    expect(sparkLine([0, 0])!.path).toBe("M1 100L99 100");
    expect([sparkLine([1]), sparkLine([null, 1, null]), sparkLine([])]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});
