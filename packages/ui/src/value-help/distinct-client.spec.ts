import { describe, expect, it, vi } from "vitest";
import { fetchDistinctValues, isPickerDeclined } from "./distinct-client";

function setup(rows: Record<string, unknown>[] = []) {
  const aggregate = vi.fn().mockResolvedValue(rows);
  const client = { aggregate } as never;
  return {
    aggregate,
    dv: { values: (field: string, opts?: object) => fetchDistinctValues(client, field, opts) },
  };
}

describe("fetchDistinctValues", () => {
  it("groups and selects the field, sorts only when sortable, asks for one extra row", async () => {
    const { aggregate, dv } = setup([{ city: "Berlin" }, { city: "Bonn" }]);
    const res = await dv.values("city", { limit: 1, sortable: true });
    expect(aggregate).toHaveBeenCalledWith({
      controls: { $groupBy: ["city"], $select: ["city"], $sort: { city: 1 }, $limit: 2, $skip: 0 },
    });
    expect(res).toEqual({ items: ["Berlin"], hasMore: true });
  });

  it("omits $sort on a manual-sort table", async () => {
    const { aggregate, dv } = setup([]);
    await dv.values("city", { sortable: false, skip: 100 });
    const controls = aggregate.mock.calls[0][0].controls;
    expect(controls).not.toHaveProperty("$sort");
    expect(controls.$skip).toBe(100);
  });

  it("reads a nested leaf by its path: the grouped row nests it", async () => {
    const { aggregate, dv } = setup([{ price: { amount: 5 } }, { price: { amount: 9 } }]);
    const res = await dv.values("price.amount");
    expect(aggregate.mock.calls[0][0].controls.$groupBy).toEqual(["price.amount"]);
    expect(res.items).toEqual([5, 9]);
  });

  it("drops the null group client-side", async () => {
    const { dv } = setup([{ city: null }, { city: "A" }]);
    expect((await dv.values("city")).items).toEqual(["A"]);
  });

  it("searches strings by case-insensitive escaped prefix", async () => {
    const { aggregate, dv } = setup();
    await dv.values("city", { text: "a.b" });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ city: { $regex: "/^a\\.b/i" } });
  });

  it("searches numbers by equality; non-numeric text sends no request", async () => {
    const { aggregate, dv } = setup([{ n: 7 }]);
    await dv.values("n", { text: "7", valueKind: "number" });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ n: 7 });
    aggregate.mockClear();
    expect(await dv.values("n", { text: "x", valueKind: "number" })).toEqual({
      items: [],
      hasMore: false,
    });
    expect(aggregate).not.toHaveBeenCalled();
  });

  // WHY: a long beyond 2^53 through Number() would match another value (since 0.1.205).
  it("searches a decimal / long by its exact text, never a rounded number", async () => {
    const { aggregate, dv } = setup();
    await dv.values("big", { text: " 9007199254740993 ", valueKind: "long" });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ big: "9007199254740993" });
    await dv.values("price", { text: "12.50", valueKind: "decimal" });
    expect(aggregate.mock.calls[1][0].filter).toEqual({ price: "12.50" });
    aggregate.mockClear();
    // a fraction, or a value beyond the 64-bit range, is no long
    expect((await dv.values("big", { text: "1.5", valueKind: "long" })).items).toEqual([]);
    expect(
      (await dv.values("big", { text: "99999999999999999999", valueKind: "long" })).items,
    ).toEqual([]);
    expect(aggregate).not.toHaveBeenCalled();
  });

  it("ANDs an extra scope with the search", async () => {
    const { aggregate, dv } = setup();
    await dv.values("city", { text: "b", filter: { active: true } as never });
    expect(aggregate.mock.calls[0][0].filter).toEqual({
      $and: [{ active: true }, { city: { $regex: "/^b/i" } }],
    });
  });

  it("flags 4xx answers as 'no help'", () => {
    expect(isPickerDeclined({ status: 400 })).toBe(true);
    expect(isPickerDeclined({ status: 403 })).toBe(true);
    expect(isPickerDeclined({ status: 500 })).toBe(false);
    expect(isPickerDeclined(new Error("network"))).toBe(false);
  });
});
