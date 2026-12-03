import { describe, expect, it } from "vitest";
import {
  compactFieldFilters,
  conditionLabel,
  hasSecondValue,
  isFilled,
  pickedConditions,
  pickedValues,
} from "./filter-conditions";

describe("isFilled", () => {
  it("returns true for null/notNull regardless of value", () => {
    expect(isFilled({ type: "null", value: [] })).toBe(true);
    expect(isFilled({ type: "notNull", value: [] })).toBe(true);
  });

  it("returns true for eq with a non-empty value", () => {
    expect(isFilled({ type: "eq", value: ["active"] })).toBe(true);
    expect(isFilled({ type: "eq", value: [42] })).toBe(true);
    expect(isFilled({ type: "eq", value: [false] })).toBe(true);
  });

  it("returns false for eq with empty value", () => {
    expect(isFilled({ type: "eq", value: [] })).toBe(false);
    expect(isFilled({ type: "eq", value: [""] })).toBe(false);
  });

  it("returns true for bw with two values", () => {
    expect(isFilled({ type: "bw", value: [10, 100] })).toBe(true);
    expect(isFilled({ type: "bw", value: ["2024-01-01", "2024-12-31"] })).toBe(true);
  });

  it("returns false for bw with missing values", () => {
    expect(isFilled({ type: "bw", value: [10] })).toBe(false);
    expect(isFilled({ type: "bw", value: ["", "100"] })).toBe(false);
    expect(isFilled({ type: "bw", value: ["10", ""] })).toBe(false);
  });

  it("returns true for comparison conditions with a value", () => {
    expect(isFilled({ type: "gt", value: [5] })).toBe(true);
    expect(isFilled({ type: "contains", value: ["test"] })).toBe(true);
    expect(isFilled({ type: "regex", value: ["^[A-Z]"] })).toBe(true);
  });

  it("returns false for comparison conditions without a value", () => {
    expect(isFilled({ type: "gt", value: [] })).toBe(false);
    expect(isFilled({ type: "contains", value: [""] })).toBe(false);
  });

  it("returns true for eq with value 0", () => {
    expect(isFilled({ type: "eq", value: [0] })).toBe(true);
  });
});

describe("pickedValues", () => {
  const bool = {
    options: [
      { key: "true", label: "Active", value: true },
      { key: "false", label: "Inactive", value: false },
    ],
  };

  it("each filled eq value; other conditions are no picks", () => {
    expect(
      pickedValues({}, [
        { type: "eq", value: ["BER"] },
        { type: "ne", value: ["PAR"] },
        { type: "eq", value: [""] },
        { type: "eq", value: [3] },
      ]),
    ).toEqual(["BER", 3]);
    expect(pickedValues({}, undefined)).toEqual([]);
  });

  // WHY: the inline filter field showed an old `"true"` filter (a URL, a preset) as unpicked.
  it("a string saved before typed values reads as its option's typed value", () => {
    expect(
      pickedValues(bool, [
        { type: "eq", value: ["true"] },
        { type: "eq", value: [false] },
      ]),
    ).toEqual([true, false]);
    // a string no option keys stays as it is
    expect(pickedValues(bool, [{ type: "eq", value: ["maybe"] }])).toEqual(["maybe"]);
  });

  it("a numeric option's key reads as its number", () => {
    const sizes = {
      options: [
        { key: "1", label: "One", value: 1 },
        { key: "2", label: "Two", value: 2 },
      ],
    };
    expect(
      pickedValues(sizes, [
        { type: "eq", value: ["2"] },
        { type: "eq", value: [1] },
      ]),
    ).toEqual([2, 1]);
  });
});

describe("pickedConditions", () => {
  it("one eq condition per picked value — what pickedValues reads back", () => {
    const conditions = pickedConditions([true, 2, "BER"]);
    expect(conditions).toEqual([
      { type: "eq", value: [true] },
      { type: "eq", value: [2] },
      { type: "eq", value: ["BER"] },
    ]);
    expect(pickedValues({}, conditions)).toEqual([true, 2, "BER"]);
    expect(pickedConditions([])).toEqual([]);
  });
});

describe("hasSecondValue", () => {
  it("returns true only for bw", () => {
    expect(hasSecondValue("bw")).toBe(true);
  });

  it("returns false for all other types", () => {
    expect(hasSecondValue("eq")).toBe(false);
    expect(hasSecondValue("ne")).toBe(false);
    expect(hasSecondValue("gt")).toBe(false);
    expect(hasSecondValue("null")).toBe(false);
    expect(hasSecondValue("contains")).toBe(false);
  });
});

describe("conditionLabel", () => {
  it("returns human-readable labels", () => {
    expect(conditionLabel("eq")).toBe("equals");
    expect(conditionLabel("ne")).toBe("not equals");
    expect(conditionLabel("gt")).toBe("greater than");
    expect(conditionLabel("gte")).toBe("greater or equal");
    expect(conditionLabel("lt")).toBe("less than");
    expect(conditionLabel("lte")).toBe("less or equal");
    expect(conditionLabel("contains")).toBe("contains");
    expect(conditionLabel("starts")).toBe("starts with");
    expect(conditionLabel("ends")).toBe("ends with");
    expect(conditionLabel("bw")).toBe("between");
    expect(conditionLabel("null")).toBe("is empty");
    expect(conditionLabel("notNull")).toBe("is not empty");
    expect(conditionLabel("regex")).toBe("matches pattern");
  });
});

describe("compactFieldFilters", () => {
  it("drops fields with no filled condition, keeps the rest verbatim", () => {
    const partial = [
      { type: "gt" as const, value: [5] },
      { type: "eq" as const, value: [""] },
    ];
    expect(
      compactFieldFilters({
        name: [],
        status: [{ type: "eq", value: [""] }],
        priority: partial,
        deleted: [{ type: "null", value: [] }],
      }),
    ).toEqual({ priority: partial, deleted: [{ type: "null", value: [] }] });
  });

  it("returns the input itself when every field is filled", () => {
    const filters = { status: [{ type: "eq" as const, value: ["a"] }] };
    expect(compactFieldFilters(filters)).toBe(filters);
  });
});
